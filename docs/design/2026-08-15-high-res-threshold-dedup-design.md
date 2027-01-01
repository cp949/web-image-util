# 고해상도 전략 선택 경계값 단일 소유 설계

## 현재 구조

전략 선택 임계값은 `src/base/strategy-policy.internal.ts`가 명명된 상수로 단일 소유한다.

| 상수 | 값 | 쓰는 티어 |
| --- | --- | --- |
| `SMALL_MEMORY_THRESHOLD_MB` | 16 | balanced |
| `MEDIUM_MEMORY_THRESHOLD_MB` | 64 | balanced, fast |
| `LARGE_MEMORY_THRESHOLD_MB` | 256 | balanced, high |
| `MEMORY_EFFICIENT_THRESHOLD_MB` | 32 | memory-pressure |
| `HIGH_QUALITY_STEPPED_SCALE_RATIO` | 0.3 | high |

처음 설계는 64MB·256MB를 `HighResolutionDetector`의 public 상수로 두고 `HighResolutionManager`가 참조하게 했다. 이후 티어 함수까지 `strategy-policy.internal.ts`로 옮기면서 대체됐다(`2026-08-16-high-res-strategy-policy-consolidation-design.md`). `HighResolutionManager`는 ADR-0007에서 `HighResolutionProcessor`로 통합됐다.

## 설계 이유

- 중복이던 값은 64MB와 256MB였다. 컴파일러가 강제하는 연결 없이 같은 숫자를 두 곳에 적고 있었다.
- 32MB는 다른 임계값과 겹치지 않는 독립 정책값이다.
- `autoTileThreshold`(300MB, `HighResolutionThresholds`)는 전략 선택에 관여하지 않는다. 고해상도 경로의 가용 메모리 경고에 쓴다.
- balanced(16MB 초과부터 tiled)와 fast(64MB 이하 direct)는 정책 방향이 다르다. 상수를 합쳐도 같은 이미지가 priority에 따라 다른 전략을 탄다.

## 함께 삭제한 코드

`AutoMemoryManager`의 `recommendProcessingStrategy()`, `canProcessLargeImage()`, `estimateImageMemoryUsage()`는 호출자가 없어 삭제했다.

## 테스트

`tests/unit/base/strategy-policy.test.ts`가 상수 값과 티어별 경계를 검증한다.

## 재검토 조건

- 정책 방향 불일치가 버그로 보고되면 정책을 재설계한다.
- 32MB가 다른 임계값과 같은 의미를 갖게 되면 합친다.
