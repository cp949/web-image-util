# SVG 참조 속성 판정 통합 설계

## 배경

"이 속성이 `href`/`xlink:href`/`src` 참조를 담는가"는 DOM 기반 소비자가 공통으로 필요로 하는 구조적 판정이다. 과거에는 4곳에 따로 구현돼 있었다. `prefix-svg-ids`의 구현만 이름 3개를 비교해, `xmlns:foo` + `foo:href="#icon"`처럼 비표준 prefix로 선언한 XLink 참조를 놓쳤다.

그 결과 `prefixSvgIds()`는 id만 바꾸고 참조를 남겨 dangling reference를 만들었다. 같은 판정을 쓰던 `SvgOptimizer`는 사용 중인 `<defs>` 정의를 지웠다.

## 결정

`src/utils/svg-reference-attribute.internal.ts`가 단일 소유한다. 아무것도 import하지 않는 leaf이며 public export가 아니다.

```ts
export const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink';
export function isReferenceAttribute(element: Element, attrName: string): boolean;
export function readReferenceAttribute(element: Element, attrName: string): string | null;
```

- 소문자 이름이 `href`/`xlink:href`/`src`면 바로 참이다. 무관한 속성마다 DOM 조회를 하지 않는다.
- `*:href`, `*:src` 후보만 속성 노드를 읽어 `localName`을 확인한다.
- `xmlns:*` 선언은 참조가 아니다.
- 값은 전달받은 qualified name으로 읽는다. 같은 `localName`의 다른 namespace 속성과 섞이지 않는다.
- 소문자 이름은 함수 안에서 만든다. 호출자가 미리 계산해 넘기지 않는다.

### 레이어 배치

- `svg-inspection`에 두지 않는다. strict 집행 엔진이 진단 레이어에 의존하게 된다.
- `svg-document.internal.ts`에 두지 않는다. 그 모듈의 책임은 DOM 파싱 경계이고 속성 판정은 소비자 책임이다.

## 소비자

| 소비자 | 경로 |
| --- | --- |
| strict 집행 엔진과 입력 진단 | `svg-sanitizer/classify-attribute-threat.internal.ts` |
| sanitizer 영향 진단 | `svg-inspection/sanitizer-exports.internal.ts`의 재노출 |
| `inspectSvg` 신호 수집 | `svg-inspection/dom-signals.internal.ts`, `dom-analysis.internal.ts` |
| id prefix | `prefix-svg-ids/reference-rewrite.internal.ts` |
| optimizer | `svg-optimizer/collect-referenced-ids.internal.ts` |

처음 설계에서는 `enforce-dom-policy.internal.ts`와 `warnings.internal.ts`가 직접 호출했다. 이후 분기 순서를 `classifyAttributeThreat()`에 모으면서 두 파일은 이 함수를 거친다.

파싱 전 문자열을 다루는 lightweight 엔진과 intake guard는 이 leaf를 쓰지 않는다. `svg-raw-tag-scan.internal.ts`가 임의 prefix의 `href`와 `src`를 문자열에서 찾는다. namespace는 해석하지 않는다.

## 범위에서 제외

- `writeReferenceAttribute()`. 참조 판정과 다른 책임이고 소비자가 하나라 `prefix-svg-ids`에 둔다. 기존 속성은 qualified name으로 찾아 값만 바꾼다.
- `svg-compatibility/attributes.internal.ts`의 별도 `XLINK_NAMESPACE`. namespace 선언 추가와 `xlink:href` 마이그레이션용이며 참조 판정이 아니다.
- presentation 속성의 `url(#id)` 판정.
- `on*` 이벤트 핸들러 판정. 소비자별로 판정 폭이 다르다.

## 테스트

- `tests/unit/utils/svg-reference-attribute.test.ts`: 표준·비표준 prefix, `xmlns:*` 제외, qualified name 읽기.
- `tests/unit/utils/prefix-svg-ids-reference-rewrite.test.ts`: `foo:href` 재작성.
- `tests/unit/utils/svg-optimizer.test.ts`: `foo:href` 참조 판정과 `<defs>` 보존.
- `tests/unit/svg-sanitizer/enforce-dom-policy.test.ts`: raw DOM에 strict 후처리를 직접 적용한다. DOMPurify가 비표준 prefix 속성을 먼저 지우므로 `sanitizeSvgStrict()` 수준 테스트만으로는 이 분기를 확인할 수 없다.
- `tests/security/strict-svg-sanitizer.test.ts`: strict 출력에 `foo:href` 외부 참조가 남지 않음.

## 재검토 조건

- `prefix-svg-ids` 밖에 두 번째 쓰기 소비자가 생기면 `writeReferenceAttribute()`의 위치와 시그니처를 다시 정한다.
- `svg-compatibility`가 참조 판정을 필요로 하면 이 leaf를 쓴다.
