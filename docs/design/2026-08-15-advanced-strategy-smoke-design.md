# advanced 공개 API 종단 경로 스모크 테스트 설계

## 배경

`/advanced`의 고해상도 처리는 다음 계층을 지난다.

```
HighResolutionProcessor.resize()        (src/advanced-index.ts가 재노출하는 공개 표면)
  └─ resize-strategy.internal.ts의 adapter (direct / stepped / tiled)
       └─ SteppedProcessor.resizeWithSteps() / TiledProcessor.resizeInTiles()
```

계층별 계약 테스트는 바로 아래 계층을 `mockResolvedValue(stubCanvas)`로 바꾸고 호출 인자만 확인한다. 계층 사이 배선이 끊겨도 이 테스트들은 통과한다. 그래서 공개 API에서 실제 leaf까지 모킹 없이 지나가는 스모크 테스트를 둔다.

이 설계의 처음 진입점은 `AutoHighResProcessor.smartResize()`였다. 고해상도 처리 3개 클래스가 `HighResolutionProcessor`로 통합되면서(ADR-0007) 진입점이 `HighResolutionProcessor.resize()`로 바뀌었다.

## 테스트 구성

| 파일 | 확인 대상 |
| --- | --- |
| `tests/integration/advanced-strategy-smoke-jsdom.test.ts` | tiled·stepped leaf 도달, leaf 결과가 그대로 반환됨, adapter 레지스트리의 전략 목록 |
| `tests/browser/advanced-strategy-smoke.browser.test.ts` | tiled·stepped leaf 도달, 결과 Canvas의 (0,0) 픽셀 alpha가 0보다 큼 |

`tests/integration/`은 계층을 모킹으로 끊지 않고 관통 검증하는 테스트를 두는 디렉터리다.

## 결정

- 진입점은 `HighResolutionProcessor.resize()` 하나만 쓴다.
- leaf는 `forceStrategy: 'tiled' | 'stepped'`로 고정한다. priority 기반 자동 선택에 기대면 임계값이 바뀔 때 어느 leaf에 도달하는지 달라진다.
- `forceStrategy`를 지정하면 고해상도 경로에 진입한다. 테스트 입력(32×32 → 4×4, 축소 배율 8)은 배율 임계값 4도 넘는다.
- spy는 `mockImplementation`/`mockResolvedValue` 없이 건다. 원본 구현이 그대로 실행되고 호출 여부만 관찰한다.
- `result.canvas`가 spy가 기록한 leaf 반환값과 같은 객체인지 확인한다. leaf가 던지면 `resize()`는 표준 경로로 폴백하며, 폴백도 크기가 맞는 Canvas를 만든다. 크기 검증만으로는 둘을 구분할 수 없다.
- 크기와 객체 동일성만으로는 빈 Canvas를 잡지 못한다. 픽셀 확인은 브라우저 테스트가 맡는다.

## 비범위

- DIRECT 전략의 별도 스모크. direct adapter는 leaf 프로세서를 거치지 않고 `drawImage`를 직접 실행한다.
- 계층별 mock 기반 계약 테스트의 대체. 그 테스트는 인자 전달을 확인하고, 스모크 테스트는 배선을 확인한다.

## 재검토 조건

`RESIZE_STRATEGY_ADAPTERS`에 새 전략이 추가되면 대응 케이스를 추가한다. jsdom 스모크의 레지스트리 키 검사가 전략 목록 변경 시 실패해 이를 알린다.
