# 프로세서 인터페이스 출력 표면 정합 설계

## 배경

체이닝 표면을 선언하는 타입이 실제 구현보다 좁으면, 런타임에는 동작하는 호출이 컴파일에서 막힌다. 선언이 두 벌이던 때에 shortcut 체인의 반환 타입에는 `toCanvasDetailed`/`toElement`/`toArrayBuffer`/`toUint8Array`가 없었다. 한쪽 인터페이스에만 출력 메서드를 추가한 것이 원인이었다.

## 결정과 현재 구조

선언은 `IImageProcessor`(`src/types/processor-interface.ts`) 하나이고, 출력 메서드 8개를 모두 선언한다.

`toBlob`, `toDataURL`, `toFile`, `toCanvas`, `toCanvasDetailed`, `toElement`, `toArrayBuffer`, `toUint8Array`

- `ImageProcessor implements IImageProcessor`
- `processImage()`와 `ImageShortcutBuilder`의 메서드가 `IImageProcessor`를 반환한다.
- `ImageShortcutBuilder`는 구체 클래스 대신 이 인터페이스에 의존해 `processor.ts`와의 순환 참조를 피한다. shortcut 진입점은 `imageShortcut()`이며, shortcut 메서드 표면은 별도 미러 인터페이스 없이 클래스가 겸한다.

처음에는 두 인터페이스를 둔 채 누락 메서드만 채웠고, 통합은 diff가 커서 미뤘다. 이후 상태 제네릭을 제거하면서 `TypedImageProcessor`와 상태 타입을 삭제해 선언이 하나가 됐다. 따라서 "한쪽만 고치는" 재발 경로는 없다.

## resize 1회 제약은 타입으로 표현하지 않는다

`resize()`/`transform()`의 1회·순서 제약은 `LazyRenderPipeline`의 런타임 가드(`MULTIPLE_RESIZE_NOT_ALLOWED` 등)만 집행한다.

상태 브랜드와 `this` 제약을 쓰던 방식은 실제로 아무 타입 에러도 내지 않았다. `resize().resize()`가 `tsc`를 통과했고, 두 상태 타입이 구조적으로 서로 대입 가능했다. `@ts-expect-error` 테스트로도 고정할 수 없었다. 새 상태 브랜드 타입으로 재현하지 않는다.

## 테스트

- `tests/shortcut/shortcut-types.test.ts` — shortcut 결과의 출력 메서드 8개. vitest는 타입을 지우므로 표면 축소는 `pnpm typecheck`가 잡는다.
- `tests/unit/processor/processor-resize/multiple-resize-guard-jsdom.test.ts` — resize 1회 런타임 가드.

## 비범위

- `ProcessorFactory`(`src/types/typed-processor.internal.ts`)는 타입 테스트가 사용하는 팩토리 별칭이다.
- `IImageProcessor`를 루트 `src/index.ts`에서 export하지 않는다.

## 재검토 조건

- `ImageProcessor`에 출력 메서드를 추가하면 `IImageProcessor`에도 반영한다.
- resize 1회 제약을 컴파일 타임에 강제해야 할 필요가 커지면 상태 판별 방식을 별도 설계로 다룬다.
