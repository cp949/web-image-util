# 고해상도 전략 seam 설계

## 배경

전략 adapter 레지스트리(`src/base/resize-strategy.internal.ts`)에는 한때 `direct`/`chunked`/`stepped`/`tiled` 4행이 있었다. `chunked`와 `tiled`는 둘 다 `TiledProcessor.resizeInTiles()`를 호출했고 차이는 타일 크기와 동시성 프리셋뿐이었다. 소비자는 하나였고 `ProcessingStrategy`가 닫힌 유니온이라, 실제 실행기 수보다 행이 많았다.

## 결정

`ProcessingStrategy`는 `'direct' | 'stepped' | 'tiled'` 3값이다. `chunked`가 하던 일은 tiled adapter 내부의 프리셋 선택으로 흡수한다.

```ts
const preset =
  analysis.estimatedMemoryMB <= TILED_LIGHT_THRESHOLD_MB // 64
    ? { tileSize: Math.min(2048, analysis.recommendedChunkSize), maxConcurrency: 2 }
    : { maxConcurrency: quality === 'fast' ? 4 : 2 };
// enableMemoryMonitoring은 두 프리셋 모두 true
```

`TILED_LIGHT_THRESHOLD_MB`는 전략 선택의 64MB 임계값과 값만 같고 의미는 독립적이다.

## adapter 계약

```ts
export interface ResizeStrategyAdapter {
  readonly id: ProcessingStrategy;
  getTimeMultiplier(analysis: ImageAnalysis): number;
  execute(input: ResizeStrategyInput): Promise<HTMLCanvasElement>;
}
```

- 시간 배수는 `direct` 1.0, `stepped` 1.5, `tiled` 1.0(64MB 이하) / 2.0(초과)이다. tiled가 프리셋에 따라 갈리므로 정적 필드가 아니라 `analysis`를 받는 메서드다. `HighResolutionProcessor.validate()`가 예상 시간에 곱한다.
- `HighResolutionDetector`의 복잡도 분류와 처리 시간 추정도 tiled를 64MB 기준으로 나눠 light는 `medium`, heavy는 `extreme`으로 본다.
- 전략 추가는 adapter 1개와 `RESIZE_STRATEGY_ADAPTERS` 1행이다.
- `getResizeStrategyAdapter()`는 등록된 `id`와 일치하지 않는 값에 `undefined`를 반환하고, 호출자는 `FEATURE_NOT_SUPPORTED`를 던진다.

"tiled를 쓰기로 한 뒤 어떤 프리셋을 쓸지"는 adapter가 정한다. `forceStrategy: 'tiled'`를 지정해도 프리셋은 메모리 추정치가 정하므로, 64MB 이하 이미지는 `priority: 'fast'`여도 동시성이 2다. 프리셋을 개별로 강제하는 경로는 두지 않는다.

`'chunked'`에는 하위 호환 alias를 두지 않았다. CHANGELOG의 Breaking 항목이 `'tiled'`로의 이전을 안내하며, 64MB 이하에서만 동작이 같다.

## 전략 선택 정책

"direct/stepped/tiled 중 무엇을 쓸지"는 adapter가 아니라 `src/base/strategy-policy.internal.ts`가 소유한다. 이 설계 시점에는 선택 지점이 여러 파일에 있었고, 이후 한 파일로 모았다(`2026-08-16-high-res-strategy-policy-consolidation-design.md`).

## 테스트

- `tests/unit/base/resize-strategy.test.ts` — 3행 레지스트리, 프리셋 분기, 시간 배수.
- `tests/unit/base/high-res-detector.test.ts` — 16~64MB tiled의 복잡도와 시간 계수.
- `tests/unit/base/strategy-policy.test.ts` — 선택 임계값.

## 비범위

- 전략 선택 임계값의 재조정.
- `TiledProcessor.resizeInTiles()` 시그니처. adapter 계층만으로 프리셋을 표현한다.

## 재검토 조건

프리셋 분기의 64MB 기준이 성능·메모리 실측으로 부적절하다고 확인되면 별도 설계로 재조정한다.
