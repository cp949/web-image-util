# BlendMode 계약과 구현의 정합 설계

## 배경

`BlendMode`(`src/filters/filter-blend-mode.internal.ts`)는 12개 블렌드 모드를 enum으로 선언한다. `applyBlendMode()`(`src/filters/filter-blending.internal.ts`)는 12개 전부를 처리한다.

이 설계 전에는 `MULTIPLY`/`SCREEN`/`OVERLAY`만 구현돼 있었다. 나머지 값은 필터 결과를 그대로 통과시켜 `NORMAL`과 픽셀이 같았다. 타입 검사와 테스트 모두 이 차이를 잡지 못했다.

## 결정

enum이 선언한 모드를 전부 구현한다.

- 모든 모드가 `original: ImageData`, `filtered: ImageData`를 받아 새 `ImageData`를 돌려주는 순수 픽셀 함수다. 새 상태나 배선이 필요 없다.
- [CSS Compositing and Blending Level 1](https://www.w3.org/TR/compositing-1/)에 공식이 정의돼 있다.

기각한 대안: enum을 구현된 값으로 좁히고 `validateFilterChain()`이 나머지를 거부한다. 타입 표면을 줄이는 breaking change이고 기능 삭제 방향이다.

### 미지원 값 처리

- `switch`의 `default`는 `const unhandledMode: never = blendMode`로 둔다. enum에 값을 추가하고 case를 빠뜨리면 컴파일 오류가 난다. `source-converter/loaders/string.internal.ts`와 같은 관례다.
- `NORMAL`은 로직이 없어도 case를 명시한다. 빠지면 `never` 대입이 컴파일되지 않는다.
- 타입을 우회해 런타임에 `default`에 도달하면 `createUnsupportedBlendModeError()`(`filter-errors.internal.ts`)의 `Error`를 던진다.
- `validateFilterChain()`도 `blend` 값이 `BlendMode` 멤버인지 확인하고, 아니면 `valid: false`를 돌려준다.

## 적용 위치

`applyFilter()`(`src/filters/plugin-system.ts`)는 `blend`가 지정돼 있고 `NORMAL`이 아니면 `applyBlendMode()`를 호출한다. `opacity < 1`이면 그 뒤에 원본과 선형 보간한다.

## 공식

Cb는 원본(`original`), Cs는 필터 결과(`filtered`)다. alpha는 원본 값을 유지한다.

| BlendMode | 공식 |
| --- | --- |
| `NORMAL` | `Cs` |
| `MULTIPLY` | `Cb·Cs` |
| `SCREEN` | `1-(1-Cb)·(1-Cs)` |
| `OVERLAY` | `Cb<0.5 → 2·Cb·Cs`, 아니면 `1-2·(1-Cb)·(1-Cs)` |
| `DARKEN` | `min(Cb, Cs)` |
| `LIGHTEN` | `max(Cb, Cs)` |
| `COLOR_DODGE` | `Cb=0 → 0`; `Cs=1 → 1`; 그 외 `min(1, Cb/(1-Cs))` |
| `COLOR_BURN` | `Cb=1 → 1`; `Cs=0 → 0`; 그 외 `1-min(1, (1-Cb)/Cs)` |
| `HARD_LIGHT` | `Cs<0.5 → 2·Cb·Cs`, 아니면 `1-2·(1-Cb)·(1-Cs)` |
| `SOFT_LIGHT` | `Cs≤0.5 → Cb-(1-2Cs)·Cb·(1-Cb)`, 아니면 `Cb+(2Cs-1)·(D(Cb)-Cb)`. `D(x)`는 `x≤0.25`이면 `((16x-12)x+4)x`, 아니면 `√x` |
| `DIFFERENCE` | `\|Cb-Cs\|` |
| `EXCLUSION` | `Cb+Cs-2·Cb·Cs` |

`HARD_LIGHT`는 `OVERLAY`의 Cb/Cs를 바꾼 관계다. 분기 없는 공식은 채널별로 인라인 전개하고, 분기가 있는 `COLOR_DODGE`/`COLOR_BURN`/`SOFT_LIGHT`만 모듈 비공개 helper로 둔다.

## 테스트

- `tests/unit/filters/filter-blending.test.ts`: 모드별 픽셀 값, 경계 분기, `NORMAL` 통과, 미지원 값 예외. 기대값은 공식을 표현식으로 써서 유도한다.
- `tests/unit/filters/plugin-system-application.test.ts`: `applyFilter({ blend })` 경로의 모드별 회귀. 더미 필터가 R 채널만 바꾸므로, 결과가 `Cs`와 같아져 무동작과 구분되지 않는 입력을 피한다.

## 알려진 제한

`/advanced`는 `BlendMode`를 타입으로만 export한다(`export type`). 공개 진입점 중 enum 값을 export하는 곳은 없다.
