# browser smoke release gate 설계

## 배경

`test:browser`는 실제 Chromium에서 Canvas, Image, Blob, SVG 렌더링 경로를 확인한다. jsdom 단위 테스트가 보장하지 못하는 브라우저 동작을 다루므로 릴리스 전 신뢰도에 중요하다.

다만 Playwright Chromium 설치, 캐시 상태, 실행 환경의 영향을 받는다. 빠른 기본 gate인 `verify:ci`에 넣으면 코드 변경과 무관한 실패가 섞인다.

## 결정

루트 `verify:ci`는 브라우저 없이 도는 기본 gate로 두고, 릴리스 전 필수 검증은 `verify:release` 한 명령으로 묶는다. 루트 운영 스크립트 계약을 기본 gate에서 놓치지 않도록 `test:scripts`를 `verify:ci`의 첫 단계로 둔다.

## 스크립트 계약

`pnpm verify:ci`는 아래 순서로 실행한다.

- `pnpm test:scripts`
- `turbo run typecheck lint format:check test:node test:contract check:browser-target check:browser-compat`
- `pnpm build:demo`

`pnpm verify:release`는 `scripts/verify-release.mjs`가 아래 순서로 실행한다. 각 단계는 시작 로그를 출력하고, 실패하면 해당 명령의 exit code로 종료한다.

- `pnpm verify:ci`
- `pnpm --filter @cp949/web-image-util build`
- `pnpm --filter @cp949/web-image-util test:browser`
- `npm pack --dry-run` (`sub/web-image-util`에서 실행)

`npm pack` 단계에는 pnpm 전용 `npm_config_*` 환경 변수를 제거한 환경을 전달한다. npm이 알 수 없는 config 경고를 내지 않게 하기 위해서다.

## CI와 배포에서의 실행

| 실행 위치 | smoke test 실행 방식 |
| --- | --- |
| 로컬 `pnpm publish:npm` | 실제 릴리스와 dry-run 전에 `verify:release` 실행 |
| 기본 CI (`.github/workflows/node.js.yml`) | `verify:ci`와 별도 단계로 Chromium 설치 후 `pnpm test:browser` |
| 릴리스 (`.github/workflows/release.yml`) | Chromium 설치 후 `pnpm verify:release` |

gate를 처음 둘 때는 외부 CI 설정을 추가하지 않았다. 이후 위 두 workflow가 smoke test를 실행하게 바뀌었다(`docs/decisions/ADR-0010-npm-trusted-publishing.md`). 브라우저 테스트 서버를 `127.0.0.1`에 고정한 이유도 그 ADR에 있다.

## 문서와 테스트 위치

- README는 `verify:ci`와 `verify:release`의 역할을 구분한다.
- 루트 `scripts/**` 테스트는 `tests/unit/scripts/**`에 두고 패키지 테스트와 분리한다. 단계 구성은 `tests/unit/scripts/verify-release.test.ts`가 확인한다.
- 배포 전 최소 검증 절차는 `docs/release-checklist.md`가 `pnpm verify:release` 중심으로 기술한다.

## 비범위

- `test:browser`를 `verify:ci` 스크립트에 포함하지 않는다.
- coverage gate 정책은 다루지 않는다.

## 재검토 조건

로컬 환경에서도 Playwright Chromium 설치와 실행 시간이 충분히 예측 가능해지면 `test:browser`를 `verify:ci`에 포함할지 다시 검토한다. 기본 CI는 이미 두 명령을 모두 실행하므로 차이는 로컬 `verify:ci`에 한정된다.
