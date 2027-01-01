# getImageDimensions 단일 구현 설계

## 배경

`getImageDimensions()`의 구현은 `src/utils/image-info/dimensions.internal.ts` 하나다. 루트 export와 `getImageAspectRatio()`/`getImageOrientation()`이 이 함수를 쓴다. `src/core/source-converter/index.ts`는 `convertToImageElement()` 변환만 담당한다.

과거에는 `source-converter/index.ts`에도 같은 이름의 함수가 있었다. 공개 배럴에 연결되지 않았고 호출자는 전용 테스트뿐이었다.

## 결정

`source-converter`의 함수와 전용 테스트를 삭제했다.

- 공개 표면에 닿지 않고, `naturalWidth || width` 폴백이 `image-info` 구현과 같았다.
- 기각한 대안: 스모크 테스트만 남기고 유지한다. 남길 소비자가 없다.

## 현재 치수 판정 순서

1. Canvas: `width`/`height`를 바로 읽는다.
2. 로드가 끝난 `HTMLImageElement`(`complete && naturalWidth > 0`): 바로 읽는다.
3. 인라인 SVG 문자열: `extractSvgDimensions()`.
4. SVG Blob: 본문을 읽어 `extractSvgDimensions()`.
5. 그 외: `convertToImageElement()`로 로드한 뒤 `naturalWidth || width`, `naturalHeight || height`.

## 테스트

폴백 계약(`naturalWidth`/`naturalHeight`가 0이면 `width`/`height`, 양수면 natural 값 우선)은 `tests/unit/utils/image-info/dimensions.test.ts`가 공개 `getImageDimensions()` 경로로 검증한다.
