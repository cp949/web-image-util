# 고해상도 처리 진입 게이트 설계

## 배경

"고해상도 처리 기계를 켤지, 표준 경로로 처리할지"는 한 곳에서 판정해야 한다. 판정이 두 래퍼에 각자 있던 때에는 한쪽이 8MP, 다른 쪽이 4MP 또는 축소 비율 4배를 기준으로 삼아, 같은 5MP 이미지가 진입점에 따라 다른 처리를 받았다.

## 결정

`HighResolutionDetector`(`src/base/high-res-detector.internal.ts`)가 진입 판정을 소유한다.

```ts
static shouldUseHighResolutionPath(
  totalPixels: number,
  scaleRatio: number = 1,
  pixelThreshold: number = HighResolutionDetector.DEFAULT_HIGH_RES_PIXEL_THRESHOLD,   // 8_000_000
  scaleRatioThreshold: number = HighResolutionDetector.DEFAULT_HIGH_RES_SCALE_RATIO_THRESHOLD // 4
): boolean {
  return totalPixels > pixelThreshold || scaleRatio > scaleRatioThreshold;
}
```

- 축소 비율 조건을 두는 이유: 픽셀 수가 작아도 한 번에 크게 줄이면 품질 저하가 생길 수 있다.
- `ImageAnalysis`가 아니라 원시값을 받는 이유: `scaleRatio`는 target 치수가 있어야 계산되는데 `ImageAnalysis`는 source만 안다.
- 이 함수는 "들어갈지 말지"만 답한다. 들어간 뒤의 전략 선택과 메모리 압박 처리는 호출자 정책이다.

## 현재 호출 구조

호출자는 `HighResolutionProcessor.resize()` 하나다. 진입점이었던 두 래퍼와 관리 클래스는 이후 이 클래스로 합쳐졌다(`docs/decisions/ADR-0007-high-res-processor-consolidation.md`).

- `scaleRatio = max(img.width / targetWidth, img.height / targetHeight)`
- 픽셀 임계값은 `thresholds.highResPixelThreshold`로 바꿀 수 있다. 축소 비율 임계값(4)은 옵션으로 노출하지 않는다.
- 판정이 `true`이거나 `forceStrategy`가 지정되면 고해상도 경로를 탄다.
- `fastResize`/`qualityResize`/`autoResize`/`ResizePerformance.*Batch`는 모두 `resize()`를 거치므로 같은 게이트를 쓴다.

`validate()`의 "high-resolution image" 권장 메시지는 픽셀 임계값만 본다. 실제 라우팅이 아닌 사전 점검이다.

## 게이트 통과 후의 처리 강도

게이트를 통과해도 무거운 전략이 선택되는 것은 아니다. 전략은 priority와 메모리 추정치가 정한다(`2026-08-14-high-res-wrapper-consolidation-design.md`). 저픽셀·고축소 이미지(예: 10000×100 → 800×600)는 `'fast'`/`'balanced'`에서 `direct`가 될 수 있고, `'quality'`는 target/source 비율이 0.3 미만이면 `stepped`를 고른다.

## 테스트

`tests/unit/base/high-res-detector.test.ts`의 `shouldUseHighResolutionPath()` — 픽셀 초과, 두 조건 미달, 축소 비율 초과, `scaleRatio` 생략, 커스텀 픽셀 임계값, 경계값(같으면 `false`).

## 비범위

- 게이트 통과 후의 direct/stepped/tiled 선택 경계. `src/base/strategy-policy.internal.ts`가 소유한다.
- 축소 비율 임계값의 공개 옵션화.

## 재검토 조건

- 축소 비율 4가 실측 품질 기준으로 부적절하면 별도 설계로 재조정한다.
- 게이트를 통과한 저픽셀·고축소 이미지의 품질 문제가 보고되면 전략 선택 정책에서 다룬다.
