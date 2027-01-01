# 고해상도 전략 선택 정책 통합 설계

## 배경

전략 선택 티어는 balanced, fast, memory-pressure, high의 4개다. 과거에는 두 파일에 흩어져 있었고, balanced만 Canvas 크기 한계를 확인했다. 한 축만 매우 크고 메모리 추정치가 작은 이미지는 다른 티어에서 한계를 넘는 direct/stepped를 고를 수 있었다.

## 결정

`src/base/strategy-policy.internal.ts`(leaf)가 다음을 단일 소유한다.

- `ProcessingStrategy` 타입과 상수(`direct`/`stepped`/`tiled`)
- 명명된 임계값 5개
- Canvas 가드 `exceedsMaxSafeDimension()`
- `selectBalancedStrategy` / `selectFastStrategy` / `selectMemoryEfficientStrategy` / `selectHighQualityStrategy`

전부 숫자만 받는 순수 함수다. 4개 티어 함수는 첫 줄에서 가드를 확인한다. 호출자가 가드를 빠뜨릴 수 없게 하려는 것이다.

| 티어 | 규칙(가드 통과 후) |
| --- | --- |
| balanced | ≤16MB direct, ≤64MB tiled, ≤256MB stepped, 초과 tiled |
| fast | ≤64MB direct, 초과 tiled |
| memory-pressure | >32MB tiled, 그 외 direct |
| high | 축소 비율 <0.3이고 ≤256MB면 stepped, >256MB tiled, 그 외 balanced 결과 |

## 호출 구조

- `HighResolutionDetector.analyzeImage()`가 `selectBalancedStrategy()`를 호출해 `analysis.strategy`를 만든다.
- `HighResolutionProcessor`가 고해상도 경로에서 `forceStrategy` → memory-pressure → priority(fast/quality) → `analysis.strategy` 순으로 고른다.
- 고해상도 게이트를 통과하지 않거나 고해상도 경로 실패 후 폴백한 입력은 표준 경로를 탄다. 표준 경로도 `exceedsMaxSafeDimension()`을 확인해 초과하면 tiled, 아니면 direct를 쓴다. 저픽셀이면서 한 축만 큰 파노라마가 이 경로로 들어오기 때문이다.
- `HighResolutionDetector.validateProcessingCapability()`도 같은 가드 함수를 쓴다.

처음 설계의 호출자는 `HighResolutionManager`와 `AutoHighResProcessor`였다. ADR-0007에서 `HighResolutionProcessor`로 통합됐다.

`high-res-detector.internal.ts`는 `advanced-index.ts`의 공개 타입 경로를 위해 `ProcessingStrategy`를 재노출한다. 값과 타입이 병합된 바인딩은 `export { ProcessingStrategy };` 한 문장으로 내보낸다. `export type {}`와 `export {}`로 나누면 이 저장소의 tsconfig(isolatedModules)에서 중복 식별자 오류와 소비자 측 값 사용 오류가 난다.

## 테스트

- `tests/unit/base/strategy-policy.test.ts`: 임계값, 티어별 경계, 티어별 Canvas 가드.
- `tests/unit/base/high-res-detector.test.ts`: balanced 결과와 가드.
- `tests/unit/core/high-res-processor.resize.test.ts`: priority·메모리 압박별 전략 선택.

표준 경로의 Canvas 가드를 직접 검증하는 테스트는 없다.

## 비범위

- balanced와 fast의 정책 방향 차이 재설계.
- tiled의 light/heavy 실행 preset 경계(64MB). `resize-strategy.internal.ts`와 `high-res-detector.internal.ts`의 복잡도·시간 추정이 쓴다. 고른 전략의 실행 방법이므로 선택 임계값과 합치지 않는다.
- 4개 티어를 선언형 테이블로 바꾸는 것. high 티어는 비율 조건과 fallback이 섞여 표로 만들면 더 복잡해진다.
- 반올림 차이. balanced는 원시 `estimatedMemoryMB`를, 다른 티어는 `analysis`의 소수점 둘째 자리 반올림 값을 받는다.

## 재검토 조건

balanced/fast/memory-pressure의 정책 방향 불일치가 버그로 보고되면 정책을 재설계한다.
