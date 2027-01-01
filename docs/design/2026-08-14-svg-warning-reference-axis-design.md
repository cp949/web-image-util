# SVG 경고 축의 참조 판정 소비 설계

## 배경

`classifyUriRef(value, mode) → { verdict, reason }`이 참조 판정의 단일 소유자다(`2026-08-13-svg-uri-ref-verdict-design.md`). strict sanitizer의 입력 경고는 한때 술어 3개를 AND로 조립해 같은 질문에 답했다. 동작은 맞았지만 "단일 판정"을 선언한 채 소비자 하나가 판정을 재조립하고 있었고, 경고 대상이 sanitizer의 제거 대상과 같다는 관계가 코드에서 보이지 않았다.

## 결정과 현재 구조

경고 여부는 strict reason 집합 검사 하나로 정한다.

- `src/svg-sanitizer/classify-attribute-threat.internal.ts`가 속성을 event-handler → reference → css 순서로 분류하고, reference에는 `classifyUriRef(value, 'strict').reason`을 함께 돌려준다. 입력 경고와 강제 정책 단계(`enforce-dom-policy.internal.ts`)가 이 분기를 공유한다.
- `src/svg-sanitizer/warnings.internal.ts`는 경고를 내지 않는 집합을 이름으로 두고 부정한다.

```ts
const NON_WARNING_REFERENCE_REASONS: ReadonlySet<UriRefReason> = new Set<UriRefReason>([
  'internal-fragment',
  'safe-raster-data',
  'canonical-svg-data',
  'nested-svg-data',
]);
```

여집합 `{empty, normalized-empty, boundary-quote, unsafe-data, external}`은 `sanitizeUriValue()`의 `default → null` 분기와 같다. 경고가 "외부 URI 참조 속성이 제거되었습니다"이므로 두 집합은 같아야 한다. 다만 sanitizer는 재귀 깊이 초과나 nested SVG 디코드 실패 같은 메커니즘 사유로도 제거하므로, 일치는 reason 수준에 한정된다.

경고를 내는 집합(5종)을 직접 명명하는 안도 있었다. 축이 명시적이라는 목적은 현재 형태로도 충족되어 바꾸지 않는다.

| 소비자 | 기준 | 대상 reason 수 |
| --- | --- | --- |
| `dom-signals` (진단 집계) | `COUNTED_REFERENCE_REASONS` | 3 |
| 입력 경고 (제거 보고) | `NON_WARNING_REFERENCE_REASONS`의 여집합 | 5 |
| intake guard (거부) | `verdict === 'threat'` | 4 |

모드는 `'strict'`다. 문자참조 fragment처럼 strict와 lightweight의 답이 다른 입력이 있다.

## 테스트

- `tests/unit/svg-sanitizer/warnings-uri-axis.test.ts` — `collectInputPolicyWarnings()`로 reason 9종의 경고 발생 여부를 고정한다.
- `tests/unit/svg-sanitizer/classify-attribute-threat.test.ts` — 분류 순서와 결과.

## 비범위

- `inspect-sanitization/stage-collectors.internal.ts`의 `collectEmbeddedImageStages`는 `data:` 값을 `nested-svg-resanitized` / `data-image-preserved` / `data-image-blocked`로 따로 가른다. 디코드 가능 여부라는 `classifyUriRef`에 없는 구분이 필요하다. 예를 들어 디코드할 수 없는 `data:image/svg+xml`은 여기서 blocked이고 판정에서는 `nested-svg-data`다. 흡수하려면 인터페이스가 바뀌므로 별도 설계가 필요하다.
- 공개 warning 문자열.
- 상한을 넘는 `data:image/svg+xml`은 `nested-svg-data`라 입력 경고 단계에서 세지 않는다. 속성이 강제 정책 단계까지 남으면 그 단계가 제거하며 경고를 낸다(코드 기준이며 실행으로 확인하지 않았다).

## 재검토 조건

- 경고 집합과 `sanitizeUriValue()`의 제거 분기가 어긋나는 reason이 생기면 의도인지 확인한다.
- reason을 추가하면 세 집합(진단 집계, 경고 제외, guard 거부)의 소속을 각각 정한다. 새 reason은 기본적으로 경고 대상이 된다.
