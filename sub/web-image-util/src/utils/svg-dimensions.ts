/**
 * SVG size information extraction and setting utilities
 * Size information processing for improved SVG rendering quality
 */

import { SVG_RENDERING_OPTIONS } from './svg-compatibility/options';
import { readDeclaredPxLength, resolveEffectiveViewBox } from './svg-compatibility/viewbox-policy.internal';
import { parseAndClassifySvg } from './svg-document.internal';
import { parseAbsoluteSvgLength, parseSvgLength, parseViewBoxValues } from './svg-length.internal';

// 렌더 경로(enhanceSvgForBrowser)가 실제로 쓰는 fit-content 정책과 동일하게 맞춘다.
// viewBox가 없는 SVG는 이 옵션으로 유효 크기를 계산해야 렌더 결과와 divergence가 없다.
const EFFECTIVE_SIZE_OPTS = SVG_RENDERING_OPTIONS;

// Interface for holding SVG size information
export interface SvgDimensions {
  width: number;
  height: number;
  viewBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  hasExplicitSize: boolean; // whether both width and height provide positive parsed values
}

/**
 * Function to extract size information from SVG string
 * @param svgString - SVG string to analyze
 * @returns SVG size information
 * @throws Error - when SVG is invalid
 */
export function extractSvgDimensions(svgString: string): SvgDimensions {
  // 파싱과 parsererror 감지는 svg-document leaf가 담당한다.
  // 루트가 svg가 아니어도 문서 안의 첫 <svg> 요소에서 치수를 읽는 기존 동작을 유지한다.
  const parsed = parseAndClassifySvg(svgString);
  const svgElement = parsed.ok ? parsed.doc.querySelector('svg') : null;

  if (!svgElement) {
    throw new Error('Invalid SVG: No <svg> element found');
  }

  // Extract width, height attributes
  const width = readPositiveLength(svgElement.getAttribute('width'));
  const height = readPositiveLength(svgElement.getAttribute('height'));

  // Parse viewBox
  const viewBox = parseViewBoxValues(svgElement.getAttribute('viewBox')) ?? undefined;

  if (viewBox) {
    return {
      ...resolveViewBoxedSize(svgElement.getAttribute('width'), svgElement.getAttribute('height'), viewBox),
      viewBox,
      hasExplicitSize: Boolean(width && height),
    };
  }

  // viewBox가 없으면 렌더 경로(enhanceSvgForBrowser → applyViewBoxPolicy)가 만드는 출력 크기를 산출한다.
  // 렌더 경로는 선언된 width/height를 그대로 두고 viewBox만 fit-content로 추가하므로,
  // 선언값이 있는 축은 선언값이, 없는 축은 viewBox 크기가 출력 크기다.
  const effective = resolveEffectiveViewBox(svgElement, EFFECTIVE_SIZE_OPTS, undefined, svgString);
  const declaredWidth = readDeclaredPxLength(svgElement.getAttribute('width'));
  const declaredHeight = readDeclaredPxLength(svgElement.getAttribute('height'));

  return {
    // applyViewBoxPolicy()도 0/음수 축을 같은 defaultSize로 보정한다.
    width: declaredWidth ?? (effective.width > 0 ? effective.width : EFFECTIVE_SIZE_OPTS.defaultSize.width),
    height: declaredHeight ?? (effective.height > 0 ? effective.height : EFFECTIVE_SIZE_OPTS.defaultSize.height),
    hasExplicitSize: Boolean(width && height),
  };
}

/**
 * `viewBox`가 있는 SVG의 출력 크기를 구한다.
 *
 * @description 절대 단위는 px로 환산한다. 한 축만 선언하면 브라우저는 viewBox 비율로 다른 축을 정한다.
 * `%`, `em` 같은 단위는 숫자만 읽는 기존 동작을 유지한다.
 *
 * @param widthAttr 원본 width 속성
 * @param heightAttr 원본 height 속성
 * @param viewBox 파싱된 viewBox의 크기
 * @returns 출력 크기
 */
export function resolveViewBoxedSize(
  widthAttr: string | null,
  heightAttr: string | null,
  viewBox: { width: number; height: number }
): { width: number; height: number } {
  const width = readSizeCue(widthAttr);
  const height = readSizeCue(heightAttr);
  const hasRatio = viewBox.width > 0 && viewBox.height > 0;

  if (hasRatio && width && heightAttr === null) {
    return { width: width.output, height: Math.round((width.px * viewBox.height) / viewBox.width) };
  }
  if (hasRatio && height && widthAttr === null) {
    return { width: Math.round((height.px * viewBox.width) / viewBox.height), height: height.output };
  }
  return { width: width?.output ?? viewBox.width, height: height?.output ?? viewBox.height };
}

/** 양수 크기 단서를 비율 계산용 px 값과 출력값으로 읽는다. */
function readSizeCue(attr: string | null): { px: number; output: number } | undefined {
  const length = parseAbsoluteSvgLength(attr);
  if (length && length.px > 0) {
    return { px: length.px, output: length.converted ? Math.round(length.px) : length.px };
  }
  const fallback = readPositiveLength(attr);
  return fallback === undefined ? undefined : { px: fallback, output: fallback };
}

/**
 * width/height 속성에서 양수 크기 단서만 읽는다.
 *
 * @description 파싱은 svg-length leaf가 담당하고, 여기서는 이 함수의 정책만 적용한다.
 * 단위(px, %, em 등)는 무시하고 숫자만 크기로 쓴다. 0 이하는 크기 단서로 보지 않고
 * undefined를 돌려 viewBox 또는 기본값 폴백에 맡긴다.
 *
 * @param value 파싱할 속성 문자열
 * @returns 양수 크기 값, 없으면 undefined
 */
export function readPositiveLength(value: string | null): number | undefined {
  const { value: parsed } = parseSvgLength(value);
  return parsed !== null && parsed > 0 ? parsed : undefined;
}
