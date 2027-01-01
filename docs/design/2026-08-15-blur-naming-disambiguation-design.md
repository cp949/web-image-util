# blur 이름 충돌 문서화 설계

## 배경

메인 체이닝 API의 `.blur()`와 `/advanced`·`/filters`의 `BlurFilterPlugin`은 이름만 같고 서로 무관한 구현이다.

| 항목 | `.blur(radius)` | `BlurFilterPlugin` |
| --- | --- | --- |
| 방식 | 네이티브 CSS Canvas filter(`ctx.filter`) | 수평·수직 2-pass Gaussian 컨볼루션(픽셀 순회) |
| 실행 시점 | 출력 시점의 단일 `drawImage()` | `applyFilter()` / `applyFilterChain()` 호출 시 `ImageData`에 적용 |
| 경로 | `ImageProcessor.blur` → `OutputPipeline.addBlur` → `LazyRenderPipeline.addBlur` → `single-renderer.internal.ts` | `plugin-system.ts` 레지스트리의 `'blur'` 키. `AdvancedImageProcessor`의 `options.filters`도 이 경로를 쓴다 |

두 구현은 같은 문자열 `blur`로 지정한다. `.blur(2)`와 `{ name: 'blur', params: { radius: 2 } }`는 이름만으로 구분되지 않는다.

## 결정

이름을 바꾸지 않고 문서로 구분한다.

- export 개명은 `/advanced`·`/filters` 소비자에게 breaking change다. 혼동이 실제 문제라는 근거가 약해 그 비용을 정당화하지 못한다.
- 두 구현은 존재 이유가 다르므로 병합하지 않는다.
- 새 문서 섹션을 만들지 않고 기존 서술 지점에 넣는다.

## 문서 반영 위치

- `docs/architecture.md` "아키텍처 불변조건": 두 구현이 무관하며 병합 대상이 아니라는 항목.
- `docs/architecture.md` "핵심 모듈" 표: `filters/plugin-system.ts`와 `filters/plugins/blur-plugins.ts` 행.
- `sub/web-image-util/README.md` 서브패스 표 아래: 두 구현의 차이와 "핵심 모듈" 절 링크.

## 비범위

- `BlurFilterPlugin`, `BlurFilterPlugins`, `name: 'blur'` 식별자 개명.
- `.blur()`와 `BlurFilterPlugin`의 동작·시그니처 변경.

## 재검토 조건

- 사용자 혼동 사례(이슈·질문)가 보고되면 export 개명(`PixelFilterPlugin` 등)을 별도 작업으로 다룬다. breaking change이므로 CHANGELOG Breaking 항목과 마이그레이션 안내가 필요하다.
- 필터 구성이 바뀌어 "핵심 모듈" 표의 두 행이 실제 파일과 어긋나면 갱신한다.
