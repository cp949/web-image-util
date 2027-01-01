# 이미지 디코드 seam 설계

## 배경

`HTMLImageElement`에 소스를 붙이고 로드 완료를 기다리는 동작에는 지켜야 할 규칙이 여럿 있다. `onload`/`onerror` 등록과 결정 시점의 해제, objectURL revoke, `ImageProcessError` 래핑, `src` 할당 전 속성 설정이다.

호출처마다 이 코드를 따로 쓰던 때에는 다음 문제가 생겼다. 이 설계가 단일 모듈을 두는 이유다.

- element 입력 경로와 Blob 크기 조회 경로가 핸들러를 해제하지 않았다.
- SVG 로더가 `src` 할당 뒤에 `crossOrigin`을 설정했다. 이미지 데이터 갱신이 한 번 더 큐잉되어, 첫 non-CORS 요청이 캐시를 오염시키고 뒤이은 CORS 요청이 실패할 수 있었다.
- 디코드를 우회할 seam이 없어 테스트 전용 전역 분기가 프로덕션 코드에 있었다.
- 디코드가 인라인이라 URL 로더에 테스트 진입점이 없었다.

## 결정

디코드는 `src/utils/image-decode.internal.ts`가 단일 소유하고, 로드 완료까지 img를 구동하는 방식만 주입형 adapter로 가른다. 디코드 호출처는 이 모듈의 인터페이스만 안다.

`src/core/source-converter/url/fetch-guards.internal.ts`가 원격 본문 가드에 취한 형태와 같다. 정책은 모듈이 소유하고, 갈리는 부분만 adapter로 뺀다.

## 모듈 계약

```ts
export interface ImageDecodeOptions {
  /** 로드 실패 시 던질 오류 코드. 기본값을 두지 않는다. */
  errorCode: ImageErrorCodeType;
  /** 로드 실패 메시지. 생략 시 'Image loading failed'. */
  message?: string;
  crossOrigin?: string;
  decoding?: 'async' | 'sync' | 'auto';
  /** createObjectURL 실패 시 쓸 코드. 생략 시 errorCode. */
  objectUrlErrorCode?: ImageErrorCodeType;
  /** createObjectURL 실패 메시지. 생략 시 message. */
  objectUrlMessage?: string;
}

export function decodeImageFromUrl(src: string, options: ImageDecodeOptions): Promise<HTMLImageElement>;
export function decodeImageFromBlob(blob: Blob, options: ImageDecodeOptions): Promise<HTMLImageElement>;
export function decodeExistingImage(
  img: HTMLImageElement,
  options: Pick<ImageDecodeOptions, 'errorCode' | 'message'>
): Promise<HTMLImageElement>;
```

`errorCode`에 기본값을 두지 않는 이유는 `loadImageFromUrl()`의 `transport` 매개변수와 같다. 새 호출자가 인자를 빠뜨리면 오류 코드가 조용히 다른 값으로 떨어지는 대신 컴파일 타임에 드러난다.

모듈이 소유하는 것:

- img 생성. `src/utils/image-element.internal.ts`의 `createImageElement()`를 경유한다.
- `crossOrigin`(`setAttribute('crossorigin', …)`)과 `decoding` 설정. `src` 할당 전에 설정한다.
- objectURL 생성과 revoke. 디코드 성공·실패와 무관하게 revoke한다.
- 실패를 `ImageProcessError`로 래핑하고 원인을 `cause`에 담는다. 코드와 메시지는 호출자가 주입한다.

`decodeExistingImage()`는 `img.complete && img.naturalWidth > 0`이면 핸들러를 붙이지 않고 즉시 반환한다. 옵션이 `errorCode`와 `message`뿐인 이유는 호출자가 소유한 element에 `crossOrigin`을 설정하면 진행 중인 로드가 다시 시작되기 때문이다.

## adapter seam

adapter의 책임은 "img를 로드 완료 상태까지 구동한다" 하나다. 핸들러 등록·해제와 `src` 할당이 여기 들어간다.

```ts
export interface ImageDecodeAdapter {
  decode(img: HTMLImageElement, src?: string): Promise<void>;
}

export function setImageDecodeAdapter(adapter: ImageDecodeAdapter): void;
export function resetImageDecodeAdapter(): void;
```

