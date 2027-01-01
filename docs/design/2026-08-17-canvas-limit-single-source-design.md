# Canvas 크기 상한 단일 출처 설계

## 배경

"Canvas의 한 변 또는 면적이 너무 크다"는 판정은 브라우저별 상한이라는 같은 사실을 쓴다. 과거에는 `composeImages()`와 core 렌더러가 16384를 각각 하드코딩해, 상한이 32767인 브라우저에서도 16384를 기준으로 거부하거나 경고했다.

## 현재 구조

| 모듈 | 역할 |
| --- | --- |
| `utils/browser-capabilities/canvas-limits.internal.ts` | 상한 값의 단일 소유. chrome/firefox/edge 32767, safari 16384, 알 수 없는 UA 16384. probe를 주입할 수 있다 |
| `base/size-budget.internal.ts` | `assertAxisWithinSafeLimit()`, `warnIfCanvasAreaExceedsSafeLimit()` |
| `composition/compose.ts` | 한 변이 상한을 넘으면 할당 전에 `DIMENSION_TOO_LARGE`로 거부 |
| `core/single-renderer.internal.ts` | 면적이 상한²을 넘으면 경고만 남김 |
| `base/high-res-detector.internal.ts` | `getMaxSafeDimension()`이 값을 재노출 |

처음 설계에서는 `compose.ts`와 `single-renderer.internal.ts`가 `readMaxSafeCanvasDimension()`을 직접 호출했다. 이후 픽셀 예산 API(ADR-0005)를 추가하면서 두 검사를 `size-budget.internal.ts`로 옮겼다.

## 설계 이유

- 거부와 경고의 정책 차이는 합치지 않는다. `compose`는 상한을 넘으면 브라우저가 오류 없이 빈 Canvas를 만들 수 있어 생성 전에 거부한다. core 경고는 메모리 위험을 알리는 사전 안내다.
- 상한은 호출할 때마다 읽는다. 모듈 최상위 상수로 두면 테스트가 probe를 바꿔 검증할 수 없다.
- `strategy-policy.internal.ts`의 `exceedsMaxSafeDimension()`은 재사용하지 않는다. 고해상도 전략 선택 전용이다.

## 비범위

- core 출력 경로에 브라우저 상한 기반 하드 거부 추가. 경고만 하는 계약을 깨는 breaking change다. 픽셀 수를 제한하려는 호출자는 opt-in `maxOutputPixels`를 쓴다.
- `CanvasPool.acquire()`의 크기 검증.

## 테스트

- `tests/unit/composition/compose-common.test.ts`: fallback 16384 거부, probe 32767 적용.
- `tests/unit/core/single-renderer-canvas-warning.test.ts`: fallback 경고, probe 값에 따른 경고 기준 변화.
- `tests/unit/base/size-budget.test.ts`, `tests/unit/utils/browser-capabilities/canvas-limits.test.ts`.

## 재검토 조건

- core 출력 경로에서 경고만 뜨고 결과가 비어 있다는 보고가 오면 하드 거부 전환을 검토한다.
- 두 경로가 같은 오류 코드와 메시지를 요구하면 검사 함수를 합친다.
