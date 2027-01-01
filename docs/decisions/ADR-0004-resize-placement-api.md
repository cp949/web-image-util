# ADR-0004: resize placement(position 필드) API 설계

## 상태

Accepted

## 배경

- 로드맵 Track 1B. 결정 전에는 `cover`/`contain`의 배치가 중앙 정렬로 고정돼 있었다(배치 계산 로직이 `fit`과 무관하게 항상 중앙 좌표를 계산). 특정 피사체를 강조하려면 별도 crop 계산이 필요했다.
- 설계 인터뷰(2026-09-12)로 어휘·좌표계·API 위치를 확정했다. 이 ADR은 결정의 요약이다(영향 절 참조).

## 결정

1. gravity(9칸 문자열)와 focal-point(`{x, y}`, 0~1 정규화)를 `resize()`의 `position` 필드 하나로 표현한다. `cover`는 둘 다 받고, `contain`은 gravity만 받는다(`contain`은 전체를 자르지 않아 focal-point의 존재 이유가 없다).
2. gravity 값 집합은 워터마크/오버레이 배치용 `SimplePosition`(9칸, `custom` 없음, `center` 표기)과 동일하지만, resize 옵션 타입에 독립 타입(`ResizeGravity`)으로 재정의한다. 워터마크/오버레이 배치 모듈을 import하지 않는다 — core 타입 모듈이 부수 기능 모듈에 의존하는 역방향 결합을 피한다.
3. `fill`/`maxFit`/`minFit`/`clampFit`(ADR-0009)/`scale`은 offset이 구조적으로 항상 0이라 `position` 필드 자체를 두지 않는다.
4. focal-point 좌표계는 0~1 정규화다. transform crop의 원본 픽셀 좌표계(ADR-0002)와 의도적으로 다르다 — crop은 절대 좌표 지정이 목적이고 focal-point는 소스 크기와 무관하게 재사용 가능한 상대적 지점 지정이 목적이다.
5. 값 검증은 엄격하게 한다: 잘못된 gravity 문자열, 범위 밖 focal-point, `contain`에 focal-point 객체를 잘못 전달하는 경우 모두 `OPTION_INVALID`로 거부한다. 단 focal-point는 `±1e-6` 이내 오차를 부동소수점 노이즈로 보고 `0`/`1`로 clamp한 뒤 통과시킨다.
6. `createThumbnail()`/`createAvatar()` 프리셋도 `position` 옵션을 받는다. 연동 규칙은 ADR-0006이 정한다. `imageShortcut()`의 `coverBox()`/`containBox()`도 `position`을 받는다.

## 근거

- 별도 메서드 대신 `resize()` 필드로 둔 이유: gravity/focal-point는 cover/contain의 offset 계산에 내재된 값이라 체인 위치 독립성이 필요 없다. box()(ADR-0003)가 분리된 이유("여러 옛 메커니즘 통합 + 항상 최외곽 적용")가 여기엔 해당하지 않는다.
- `SimplePosition` 값 재사용 + 독립 타입 선언: 라이브러리 전체에서 "박스 안 배치"라는 개념의 어휘를 통일하면서도, core 타입 모듈이 워터마크/오버레이 배치 모듈에 의존하는 역방향 결합은 만들지 않는다.
- 결정 6은 처음에 프리셋 연동을 v1 범위 밖으로 뒀고, 이후 ADR-0006에서 `position`을 두 프리셋에 연동하기로 해 현재 내용으로 바꿨다.

## 영향

- ADR-0002(transform)와는 좌표계 논의에서 서로 참조된다. ADR-0003(box)과는 직교한다 — box는 resize 결과 바깥에만 적용된다.
- 이 결정이 건드리는 범위: 공개 타입·호출 시점 검증, 배치 계산(gravity 정렬 테이블, focal-point clamp 수식). 제거된 죽은 타입 `ResizePosition`의 재노출 금지도 계약 테스트가 감시한다.
