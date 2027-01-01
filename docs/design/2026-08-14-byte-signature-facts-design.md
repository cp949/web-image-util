# 바이트 시그니처 판정 통합 설계

## 배경

매직바이트 이미지 포맷 판정은 두 곳이 필요로 한다. 소스 로더(`detectMimeTypeFromBuffer`, MIME 문자열)와 메타데이터 API(`formatFromBytes`, `ImageInfo['format']`)다.

판정 표가 두 벌이던 때에는 지원 포맷 집합이 갈렸다. 로더에는 AVIF 시그니처가 없어 AVIF `ArrayBuffer`/`Uint8Array` 입력이 `image/png`로 오판정되고, 그 MIME의 Blob이 디코드 경로에 들어갔다.

## 결정

바이트 시그니처 판정은 leaf 함수 하나가 소유하고, 폴백은 소비자별 투영으로 남긴다. 로더는 `'image/png'`, 진단 API는 `'unknown'`이다. `source-utils/blob-projection.internal.ts`가 쓰는 facts/projection 분리와 같은 형태다.

## 모듈 계약

`src/utils/source-utils/byte-signature.internal.ts`.

```ts
export type ByteSignatureFormat = 'png' | 'jpeg' | 'webp' | 'gif' | 'avif' | 'bmp' | 'tiff' | 'ico' | 'unknown';

export function detectFormatFromBytes(bytes: Uint8Array): ByteSignatureFormat;
```

검사 순서는 PNG → JPEG → WebP → GIF → AVIF → BMP → TIFF → ICO → `'unknown'`이다. 모두 raw byte 비교다.

이 순서는 결과에 영향을 준다. ISO-BMFF `ftyp` 박스의 크기 필드가 `0x00000100`이면 0~3바이트가 `00 00 01 00`이 되어 ICO 시그니처와 겹친다. AVIF를 ICO보다 먼저 검사해야 AVIF로 판정한다.

## 소비자 투영

`utils/image-info/format-detection.internal.ts`의 `formatFromBytes` — `bmp`/`tiff`/`ico`/`unknown`은 `'unknown'`으로 접고 나머지는 그대로 반환한다.

`core/source-converter/loaders/blob.internal.ts`의 `detectMimeTypeFromBuffer`:

- `bmp`/`tiff`/`ico`는 이 함수가 MIME을 직접 매핑한다(`image/bmp`, `image/tiff`, `image/x-icon`).
- 그 외 판정된 포맷은 `formatToMimeType()`을 쓴다.
- `unknown`이면 앞부분 `DEFAULT_SVG_SNIFF_BYTES`를 텍스트로 디코드해 `isInlineSvg()`로 확인한다. SVG면 `'image/svg+xml'`, 아니면 `'image/png'`다.

분기는 객체 조회가 아닌 `switch`로 쓴다. 그래야 `default` 절에서 `format`이 `ImageFormat`의 부분집합으로 좁혀져 타입체크를 통과한다.

BMP/TIFF/ICO를 `'unknown'`으로 접는 것은 타입 경계 때문이다. 공개 `ImageFormat`(`src/types/base.ts`)에 이 값들이 없다.

## SVG 스니핑 예산

SVG 텍스트 판정은 매직바이트와 다른 축이라 facts 함수 밖에 둔다. 예산 상수 `DEFAULT_SVG_SNIFF_BYTES`(4096)는 실제 스니핑을 수행하는 leaf인 `src/utils/svg-detection.ts`가 소유한다. 소비자 쪽에 두면 leaf가 상수를 import할 때 순환 참조가 생기기 때문이다. `source-utils/source-facts.internal.ts`는 이 상수를 재수출한다.

`image-info/remote-fetch.internal.ts`의 4096(`DEFAULT_FORMAT_SNIFF_BYTES`)은 합치지 않는다. 네트워크 응답을 얼마나 읽고 끊을지의 예산이고, `MAX_SNIFF_BYTES`(64KiB) 상한과 함께 움직인다.

## 테스트

- `tests/unit/utils/byte-signature.test.ts` — `detectFormatFromBytes`의 8개 포맷과 `unknown`, AVIF/ICO 충돌 순서.
- `tests/unit/processor/source-converter-blob-jsdom.test.ts` — `detectMimeTypeFromBuffer`의 판정과 폴백, AVIF `ArrayBuffer`/`Uint8Array` 회귀.
- `tests/unit/utils/image-info/get-image-format.test.ts` — `formatFromBytes`와 바이트 폴백.

## 비범위

- `getImageFormat()`의 Blob 경로는 SVG 본문을 텍스트 스니핑하지 않는다. MIME과 파일명 힌트가 없는 SVG Blob은 `'unknown'`이다. 판정 표 불일치와 다른 문제라 별도로 다룬다.
- BMP/TIFF/ICO를 공개 `ImageFormat`에 추가하지 않는다.
- 시그니처 판정은 디코드 가능 여부를 보장하지 않는다. AVIF 시그니처가 맞아도 구형 브라우저는 디코드에 실패할 수 있고, 그 실패는 `utils/image-decode.internal.ts`가 `ImageProcessError`로 올린다.

## 재검토 조건

- BMP/TIFF/ICO 지원 요청이 들어오면 `ImageFormat` 타입 확장을 따로 논의한다.
- `getImageFormat()` Blob 경로의 SVG 스니핑이 필요해지면 `sniffBlobSvgIfCandidate`를 연결할지 별도 설계로 다룬다.
