# SVG 참조 판정 인터페이스 설계

## 배경

`CONTEXT.md`는 위협 정책을 "SVG에서 무엇이 위험한 참조·요소·속성인가에 대한 판정 규칙의 단일 소유자"로 정의한다.

참조 판정이 여러 술어로 흩어져 있던 때에는 같은 입력에 서로 다른 답이 나왔다. `<image href="">`는 sanitizer에서 제거, intake guard에서 허용, 진단에서 제거 집계였다. 정규화 방식도 소비자마다 달랐다. 이 차이는 산문 주석에만 있었고 타입이 아무것도 강제하지 않았다.

CSS 위험 구문 정규식도 위협 정책과 진단 수집기에 복사본이 있어, 한쪽은 제거하고 한쪽은 셌다.

## 결정

참조 판정은 이유 코드를 돌려주는 함수 하나(`classifyUriRef`)가 소유한다. "제거 / 거부 / 집계"는 소비자 쪽 동작으로만 남는다. CSS 위험 구문은 탐지와 제거를 한 항목이 소유하는 테이블 1벌이다.

## 판정 계약

`src/utils/svg-threat-policy.internal.ts`에 있다.

```ts
export type UriRefReason =
  | 'internal-fragment'   // 정규화 후 #id
  | 'empty'               // 원본 trim이 빈 값
  | 'normalized-empty'    // 원본은 비지 않으나 정규화하면 빈 값
  | 'boundary-quote'      // 경계 따옴표/백슬래시로 시작
  | 'safe-raster-data'    // 상한 이내 허용 MIME data:image/*
  | 'canonical-svg-data'  // sanitizer가 emit한 base64 data:image/svg+xml
  | 'nested-svg-data'     // 그 외 data:image/svg+xml, 재귀 정제 대상
  | 'unsafe-data'         // 나머지 data: (비허용 MIME, 상한 초과, 파싱 실패)
  | 'external';           // 상대 경로, 명시 스킴, 기타

export interface UriRefVerdict {
  /** 위협 여부. "허용 여부"가 아니다. 소비자 동작은 reason이 정한다. */
  verdict: 'threat' | 'no-threat';
  reason: UriRefReason;
}

export function classifyUriRef(value: string, mode: SvgThreatPolicyMode): UriRefVerdict;
```

`verdict`를 위협 여부로 정의한 이유: "허용 여부"로 두면 `empty`에서 모순이 난다. sanitizer는 제거하고 intake guard는 허용한다. 위협 축에서 `empty`는 `no-threat`이고, sanitizer의 제거는 위생 동작이다.

### 검사 순서

순서가 계약의 일부다.

1. `data:` 계열은 원본 값 기준 `isDataURLString(value)`로 가른다.
2. 원본 `trim()`이 비면 `empty`.
3. `normalizePolicyValue(value)`가 비면 `normalized-empty`.
4. 경계 따옴표/백슬래시로 시작하면 `boundary-quote`.
5. 모드별 정규화 후 `#`로 시작하면 `internal-fragment`, 아니면 `external`. strict는 `trim()`, lightweight는 `normalizePolicyValue()`다.

- 원본 기준 `data:` 감지를 택한 이유: `&#100;ata:image/png;base64,…`는 원본 기준 `data:`가 아니고 정규화 기준으로는 맞다. 정규화 기준으로 바꾸면 진단 집계가 달라진다.
- 빈 값을 둘로 나눈 이유: `&#32;`는 원본 `trim()`으로는 비지 않고 정규화하면 빈다. 진단 수집기는 원본 기준으로 집계하고 intake guard는 정규화 기준으로 허용하므로, 한 코드로 묶을 수 없다.
- 빈 값 검사가 경계 따옴표보다 먼저인 이유: `&quot;`(따옴표 단독)를 허용하는 intake guard 동작을 유지한다.
- 모드에 따라 reason이 갈릴 수 있다. `&#35;frag`는 strict에서 `external`, lightweight에서 `internal-fragment`다. strict는 문자참조를 디코드하지 않는다.

## 소비자 매핑

| reason | verdict | `sanitizeUriValue` | intake guard | `dom-signals` | `dom-analysis` |
| --- | --- | --- | --- | --- | --- |
| `internal-fragment` | no-threat | 보존 | 허용 | skip | skip |
| `empty` | no-threat | **제거** | 허용 | **집계** | skip |
| `normalized-empty` | no-threat | **제거** | 허용 | skip | skip |
| `safe-raster-data` | no-threat | 보존 | 허용 | skip | skip |
| `canonical-svg-data` | no-threat | 재귀 정제 | 허용 | skip | skip |
| `nested-svg-data` | threat | **재귀 정제** | 거부 | skip | 집계 |
| `unsafe-data` | threat | 제거 | 거부 | skip | 집계 |
| `boundary-quote` | threat | 제거 | 거부 | 집계 | 집계 |
| `external` | threat | 제거 | 거부 | 집계 | 집계 |

