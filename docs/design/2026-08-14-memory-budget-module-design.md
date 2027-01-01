# 메모리 예산 모듈 설계

## 배경

`performance.memory`(Chromium 전용 heap 정보)는 여러 계층이 읽는다. 읽는 코드가 파일마다 따로 있던 때에는 반환 shape가 갈렸고, 값을 못 읽을 때의 fallback이 각자의 추측이었다. 같은 숫자 512MB가 한 곳에서는 여유 메모리, 다른 곳에서는 한도를 뜻했다. `global.gc()` 직접 호출도 흩어져 있었고, 브라우저 전용 라이브러리에 Node 전용 분기가 여러 곳에 있는 셈이었다.

## 결정

`src/utils/browser-capabilities/memory.internal.ts`가 메모리 상태 읽기, fallback, GC 요청 메커니즘을 단일 소유한다. 임계값과 호출 시점은 소비자 정책으로 남긴다.

이 디렉터리의 `capabilityCache`는 쓰지 않는다. 캐시는 정적 기능 플래그용이고 메모리는 호출마다 바뀐다.

## 모듈 계약

```ts
export interface MemoryBudget {
  usedMB: number;
  limitMB: number;
  availableMB: number;
  pressure: number; // used/limit, 0~1. 버킷 분류는 소비자가 한다
}

export interface MemoryProbe {
  read(): MemoryBudget | undefined;
}

export function readMemoryBudget(): MemoryBudget;
export function requestMemoryRelief(): boolean;
export function setMemoryProbe(probe: MemoryProbe): void;
export function resetMemoryProbe(): void;
```

- `performance.memory`를 읽지 못하는 환경(Firefox/Safari, SSR, jsdom)의 fallback은 `{ usedMB: 128, limitMB: 512, availableMB: 384, pressure: 0.25 }` 하나다. 네 필드가 서로 정합하고, "낮은 압박" 값이라 압박 분기가 오탐하지 않는다.
- Chromium 프로브의 MB 값은 정수로 반올림한다. `pressure`는 원시 바이트 비율이다.
- `requestMemoryRelief()`는 `global.gc`가 있을 때만 호출하고 호출 여부를 반환한다. 반환값은 트리거 시에만 로그를 남기는 소비자가 쓴다.
- `readMemoryBudget`/`requestMemoryRelief`는 `browser-capabilities/index.ts` 배럴에 올리고, `setMemoryProbe`/`resetMemoryProbe`는 올리지 않는다. 테스트 전용 진입점은 파일에서 직접 import한다(`image-decode.internal.ts`의 adapter와 같은 관례).

## 소비자

| 소비자 | 사용하는 값 | 로컬 정책 |
| --- | --- | --- |
| `base/canvas-pool.internal.ts` | `availableMB` | 풀 크기 1024/512/256MB 구간 |
| `core/performance-utils.ts` (`ResizePerformance.getMemoryInfo()`) | `usedMB`, `limitMB`, `pressure` | `pressureLevel` 버킷 0.5/0.8 |
| `core/auto-memory-manager.internal.ts` | 전체 | `pressure > 0.8`이면 풀 비우기와 GC 요청, 5초 쿨다운 |
| `core/high-res-processor.ts` | `availableMB`, `pressure`, `usedMB` | `pressure > 0.8`이면 풀 비우기와 GC 요청 |
| `base/tiled-processor.internal.ts` | 없음(GC 요청만) | `enableMemoryMonitoring`이면 청크마다 압력과 무관하게 요청 |

`ResizePerformance.getMemoryInfo()`는 `/advanced` 공개 표면이므로 fallback 값은 소비자가 관찰할 수 있다.

## 테스트

- `tests/unit/utils/browser-capabilities/memory.test.ts` — probe 값 전달, fallback, GC 요청 반환값, probe 주입·복원.
- `tests/unit/core/performance-utils.test.ts` — fallback과 `pressureLevel` 경계.

## 비범위

- 소비자 임계값의 통일이나 재산정. 고해상도 전략 선택 임계값은 메모리 압박 판정과 다른 문제다.
- `tiled-processor`의 GC 요청을 압력 기반으로 바꾸는 것.
- `AutoMemoryManager`를 이 모듈로 흡수하는 것. 최적화 오케스트레이션(풀 정리, 쿨다운, 통계)은 별개 책임이다.

## 재검토 조건

- Firefox/Safari 등에서 압박 분기 오탐·미탐이 보고되면 fallback 값을 다시 논의한다.
- `tiled-processor`의 무조건 GC 요청이 성능 문제로 보고되면 압력 게이팅을 별도 설계로 다룬다.
