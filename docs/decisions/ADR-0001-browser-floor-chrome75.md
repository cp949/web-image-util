# ADR-0001: Chrome 75 브라우저 하한선 정책

## 상태

Accepted

## 배경

- 빌드 설정이 빌드 타깃을 `chrome75`로 고정한다 — Chrome 75 이상에서 문법적으로 동작하는 산출물을 만드는 것이 목표다.
- Playwright/CDP는 Chrome 82 미만을 구조적으로 자동화할 수 없다(`Browser.setDownloadBehavior`가 Chrome 82부터 존재).
- Debian snapshot 아카이브에는 82.x 빌드가 없어 83.x가 실제 자동 검증이 가능한 최소 버전이다.
- 참고 구현: `@cp949/inspecta-react`가 동일한 문제를 먼저 겪고 같은 결론(Chrome75 빌드 타깃 + Chrome83 Podman 대체 검증)에 도달했다.

## 결정

1. 빌드 타깃(`chrome75`)을 유지한다. 런타임 API 정적 감사와 dist 문법(ES 버전) 감사가 매 CI에서 회귀를 감시한다.
2. Chrome 75 자동 실행 검증 공백은 고정된 Chrome 83 컨테이너(Podman, Debian buster-slim, `snapshot.debian.org` 스냅샷으로 Chromium 83.0.4103.116-3 고정)로 대신한다. 결과는 "Chrome 83 자동 검증 통과"로만 기록하고 "Chrome 75 실행"으로 표기하지 않는다.
3. Chrome 83(Podman) floor validation은 기본 CI 파이프라인(빌드 검증·브라우저 테스트·GitHub Actions) 어디에도 연결하지 않는다. opt-in — 필요할 때만 로컬에서 수동 실행한다.
4. Chrome 75~82 구간은 자동 실행 검증 수단이 없다는 사실을 사용자 문서에 명시한다. 정적 검사(문법·API)만 이 구간을 부분적으로 커버한다.

## 근거

- Playwright/CDP 자동화 한계는 기술적 사실이며 하한선 완화가 아니다.
- Chrome 83 컨테이너를 상시 CI에 연결하면 모든 기여자의 빌드가 느려지고 Podman 미설치 환경에서 실패한다 — 실익보다 비용이 크다.
- `AbortSignal.any`는 `typeof` 가드 폴백을 두고 allowlist에 등록해 사용한다. `AbortSignal.timeout`은 사용하지 않는다.

## 영향

- browser floor validation 완료조건은 "Chrome 83(Podman) 자동 검증 통과, opt-in"만 요구한다.
- 런타임 API 정적 감사는 패키지 소스를 줄 단위 패턴으로 검색한다. 감사 목록에 있는 API를 allowlist 등록 없이 쓰면 CI에서 실패한다. `typeof` 가드가 있어도 등록해야 한다. 목록에 없는 API와 의존성 코드는 잡지 못한다.
- dist 문법 감사는 ES2020 수준을 검사한다. ES2020 문법 일부(optional chaining, nullish coalescing)는 Chrome 80부터 지원되므로 이 감사만으로는 Chrome 75 문법 하한을 보장하지 않는다. 하한 문법으로의 변환은 빌드 타깃이 담당한다.
- 이 결정은 배포 대상 패키지에 한정된다. 데모 앱은 대상이 아니다.
