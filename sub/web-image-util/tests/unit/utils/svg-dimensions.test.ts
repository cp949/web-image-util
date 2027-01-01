/**
 * extractSvgDimensions()의 속성, viewBox, 콘텐츠 BBox 우선순위와 폴백을 검증한다.
 * 렌더 경로의 fit-content 정책과 반환 치수가 같은지도 경계값으로 고정한다.
 */

import { describe, expect, it } from 'vitest';

import { extractSvgDimensions } from '../../../src/utils/svg-dimensions';

// 테스트 픽스처
const SVG_WITH_SIZE = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="200"></svg>';
const SVG_WITH_VIEWBOX = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 150"></svg>';
const SVG_WITH_BOTH = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="200" viewBox="0 0 300 150"></svg>';
const SVG_NO_SIZE = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
const SVG_PX_UNIT = '<svg xmlns="http://www.w3.org/2000/svg" width="100px" height="200px"></svg>';
const NOT_SVG = '<html><body></body></html>';

describe('extractSvgDimensions()', () => {
  describe('width, height 명시', () => {
    it('width와 height 속성에서 크기를 추출한다', () => {
      const result = extractSvgDimensions(SVG_WITH_SIZE);
      expect(result.width).toBe(100);
      expect(result.height).toBe(200);
    });

    it('hasExplicitSize가 true이다', () => {
      const result = extractSvgDimensions(SVG_WITH_SIZE);
      expect(result.hasExplicitSize).toBe(true);
    });
  });

  describe('viewBox만 있는 경우', () => {
    it('viewBox의 width, height를 크기로 사용한다', () => {
      const result = extractSvgDimensions(SVG_WITH_VIEWBOX);
      expect(result.width).toBe(300);
      expect(result.height).toBe(150);
    });

    it('hasExplicitSize가 false이다', () => {
      const result = extractSvgDimensions(SVG_WITH_VIEWBOX);
      expect(result.hasExplicitSize).toBe(false);
    });

    it('viewBox 객체가 올바르게 파싱된다', () => {
      const result = extractSvgDimensions(SVG_WITH_VIEWBOX);
      expect(result.viewBox).toEqual({ x: 0, y: 0, width: 300, height: 150 });
    });
  });

  describe('width, height, viewBox 모두 있는 경우', () => {
    it('명시적 width, height를 우선한다', () => {
      const result = extractSvgDimensions(SVG_WITH_BOTH);
      expect(result.width).toBe(100);
      expect(result.height).toBe(200);
    });

    it('viewBox도 함께 반환한다', () => {
      const result = extractSvgDimensions(SVG_WITH_BOTH);
      expect(result.viewBox).toEqual({ x: 0, y: 0, width: 300, height: 150 });
    });

    it('hasExplicitSize가 true이다', () => {
      const result = extractSvgDimensions(SVG_WITH_BOTH);
      expect(result.hasExplicitSize).toBe(true);
    });
  });

  describe('단위가 포함된 값', () => {
    it('px 단위를 제거하고 숫자만 추출한다', () => {
      const result = extractSvgDimensions(SVG_PX_UNIT);
      expect(result.width).toBe(100);
      expect(result.height).toBe(200);
      expect(result.hasExplicitSize).toBe(true);
    });
  });

  describe('크기 정보가 없는 경우', () => {
    it('렌더 경로(enhanceSvgForBrowser)와 동일하게 defaultSize(512×512)로 폴백한다', () => {
      const result = extractSvgDimensions(SVG_NO_SIZE);
      expect(result.width).toBe(512);
      expect(result.height).toBe(512);
    });

    it('hasExplicitSize가 false이다', () => {
      const result = extractSvgDimensions(SVG_NO_SIZE);
      expect(result.hasExplicitSize).toBe(false);
    });
  });

  describe('width/height는 있지만 viewBox가 없고 콘텐츠 BBox가 다른 경우', () => {
    // 렌더 경로(enhanceSvgForBrowser)는 선언된 width/height를 덮어쓰지 않으므로
    // 크기 조회 결과도 콘텐츠 BBox가 아니라 선언값이어야 한다.
    const SVG_SIZE_MISMATCHES_CONTENT =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="200"><rect x="0" y="0" width="50" height="50" /></svg>';

    it('콘텐츠 BBox 대신 선언된 width/height를 유효 크기로 사용한다', () => {
      const result = extractSvgDimensions(SVG_SIZE_MISMATCHES_CONTENT);
      expect(result.width).toBe(100);
      expect(result.height).toBe(200);
    });

    it('hasExplicitSize는 양수 width/height 단서가 모두 있으므로 true다', () => {
      const result = extractSvgDimensions(SVG_SIZE_MISMATCHES_CONTENT);
      expect(result.hasExplicitSize).toBe(true);
    });

    it('선언값이 0인 축의 콘텐츠 BBox도 0이면 그 축을 defaultSize로 보정한다', () => {
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="200"><line x1="0" y1="0" x2="0" y2="50"/></svg>';

      expect(extractSvgDimensions(svg)).toMatchObject({ width: 512, height: 200 });
    });
  });

  describe('px가 아닌 선언 단위', () => {
    /** 크기 속성과 viewBox를 지정한 SVG의 조회 크기를 돌려준다. */
    const sizeOf = (attributes: string) => {
      const { width, height } = extractSvgDimensions(
        `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}><rect width="50" height="50"/></svg>`
      );
      return [width, height];
    };

    it.each([
      ['width="10cm" height="5cm"', [378, 189]],
      ['width="10mm" height="1in"', [38, 96]],
      ['width="100pt" height="10pc"', [133, 160]],
      ['width="100Q" height="10CM"', [94, 378]],
      ['width="10cm" height="5cm" viewBox="0 0 100 50"', [378, 189]],
    ])('%s은 px로 환산해 반올림한다', (attributes, expected) => {
      expect(sizeOf(attributes)).toEqual(expected);
    });

    it.each([
      ['width="200" viewBox="0 0 100 50"', [200, 100]],
      ['height="200" viewBox="0 0 100 50"', [400, 200]],
      ['width="10cm" viewBox="0 0 100 50"', [378, 189]],
    ])('%s은 빠진 축을 viewBox 비율로 정한다', (attributes, expected) => {
      expect(sizeOf(attributes)).toEqual(expected);
    });
  });

  describe('잘못된 입력', () => {
    it('svg 요소가 없는 XML에서 Error를 throw한다', () => {
      expect(() => extractSvgDimensions(NOT_SVG)).toThrow('Invalid SVG');
    });
  });

  describe('viewBox 파싱', () => {
    it('유효하지 않은 viewBox 문자열은 undefined를 반환한다', () => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="invalid"></svg>';
      const result = extractSvgDimensions(svg);
      expect(result.viewBox).toBeUndefined();
    });

    it('값이 정확히 4개가 아니면 undefined를 반환한다', () => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100"></svg>';
      const result = extractSvgDimensions(svg);
      expect(result.viewBox).toBeUndefined();
    });

    it('콤마로 구분된 viewBox를 파싱한다', () => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0,0,300,150"></svg>';
      const result = extractSvgDimensions(svg);
      expect(result.viewBox).toEqual({ x: 0, y: 0, width: 300, height: 150 });
      expect(result.width).toBe(300);
      expect(result.height).toBe(150);
    });

    it('앞뒤 공백이 있는 viewBox를 파싱한다', () => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox=" 0 0 300 150 "></svg>';
      const result = extractSvgDimensions(svg);
      expect(result.viewBox).toEqual({ x: 0, y: 0, width: 300, height: 150 });
    });
  });

  describe('음수 크기', () => {
    it('음수 width/height는 크기 단서로 쓰지 않고 viewBox로 폴백한다', () => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="-50" height="-50" viewBox="0 0 300 150"></svg>';
      const result = extractSvgDimensions(svg);
      expect(result.width).toBe(300);
      expect(result.height).toBe(150);
      expect(result.hasExplicitSize).toBe(false);
    });
  });
});
