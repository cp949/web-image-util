# 설계 결정 기록

이 폴더는 현재 운영 절차가 아니라, 특정 기능이나 정책을 왜 그렇게 설계했는지 남기는 결정 기록을 보관한다.

반복해서 실행해야 하는 운영 절차는 `docs/` 루트의 주제별 문서에 둔다. 예를 들어 배포 절차는 `docs/release-checklist.md`, `llm.txt` 생성과 검증 기준은 `docs/llm-txt.md`를 기준으로 한다.

각 기록은 현재 코드 기준으로 유지한다. 설계가 바뀌면 같은 변경에서 본문을 고친다. 이전 본문은 git 이력에서 본다.

## 현재 기록

- `2026-05-03-browser-smoke-release-gate-design.md`: browser smoke test를 `verify:release` gate로 둔 결정 근거
- `2026-08-13-image-decode-seam-design.md`: 이미지 디코드를 단일 소유 모듈로 모으고 구동 방식만 adapter로 가른 결정 근거
- `2026-08-13-svg-uri-ref-verdict-design.md`: SVG 참조 판정을 이유 코드 하나로 모으고 제거·거부·집계를 소비자 동작으로 남긴 결정 근거
- `2026-08-14-high-res-entry-gate-design.md`: 고해상도 처리 진입 판정을 단일 함수로 모은 결정 근거
- `2026-08-14-high-res-wrapper-consolidation-design.md`: 구조가 같은 고해상도 래퍼를 합치고 `forceStrategy`를 호출자가 지정할 때만 채우게 한 결정 근거(현재 `HighResolutionProcessor`)
- `2026-08-14-memory-budget-module-design.md`: performance.memory 읽기와 fallback을 메모리 예산 모듈 하나로 모은 결정 근거
- `2026-08-14-resize-strategy-seam-design.md`: 고해상도 전략에서 chunked를 없애고 tiled의 preset으로 흡수한 결정 근거
- `2026-08-14-svg-warning-reference-axis-design.md`: strict 입력 경고를 참조 판정의 reason 집합으로 정하게 한 결정 근거
- `2026-08-14-byte-signature-facts-design.md`: 매직바이트 이미지 포맷 판정을 detectFormatFromBytes 하나로 모으고 소비자별 폴백을 투영으로 남긴 결정 근거
- `2026-08-14-processor-interface-parity-design.md`: `IImageProcessor`의 출력 메서드 표면을 구현과 맞추고 resize 1회 제약을 런타임 가드에 둔 결정 근거
- `2026-08-14-composition-placement-design.md`: 워터마크 단일·반복 배치를 내부 모듈로 모으고 frame/per-tile 회전 표현을 보존한 결정 근거
- `2026-08-15-advanced-strategy-smoke-design.md`: advanced 공개 API의 고해상도 전략 경로를 모킹 없이 관통하는 스모크 테스트를 둔 결정 근거
- `2026-08-15-blend-mode-contract-alignment-design.md`: BlendMode enum이 약속한 모드를 전부 구현하고 exhaustive guard를 둔 결정 근거
- `2026-08-15-filter-plugin-validation-dedup-design.md`: 필터 플러그인 validate()의 숫자 범위 검증을 공유 모듈로 모은 결정 근거
- `2026-08-15-svg-id-reference-integrity-design.md`: SVG id 참조 판정을 단일 모듈로 모으고 제거·병합 단계가 참조 무결성을 보존하게 한 결정 근거
- `2026-08-15-browser-capability-detector-facade-design.md`: BrowserCapabilityDetector 위임 파사드를 제거하고 테스트 전용 clearCache를 배럴 밖 모듈 함수로 옮긴 결정 근거
- `2026-08-15-get-image-dimensions-shadow-removal-design.md`: getImageDimensions 구현을 image-info 한 곳에만 두는 결정 근거
- `2026-08-15-resize-performance-options-ghost-fields-design.md`: ResizePerformanceOptions의 구현이 읽지 않는 유령 필드(useCanvasPool/memoryLimitMB)를 제거한 결정 근거
- `2026-08-15-blur-naming-disambiguation-design.md`: blur() 체이닝 API와 BlurFilterPlugin이 이름만 같고 무관하다는 사실을 문서로 드러낸 결정 근거
- `2026-08-15-high-res-threshold-dedup-design.md`: 고해상도 전략 선택 경계값을 strategy-policy의 명명된 상수로 단일 소유하게 한 결정 근거
- `2026-08-16-high-res-strategy-policy-consolidation-design.md`: 고해상도 전략 선택 티어 4개를 strategy-policy leaf로 모으고 canvas 크기 가드를 공통화한 결정 근거
- `2026-08-16-svg-reference-attribute-consolidation-design.md`: SVG 참조 속성 판정(href/xlink:href/src)을 단일 leaf로 모으고 prefix-svg-ids/svg-optimizer의 비표준 prefix xlink 인식 결함을 해소한 결정 근거
- `2026-08-16-svg-effective-size-parity-design.md`: viewBox 없는 SVG의 크기 조회와 렌더 경로가 fit-content 계산을 공유하게 한 결정 근거와 남은 제한
- `2026-08-17-canvas-limit-single-source-design.md`: Canvas 크기 상한 값은 canvas-limits, 거부·경고 검사는 size-budget이 소유하게 한 결정 근거