`src`가 없으면 이미 소스가 붙은 element의 완료만 기다린다. 재할당은 진행 중인 로드를 다시 시작시키므로 기존 element 경로는 `src`를 넘기지 않는다.

기본 adapter는 브라우저 디코드다. 핸들러 해제 규칙은 이 adapter 한 곳에만 있다.

adapter는 실패 원인만 던지고 `ImageProcessError` 조립은 모듈이 한다. adapter를 바꿔도 `errorCode`와 `message`가 갈리지 않는다.

`setImageDecodeAdapter()`/`resetImageDecodeAdapter()`는 테스트 진입점이며 `.internal` 모듈에만 있다. 공개 표면에 export하지 않는다.

## 호출처

| 위치 | 호출 | 실패 코드 |
| --- | --- | --- |
| `core/source-converter/index.ts` (element 입력) | `decodeExistingImage` | `SOURCE_LOAD_FAILED` |
| `core/source-converter/loaders/blob.internal.ts` | `decodeImageFromBlob` | `SOURCE_LOAD_FAILED` |
| `core/source-converter/loaders/canvas.internal.ts` | `decodeImageFromUrl` | `SOURCE_LOAD_FAILED` |
| `core/source-converter/url/loader.internal.ts` | `decodeImageFromBlob` / `decodeImageFromUrl` | `SOURCE_LOAD_FAILED` |
| `core/source-converter/svg/loader.internal.ts` | `decodeImageFromBlob` / `decodeImageFromUrl` | `SOURCE_LOAD_FAILED` |
| `core/output-pipeline.internal.ts` (`toElement()`) | `decodeImageFromBlob` | `IMAGE_LOAD_FAILED`, objectURL 생성 실패는 `OUTPUT_FAILED` |
| `types/result-conversion-helpers.internal.ts` | `decodeImageFromUrl` | `IMAGE_LOAD_FAILED` |
| `utils/converters/canvas-bridge.internal.ts` (`getBlobDimensions`) | `decodeImageFromBlob` | `IMAGE_LOAD_FAILED` |

`Failed to load image: ${url}`처럼 입력을 담은 메시지는 진단에 쓰이므로 통합하지 않고 `message` 옵션으로 호출처가 정한다.

SVG 로더의 Blob URL·Base64 선택(50KB 임계)과 objectURL 생성 실패 시 Base64 폴백은 SVG 로더에 남긴다. 디코드 방식이 아니라 SVG 렌더 정책이다.

## 테스트

- `tests/unit/utils/image-decode.test.ts` — 세 진입점의 성공·실패 경로, objectURL revoke, 핸들러 해제, `decodeExistingImage()`의 즉시 반환, adapter 복원.
- `tests/unit/core/source-url-loader-jsdom.test.ts` — URL 로더의 디코드와 폴백 계약.
- `tests/unit/processor/source-converter-timer.test.ts`, `tests/unit/core/source-converter-failure-jsdom.test.ts` — adapter 주입으로 실제 디코딩 없이 호출처를 구동한다. 후자는 `document.createElement` 자체를 검증하는 케이스에 img 생성 스텁을 함께 쓴다.

## 비범위

- `utils/browser-capabilities/format-detection.internal.ts`의 포맷 지원 프로브는 이 모듈을 쓰지 않는다. 실패 시 reject하지 않고 `resolve(false)`하며 자체 `setTimeout` 상한을 갖는다. 같은 모듈에 넣으면 인터페이스가 두 오류 계약을 동시에 지원해야 한다.
- 디코드 타임아웃은 없다.
- SVG 로더의 렌더 정책(품질 판정, 크기 추출, 호환성 보정)은 이 모듈의 대상이 아니다.

## 재검토 조건

- 포맷 지원 프로브가 reject 방식의 오류 계약으로 통일되면 이 모듈로 옮길지 다시 본다.
- 디코드 타임아웃이 필요해지면 `createFetchAbortHandle()`과 같은 형태로 모듈에 추가한다. 타임아웃은 정책이고 adapter는 구동 방식만 가르므로 adapter가 소유하지 않는다.
