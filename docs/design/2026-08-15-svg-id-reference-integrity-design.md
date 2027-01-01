# SVG id 참조 무결성 설계

## 배경

`SvgOptimizer`의 기본 옵션은 `removeMetadata`, `simplifyPaths`, `optimizeGradients`, `removeUnusedDefs`를 모두 켠다(`precision: 3`). 단계 중 id를 지우거나 정의를 합치는 것은 참조를 끊을 수 있다.

과거에는 `removeMetadata`가 참조 여부와 무관하게 모든 `id="..."`를 지웠다. `<use href="#g1">`의 대상이 사라졌고, 뒤 단계도 id를 찾지 못했다. 참조 판정은 `removeUnusedDefs`와 `prefixSvgIds`에 따로 구현돼 있었고, 전자는 `xlink:href`를 인식하지 못했다.

## 결정

참조 판정과 재작성을 `src/utils/svg-optimizer/collect-referenced-ids.internal.ts`에 모은다.

```ts
collectReferencedIds(doc: Document): Set<string>;
rewriteReferencedIds(doc: Document, replacements: Map<string, string>): void;
```

인식하는 참조 형태:

- presentation 속성의 `url(#id)`: `fill`, `stroke`, `filter`, `clip-path`, `mask`, `marker-start`, `marker-mid`, `marker-end`. 따옴표와 fallback 값을 허용하고 재작성 시 보존한다.
- fragment 속성의 `#id`: 속성 판정은 `svg-reference-attribute.internal.ts`, 분류와 재작성은 `prefix-svg-ids/reference-rewrite.internal.ts`를 재사용한다.

## 단계별 동작

| 단계 | id 처리 |
| --- | --- |
| `removeMetadata` | 참조되는 id를 보존하고 나머지를 지운다. 문서를 파싱할 수 없으면 참조 집합이 `null`이 되어 id를 하나도 지우지 않는다 |
| `optimizeGradients` | 중복 gradient를 제거하고, 제거된 id의 참조를 남은 id로 재작성한다 |
| `removeUnusedDefs` | `collectReferencedIds()`에 없는 `<defs>` 정의를 제거한다 |

`optimizer.internal.ts`는 각 단계가 문자열을 바꾼 경우에만 결과의 `optimizations`에 라벨을 추가한다.

`removeMetadata`를 켜면 미참조 정의의 id가 먼저 지워지므로, `removeUnusedDefs`의 id 기반 제거는 그 정의를 대상으로 삼지 못한다. 단계 순서 재설계는 비범위다.

## 함께 바꾼 공개 타입

`SvgOptimizationOptions.mergeElements`를 제거했다(Breaking). 어떤 단계도 읽지 않는 필드였다.

## 테스트

`tests/unit/utils/svg-optimizer.test.ts`가 참조 형태별 판정, 단계별 보존·제거, 기본 옵션 end-to-end 회귀, 파싱 실패 시 id 보존을 검증한다.

## 비범위와 알려진 제한

- `<style>` 본문과 `style` 속성의 `url(#id)`는 참조로 세지 않는다. 그 경로로만 참조되는 id는 `removeMetadata`가 지운다.
- 요소 병합 기능.
- 단계마다 따로 하는 파싱을 한 번으로 합치는 최적화.

## 재검토 조건

- CSS 안의 `url(#id)` 참조가 렌더링 버그로 보고되면 참조 형태에 추가한다.
- 파싱 중복이 성능 문제로 측정되면 파싱 결과를 공유한다.
