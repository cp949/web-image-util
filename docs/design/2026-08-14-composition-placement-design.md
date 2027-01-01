# composition 배치 모듈 설계

## 배경

텍스트 워터마크(`src/composition/text-watermark.ts`)와 이미지 워터마크(`src/composition/image-watermark.ts`)는 같은 배치 규칙을 쓴다. 단일 배치는 원점 계산과 객체 중심 회전이고, 반복 배치는 spacing 검증, 타일 범위, stagger, 격자 루프다. 표현 차이는 하나다. 텍스트 타일은 프레임 전체를 회전해 연속 대각선 띠를 만들고, 이미지 타일은 격자를 유지한 채 각 타일을 중심 기준으로 회전한다.

## 결정

배치 규칙은 `src/composition/placement.internal.ts`가 소유한다. 위치 계산, 회전 상태 수명, 타일 범위, spacing 검증, stagger 좌표 생성이다. Canvas 스타일(font, fillStyle, blend mode, alpha)과 실제 draw는 워터마크 쪽에 남긴다.

frame 회전과 per-tile 회전은 통일하지 않는다. 좌표 반복 구현만 공유하고 표현 차이는 `rotationMode`로 명시한다.

## 모듈 계약

```ts
placeOnce(ctx, spec: PlaceOnceSpec, draw: (origin: Point) => void): Point
placeTiled(ctx, spec: PlaceTiledSpec, draw: (origin: Point) => void): void
```

`PlaceOnceSpec`은 `containerSize`, `objectSize`, `position`, `customPosition?`, `margin?`, `rotation?`을 받는다. `placeOnce()`는 `PositionCalculator.calculatePosition()`으로 원점을 구하고, 자체 `withCanvasState()` 범위에서 `applyRotation()` 후 `draw(origin)`을 호출하고 원점을 반환한다. `draw`가 던져도 Canvas 상태는 복구된다.

`PlaceTiledSpec`은 `containerSize`, `tileSize`, `spacing`, `stagger?`, `rotation?`, `rotationMode: 'frame' | 'per-tile'`, `context`를 받는다. `context`는 `OPTION_INVALID` 오류의 메시지 라벨이다. spacing이 유한 양수가 아니면 타일 루프가 전진하지 않으므로 `requirePositiveSpacing()`으로 먼저 거부한다.

좌표 계산은 Canvas 상태와 분리한다.

- `computeFrameTileBounds()` — `getOriginRotationCoverageBounds()`로 프레임 회전 시 필요한 역회전 범위를 구한다. rotation 0이면 범위가 캔버스와 같다.
- `computePerTileBounds()` — 원본 타일 크기와 회전된 bounding size(`getRotatedTileBoundingSize()`) 중 큰 쪽을 축별 패딩으로 쓴다.
- `iterateTileGrid()` — bounds, spacing, stagger로 draw 원점을 생성한다.

per-tile 패딩이 "큰 쪽"인 이유:

- 비정사각형 타일을 90도 배수가 아닌 각도로 회전하면 axis-aligned bounding box가 커진다. 원본 크기만 쓰면 가장자리 타일이 누락된다.
- 40×20 타일의 90도 회전처럼 bounding box가 작아지기도 한다. 회전 기준이 타일 중심이라 점유 범위가 원점에서 `width/2`만큼 밀려 있어, bounding size만 쓰면 겹치는 타일을 잃는다.

frame 모드는 루프 밖에서 `ctx.rotate()`를 한 번 적용한다. per-tile 모드는 타일마다 `withCanvasState()` 안에서 `applyRotation()`을 적용한다.

## 워터마크 호출 구조

두 워터마크 클래스는 배치 함수를 직접 부르지 않고 `src/composition/watermark-content.internal.ts`를 거친다. 배치 모듈을 둔 뒤 추가된 골격이며, ctx 획득 → `withCanvasState` → `prepare`(스타일 적용과 크기 측정) → `placeOnce`/`placeTiled` → `draw` 순서를 소유한다. 텍스트는 폰트를 설정해야 `measureText` 결과가 맞으므로 순서를 한 함수에 가둔다.

| 메서드 | 경로 |
| --- | --- |
| `TextWatermark.addToCanvas()` / `ImageWatermark.addToCanvas()` | `renderWatermarkContentOnce` → `placeOnce` |
| `TextWatermark.addRepeatingPattern()` | `renderWatermarkContentTiled` → `placeTiled`, `rotationMode: 'frame'` |
| `ImageWatermark.addRepeatingPattern()` | `renderWatermarkContentTiled` → `placeTiled`, `rotationMode: 'per-tile'` |

## 테스트

- `tests/unit/composition/placement.test.ts` — `placeOnce()`의 위치와 회전 순서, 범위·격자 좌표, spacing 검증, 두 회전 모드.
- `tests/unit/composition/canvas-drawing.test.ts` — `getRotatedTileBoundingSize()`의 회전 없음, 정사각형 90도, 비정사각형 비90도.
- `tests/unit/composition/watermark-image.test.ts` — 비정사각형 회전 타일의 가장자리 행·열 확장.

## 비범위

- `compose.ts`의 layers/grid/collage 배치. Position enum과 margin을 쓰지 않는 별도 좌표 모델이다.
- frame 회전과 per-tile 회전의 표현 통일.
- `canvas-drawing.internal.ts`의 `drawImageLayer()`는 `opacity || 1`이라 0을 1로 바꾼다. `compose.ts`는 opacity 0 레이어의 그리기를 생략해 이 경로를 피한다.
- `placement.internal.ts`는 공개하지 않는다.

## 재검토 조건

- rotation 0 경로의 좌표나 Canvas 호출 순서가 달라지는 변경은 회귀로 본다.
- 워터마크 외의 호출부가 같은 Position/margin 기반 반복 배치를 요구하면 이 인터페이스의 소비자로 추가할지 검토한다.
- layers/grid/collage가 같은 배치 의미를 채택하면 `compose.ts` 포함 여부를 따로 설계한다.
