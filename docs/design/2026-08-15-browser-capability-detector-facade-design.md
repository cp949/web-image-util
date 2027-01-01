# BrowserCapabilityDetector 위임 파사드 제거 설계

## 배경

브라우저 기능 감지는 `src/utils/browser-capabilities/detector.internal.ts`의 모듈 함수가 구현한다.

- `detectBrowserCapabilities`
- `detectSyncCapabilities`
- `analyzePerformanceFeatures`
- `getCachedBrowserCapabilities`
- `getOptimalProcessingMode`

과거에는 같은 파일의 `BrowserCapabilityDetector` 클래스가 이 함수들에 한 줄씩 위임했고 루트에서 export됐다. 저장소 안의 소비자는 자기 테스트뿐이었다.

## 결정

클래스를 삭제하고 모듈 함수만 남긴다.

- `src/filters/plugin-system.ts`는 같은 기능을 매니저 객체와 모듈 함수로 이중 노출하지 않는다. `filterManager` export 제거와 같은 판단이다.
- 기각한 대안: 클래스를 유지하고 테스트를 스모크 수준으로 줄인다. 공개 export라는 이유로 남기면 위 원칙과 충돌한다.

### 테스트 전용 캐시 초기화

- `clearCapabilityCacheForTesting()`은 `cache.internal.ts`에 둔다. `capabilityCache`를 정의하는 파일이다. 어떤 배럴에도 export하지 않는다.
- `capabilityCache`는 `detector.internal.ts`(키 `browser-capabilities`)와 `format-detection.internal.ts`(`webp`, `avif`, canvas 포맷 키)가 함께 쓴다.
- 클래스의 `isServerSide` 게터는 대체 없이 제거했다. SSR 판정은 캐시 내부의 `isServerSide`가 호출마다 평가하며, SSR에서는 저장과 조회를 건너뛴다.

## 공개 API 영향

- `BrowserCapabilityDetector`는 루트 export에서 제거됐다(Breaking). 메서드 호출은 대응하는 모듈 함수 호출로 바꾼다.
- `clearCache()`에 대응하는 공개 API는 없다. `useCache: false`는 종합 감지 캐시만 우회한다. `webp`·`avif` 캐시는 우회하지 않고, 비우는 공개 수단도 없다.

## 테스트

`tests/unit/utils/browser-capabilities/`의 `detector.test.ts`, `features-facade.test.ts`, `cache-facade.test.ts`, `ssr-safety.test.ts`가 모듈 함수를 검증한다. `ssr-safety.test.ts`는 SSR 중 캐시 저장을 건너뛰고 환경 복원 후 다시 저장하는지 한 테스트 안에서 확인한다.

## 비범위

- 감지 함수의 동작 변경.

## 재검토 조건

런타임에 캐시를 강제로 비워야 하는 소비자 시나리오(세션 도중 브라우저 기능이 바뀌는 임베디드 환경 등)가 보고되면, 테스트 전용 함수와 별개로 공개 API를 설계한다.
