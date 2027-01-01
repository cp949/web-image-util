# 필터 플러그인 validate() 공유 검증 모듈 설계

## 배경

내장 필터 플러그인의 `validate()`는 "숫자 타입 확인 → 범위 확인 → 경고 임계값 확인"을 반복한다. 이 3단계는 `src/filters/filter-param-validation.internal.ts`의 `validateNumberInRange(value, name, rule)`가 단일 소유한다.

## 적용 대상

파라미터가 있는 12개 플러그인이 대상이다. `GrayscaleFilterPlugin`/`InvertFilterPlugin`은 파라미터가 없어 항상 `{ valid: true }`를 돌려준다.

| 플러그인 | 필드 | 범위 | 경고 조건 |
| --- | --- | --- | --- |
| Blur | `radius` | 0~20 | `> 10` |
| Sharpen | `amount` | 0~100 | `> 80` |
| Emboss | `strength` | 0~3 | 없음 |
| EdgeDetection | `sensitivity` | 0~2 | 없음 |
| Brightness | `value` | -100~100 | `abs > 50` |
| Contrast | `value` | -100~100 | `abs > 50` |
| Saturation | `value` | -100~100 | `> 50`(편측) |
| Sepia | `intensity` | 0~100 | 없음 |
| Noise | `intensity` | 0~100 | `> 50` |
| Pixelate | `pixelSize` | 1 이상(상한 없음) | `> 50` |
| Posterize | `levels` | 2~256 | 없음 |
| Vignette | `intensity`, `size`, `blur` | 각 0~1 | 없음 |

## 규칙 표현

```ts
export interface NumberRangeRule {
  min: number;
  max?: number;          // 생략하면 상한을 검사하지 않는다
  warnAbove?: number;    // 편측 경고. warnAboveAbs와 동시에 쓰지 않는다
  warnAboveAbs?: number; // 절대값 경고
  warnMessage?: string;  // 경고 임계값을 쓰면 함께 지정한다
  combinedMessage?: boolean; // 타입 실패와 범위 실패를 한 메시지로 합친다
}
```

오류 메시지 형태:

- 기본: `{name} must be a number`, `{name} must be between {min} and {max}`
- 상한 없음: `{name} must be {min} or greater`
- `combinedMessage`: `{name} must be a number between {min} and {max}`

## 설계 이유

- 통합하면서 값, 트리거 조건, 메시지를 바꾸지 않는다. 그래서 두 메시지 형태와 편측·절대값 경고 구분을 규칙 필드로 보존한다.
- `VignetteFilterPlugin`은 필드 3개를 `combinedMessage: true`로 각각 검사하고 `errors`만 합친다.
- 헬퍼는 관계 연산자(`<`, `>`)만 쓴다. `NaN`은 모든 비교가 false라 `valid: true`가 된다. 통합 전 동작을 그대로 둔 것이며 테스트가 고정한다.

## 테스트

- `tests/unit/filters/filter-param-validation.test.ts`: 타입·범위·경고·상한 없음·`combinedMessage` 분기와 `NaN` 통과.
- `tests/unit/filters/filter-plugin-validation-pins.test.ts`: 12개 플러그인의 오류 메시지, 경고 임계값과 메시지.

## 비범위

- `createFilterPlugin()`(`src/advanced-index.ts`) 재구성. 입력 config를 그대로 복사해 돌려주는 factory다. 임의 `TParams`를 받으므로 검증할 필드를 알 수 없고, 삭제는 공개 API breaking change다.
- `NaN` 거부.
- 메시지 형태 통일.

## 재검토 조건

- `createFilterPlugin()` 사용자가 검증 지원을 요청하면 선언적 옵션(예: `numberRanges: Record<string, NumberRangeRule>`)을 별도 작업으로 검토한다.
- `NaN` 입력이 버그로 보고되면 12개 플러그인 전체에 `Number.isFinite` 가드를 추가한다.
