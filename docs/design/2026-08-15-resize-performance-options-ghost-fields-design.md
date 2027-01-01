# ResizePerformanceOptions 유령 필드 제거 설계

## 현재 계약

`ResizePerformanceOptions`(`src/core/performance-config.ts`)의 필드는 `BatchResizer.processAll()`이 읽는 두 개다.

| 프로파일 | `concurrency` | `timeout`(초) |
| --- | --- | --- |
| `fast` | 4 | 15 |
| `balanced`(기본) | 2 | 30 |
| `quality` | 1 | 60 |

`ResizePerformance.memoryEfficientBatch()`는 `concurrency: 1`, `timeout: 120`으로 `BatchResizer`를 만들고, 각 작업을 `priority: 'fast'`, `forceStrategy: 'tiled'`로 실행한다.

## 배경

과거 타입과 프리셋에는 `useCanvasPool`, `memoryLimitMB`도 있었다. 어떤 코드도 읽지 않았다. `memoryEfficientBatch()`가 `memoryLimitMB: 64`를 넘겨도 효과가 없었다.

## 결정

두 필드를 타입, 프리셋, 호출부에서 제거했다(Breaking).

기각한 대안: 두 필드를 실제 기능에 연결한다.

- `CanvasPool`과 `AutoMemoryManager`는 전역 싱글톤이고, 인스턴스별 한도 개념이 없다.
- 동시에 실행되는 `BatchResizer` 인스턴스가 서로 다른 값을 요구하면 전역 상태가 충돌한다.
- Canvas는 `BatchResizer`가 아니라 하위 처리 계층이 만든다. 값을 전달하려면 여러 파일에 새 배선이 필요하다.

## 테스트

`tests/unit/core/performance-config.test.ts`, `performance-utils.test.ts`, `batch-resizer.test.ts`가 남은 두 필드의 프리셋 값, override 병합, 설정 복사본 불변성을 검증한다.

## 비범위

- 인스턴스별 메모리 한도나 Canvas pool 사용 여부 옵션.