굵은 칸이 "답은 하나, 동작은 셋"인 지점이다. `empty`는 위협이 아닌데 sanitizer가 제거하고, `nested-svg-data`는 위협인데 sanitizer만 재귀 정제로 무해화한다.

소비자별 구현:

- `sanitizeUriValue()` — 값 변환(재귀 정제, 재인코딩)을 담당한다. `MAX_NESTED_SVG_DEPTH` 검사와 디코드 실패 시 제거는 판정이 아니라 재귀 메커니즘이라 이 함수에 있다. lightweight 엔진(`utils/svg-sanitizer.ts`)과 strict 어댑터(`svg-sanitizer/reference-policy.internal.ts`)가 호출한다.
- intake guard(`core/source-converter/svg/intake-guard.internal.ts`) — `verdict === 'threat'`이면 거부한다. 속성값은 `utils/svg-raw-tag-scan.internal.ts`로 원문에서 추출하며 임의 namespace prefix의 `href`도 대상이다. CSS `url()` 값은 escape·엔티티 디코드 변형까지 판정한다.
- `utils/svg-inspection/dom-signals.internal.ts` — `COUNTED_REFERENCE_REASONS`(`empty`, `boundary-quote`, `external`)만 센다. `data:` 계열은 embedded image 단계가 따로 처리해 이중 카운트를 막는다.
- `utils/svg-inspection/dom-analysis.internal.ts` — 디코드 변형 중 하나라도 `threat`이면 센다.
- strict 입력 경고 — `svg-sanitizer/classify-attribute-threat.internal.ts`가 strict reason을 돌려주고 경고 수집기가 reason 집합으로 거른다(`2026-08-14-svg-warning-reference-axis-design.md`).

## CSS 구문 테이블

```ts
interface DangerousCssConstruct {
  code: 'at-import' | 'image-set' | 'expression' | 'moz-binding';
  /** 존재 탐지. /g 없음(lastIndex 상태 없음) */
  detect: RegExp;
  /** 값 단위 제거. /g lastIndex 공유를 피해 팩토리 */
  createStripPattern(): RegExp;
}

/** 배열 순서가 곧 제거 순서다. */
export const DANGEROUS_CSS_CONSTRUCTS: readonly DangerousCssConstruct[];

/** CSS escape 디코드 프로브. 디코드 결과와 위험 노출 여부를 함께 준다. */
export function probeDecodedCss(css: string): { decoded: string; revealsDangerous: boolean };
```

`sanitizeCssValue()`와 `utils/svg-inspection/css-signals.internal.ts`가 같은 테이블을 같은 순서로 순회한다. 전자는 제거하고 후자는 replacer에서 센다. `probeDecodedCss`가 디코드 결과를 함께 돌려주는 이유는 진단 쪽이 디코드된 문자열로 다시 세기 때문이다.

## 테스트

- `tests/unit/utils/svg-threat-policy-uri-axes.test.ts` — 코퍼스 39행 × 6축 특성화 표. strict/lightweight의 fragment 판정, 두 모드의 `sanitizeUriValue` 결과, threat 여부, 진단 집계 여부를 고정한다. reason 9종을 각각 2행 이상 덮는다.
- `tests/unit/utils/svg-threat-policy-css-axes.test.ts` — CSS 코퍼스 17행 × 3축.
- `tests/unit/svg-sanitizer/warnings-uri-axis.test.ts` — strict reason과 공개 URI 경고 출력.
- `tests/unit/utils/svg-inspection-axis-alignment.test.ts` — 진단 API와 실제 동작의 정합. 특성화 표는 판정 값 자체를 고정하므로 역할이 다르다.

코퍼스에 반드시 두는 함정 입력:

| 입력 | 이유 |
| --- | --- |
| `&#100;ata:image/png;base64,iVBORw0KGgo=` | 원본 기준 `data:` 아님, 정규화 기준 맞음. `external` |
| `"data:image/png;base64,iVBORw0KGgo="` | 따옴표 때문에 data 분기를 타지 않음. `boundary-quote` |
| `&#32;` | `normalized-empty`, 진단 미집계 |
| `&quot;` | 빈 값 검사가 먼저라 `normalized-empty` |

## 비범위

- 소비자 간 발산 자체를 없애지 않는다. 표의 굵은 칸은 의도된 동작이다.
- 요소·속성 정책(`FORBIDDEN_SVG_ELEMENT_NAMES`, `isEventHandlerAttributeName`, `stripDoctypeAndEntityDeclarations`)은 참조 판정과 별개다.
- 위협 정책 모듈은 한 파일로 둔다(URI / CSS / 요소·속성 절로 나뉜다). 450줄을 넘으면 분리를 검토한다.

## 재검토 조건

특성화 표가 소비자 매핑 표와 어긋나는 항목을 드러내면 표가 정답이다. 매핑 표를 먼저 고치고 설계를 다시 읽는다.

reason 9종으로 새 소비자를 재현할 수 없으면 코드를 늘리기 전에 판정 축이 하나 더 있는지 확인한다.
