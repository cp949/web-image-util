# SVG 유효 크기 parity 설계

## 목적

크기 조회(`extractSvgDimensions()`, `getImageDimensions()`)와 렌더 경로가 `viewBox` 없는 SVG에 같은 크기 정책을 쓰게 한다. 과거에는 크기 단서가 없는 SVG를 조회는 100×100, 렌더는 512×512로 판정했다.

## 설계

### 공유 계산

- `resolveEffectiveViewBox()`(`src/utils/svg-compatibility/viewbox-policy.internal.ts`): `viewBox` 없는 루트의 유효 상자를 계산하는 순수 함수. DOM을 수정하지 않는다.
- `applyViewBoxPolicy()`: 기존 `viewBox`는 보존하고, 없으면 위 결과를 DOM에 적용한다.
- `SVG_RENDERING_OPTIONS`(`svg-compatibility/options.ts`): 조회와 렌더가 공유하는 옵션. `fit-content`, `preferResponsive: false`, `enableLiveBBox: false`, `enableHeuristicBBox: true`, `ensureNonZeroViewport: true`, `defaultSize` 512×512.

| 입력(`viewBox` 없음) | 유효 상자 |
| --- | --- |
| width/height 모두 px 또는 단위 없음 | 콘텐츠 BBox, 측정 실패 시 명시값 |
| 한쪽만 있거나 px 외 단위 | 경고 후 아래 행과 같음 |
| 단서 없음 | 콘텐츠 BBox, 실패 시 `defaultSize` |

0 이하인 축은 `defaultSize`로 보정한다.

### 소비자

- `extractSvgDimensions()`: `viewBox`가 있으면 width/height 속성을 우선하고 없으면 viewBox 값을 쓴다. `viewBox`가 없으면 아래 "선언값 우선" 규칙을 쓴다. `hasExplicitSize`는 두 속성이 모두 양수인지를 뜻한다.
- `getImageDimensions()`: SVG 문자열과 SVG Blob에 `extractSvgDimensions()`를 쓴다.
- `convertSvgToElement()`: `enhanceSvgForBrowserWithDimensions()`로 보강 SVG와 크기를 한 번의 파싱에서 얻는다. 처음 설계는 보강 전에 `extractSvgDimensions()`를 따로 호출했으나, 파싱과 BBox 스캔이 두 번 일어나 교체했다.

`svg-dimensions.ts`는 `viewbox-policy.internal.ts`에 의존한다. 역방향 의존은 없다. `getBBox()` 기반 측정은 조회가 DOM attach를 일으키지 않도록 끈다.

## 선언값 우선

렌더 경로는 원본의 width/height 속성을 덮어쓰지 않고 `viewBox`만 추가한다. 브라우저의 intrinsic 크기는 속성을
따르므로, 조회는 축별로 양수 절대 길이 선언값이 있으면 그 값을, 없으면 유효 상자의 크기를 쓴다. 절대 단위
(`px`, `cm`, `mm`, `Q`, `in`, `pt`, `pc`)는 px로 환산해 Chromium처럼 반올림한다.

`viewBox`가 있고 한 축만 선언한 SVG는 브라우저처럼 `viewBox` 비율로 다른 축을 정한다.
과거에는 조회가 선언값을 버리고 BBox를 써서 `width="100" height="200"` SVG를 50×50으로 보고했다.

## 알려진 제한

- `%`, `em`, `ex`로 선언한 축은 조회와 출력 크기가 다를 수 있다. Chromium에서 `viewBox` 없는
  `100%`×`100%`의 출력은 150×150이고 조회는 콘텐츠 BBox를 돌려준다. `viewBox`가 있으면 조회는 숫자만 읽는다
  (`50%` → 50).
- 조회는 원본 문자열을, 렌더 경로는 sanitizer를 거친 문자열을 쓴다. sanitizer가 BBox에 영향을 주는 요소를 지우면
  결과가 다를 수 있다.

## 비범위

- `viewBox`가 있는 SVG의 크기 규칙.
- live `getBBox()` 활성화.

## 테스트

- `tests/unit/utils/svg-dimensions.test.ts`: 512 fallback, BBox 우선, 0 축 보정.
- `tests/unit/utils/image-info/dimensions.test.ts`: 공개 `getImageDimensions()` 경로.
- `tests/browser/svg-size-parity.browser.test.ts`: 조회 결과와 실제 Chromium 출력 크기의 일치.
- `tests/unit/core/source-converter-failure-jsdom.test.ts`: 렌더 경로의 선택 크기(오류 메시지로 확인)와 BBox 스캔 1회. 실제 디코드 결과의 `naturalWidth`는 검증하지 않는다.
