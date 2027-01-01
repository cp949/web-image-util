/**
 * SVG size information extraction and setting utilities
 * Size information processing for improved SVG rendering quality
 */

import { SVG_RENDERING_OPTIONS } from './svg-compatibility/options';
import { readDeclaredPxLength, resolveEffectiveViewBox } from './svg-compatibility/viewbox-policy.internal';
import { parseAndClassifySvg } from './svg-document.internal';
import { parseSvgLength, parseViewBoxValues } from './svg-length.internal';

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
      width: width || viewBox.width,
      height: height || viewBox.height,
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
