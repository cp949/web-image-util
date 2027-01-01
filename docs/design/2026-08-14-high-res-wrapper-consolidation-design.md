# 고해상도 처리 래퍼 통합 설계

## 배경

고해상도 처리 위에 구조가 같은 래퍼 두 개(`AutoHighResProcessor`, `SmartProcessor`)가 있었다. 어휘가 달랐고(`priority` vs `strategy`), 표준 경로의 그리기 구현이 따로 있었고, 한쪽은 smoothing을 `'high'`로 고정해 옵션을 무시했다.

두 래퍼는 거의 모든 경로에서 `forceStrategy`를 채웠다. 그 결과 관리 클래스의 실제 전략 선택 로직(메모리 압박 절약, 고품질 stepped 선택 등)은 사전 점검에서만 실행되고 리사이즈 경로에서는 한 번도 도달하지 않았다.

## 결정과 현재 구조

래퍼는 하나로 합치고, `forceStrategy`는 호출자가 명시할 때만 채운다. 처음에는 `AutoHighResProcessor`로 수렴했고, 이후 관리 클래스까지 합쳐 현재는 `HighResolutionProcessor`(`src/core/high-res-processor.ts`) 하나다(`docs/decisions/ADR-0007-high-res-processor-consolidation.md`).

공개 메서드는 `resize()` / `validate()` / `batchResize()`이고 `/advanced`에서 export한다. `AdvancedImageProcessor`도 이 클래스를 쓴다.

### 어휘

`priority: 'fast' | 'balanced' | 'quality'` 하나다. 기본값은 `'balanced'`이며 smoothing 품질 `'fast'`/`'balanced'`/`'high'`로 변환된다.

`forceStrategy?: 'direct' | 'stepped' | 'tiled'`는 priority를 무시하는 escape hatch다. 지정하면 진입 게이트와 무관하게 고해상도 경로를 탄다.

### 전략 선택 순서

고해상도 경로 안에서 아래 순서로 정한다. 임계값은 `src/base/strategy-policy.internal.ts`가 소유한다.

1. `forceStrategy`
2. 메모리 압박(`pressure > 0.8`) — `selectMemoryEfficientStrategy`
3. `'fast'` — `selectFastStrategy`
4. `'quality'` — `selectHighQualityStrategy`
5. `'balanced'` — `analysis.strategy`

### 표준 경로

게이트를 넘지 않은 이미지는 캔버스 안전 치수를 넘으면 `tiled`, 아니면 `direct`로 처리한다. 그리기는 전략 adapter(`src/base/resize-strategy.internal.ts`)를 쓰므로 구현이 한 벌이다. 표준 경로에는 메모리 점검과 세부 progress를 두지 않는다. 가벼운 이미지를 가볍게 처리하는 것이 게이트의 목적이다.

고해상도 경로 실행이 실패하면 표준 경로(smoothing `'balanced'`)로 폴백한다. `FEATURE_NOT_SUPPORTED`는 폴백하지 않고 그대로 던진다.

### 메모리 정책

- 고해상도 경로의 가용 메모리 경고 기준은 정적 값이다. `thresholds.autoTileThreshold`(300MB), `'quality'`는 ×1.5. 전략 전환에는 쓰지 않는다.
- 고해상도 경로는 압박 시 `CanvasPool.clear()`와 `requestMemoryRelief()`를 호출한다.
- 예상 메모리가 `thresholds.memoryWarningThreshold`(200MB)를 넘어도 경고한다. `onMemoryWarning`은 `resize()` 한 번에 최대 한 번 발화한다.

가용 메모리의 20%를 동적 상한으로 쓰던 방식은 폐기했다. 같은 스냅샷으로 `availableMB < availableMB × 0.2`를 비교하는 꼴이라 사실상 무동작이었다(코드 분석 근거이며 실측은 하지 않았다).

### 편의 함수

`src/core/performance-utils.ts`의 함수는 모두 `HighResolutionProcessor.resize()`를 호출한다.

| 함수 | 옵션 | 일괄 실행 |
| --- | --- | --- |
| `fastResize` | `priority: 'fast'` | 단일 |
| `qualityResize` | `priority: 'quality'` | 단일 |
| `autoResize` | `priority: 'balanced'` | 단일 |
| `ResizePerformance.fastBatch` | `priority: 'fast'` | `BatchResizer('fast')` |
| `ResizePerformance.qualityBatch` | `priority: 'quality'` | `BatchResizer('quality')` |
| `ResizePerformance.memoryEfficientBatch` | `priority: 'fast'`, `forceStrategy: 'tiled'` | concurrency 1, timeout 120 |

배치 편의 계층은 파일 내부의 모듈 함수다. 상태 없는 정적 메서드 두 개만 남는 클래스 껍데기는 유지하지 않았다. `BatchResizer`는 청크마다 `AutoMemoryManager.checkAndOptimize()`를 호출한다.

## 테스트

- `tests/unit/core/high-res-processor.resize.test.ts` — priority별 전략 선택, 메모리 압박 분기와 `CanvasPool.clear()`, `forceStrategy`, 폴백.
- `tests/unit/core/high-res-processor.validate.test.ts`, `high-res-processor.batch.test.ts`
- `tests/unit/core/performance-utils.test.ts` — 편의 함수가 넘기는 `priority`/`forceStrategy`.

## 비범위

- 전략 선택 임계값(16/32/64/256MB, 축소 비율 0.3)의 재조정. 정책 방향 불일치는 `docs/maintenance-risks.md`가 추적한다.
- `SmartResizeOptions` 타입은 루트에서 export되지만 이를 받는 API가 없다. 제거 여부는 `docs/maintenance-risks.md`의 후속 항목이다.
- `ResizeProfile`(일괄 처리 설정)은 `priority`와 별개의 어휘다.

## 재검토 조건

- 정적 메모리 상한이 부적절한 환경(호출 중 가용 메모리가 크게 변하는 경우 등)이 확인되면 메모리 정책을 다시 본다.
- `SmartResizeOptions`가 사용자에게 혼란을 준다는 보고가 들어오면 제거를 다룬다.
