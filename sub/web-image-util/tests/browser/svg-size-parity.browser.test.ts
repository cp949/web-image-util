/**
 * viewBox 없는 SVG의 크기 조회가 실제 Chromium의 출력 크기와 같은지 확인한다.
 *
 * jsdom은 `<img>`의 intrinsic 크기를 계산하지 않으므로 브라우저에서만 검증할 수 있다.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { getImageDimensions, processImage } from '../../src';
import { CanvasPool } from '../../src/base/canvas-pool.internal';

/** 50×50 사각형만 담은 viewBox 없는 SVG를 만든다. */
function svg(sizeAttributes: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" ${sizeAttributes}><rect width="50" height="50" fill="#00ff00"/></svg>`;
}

describe('SVG 크기 조회 parity 브라우저 스모크', () => {
  afterEach(() => {
    CanvasPool.getInstance().clear();
  });

  it.each([
    ['width/height 모두 지정', 'width="100" height="200"'],
    ['px 단위 지정', 'width="100px" height="200px"'],
    ['width만 지정', 'width="100"'],
    ['height만 지정', 'height="200"'],
    ['크기 지정 없음', ''],
    ['cm 단위', 'width="10cm" height="5cm"'],
    ['mm·in 단위', 'width="10mm" height="1in"'],
    ['pt 단위', 'width="100pt" height="50pt"'],
    ['pc·Q 단위', 'width="10pc" height="100Q"'],
    ['viewBox와 두 축', 'width="10cm" height="5cm" viewBox="0 0 100 50"'],
    ['viewBox와 width만', 'width="200" viewBox="0 0 100 50"'],
    ['viewBox와 height만', 'height="200" viewBox="0 0 100 50"'],
    ['viewBox와 cm width만', 'width="10cm" viewBox="0 0 100 50"'],
  ])('%s: getImageDimensions()가 출력 canvas 크기와 같다', async (_name, attributes) => {
    const source = svg(attributes);

    const { width, height } = await processImage(source).toCanvas();
    const queried = await getImageDimensions(source);

    expect([queried.width, queried.height]).toEqual([width, height]);
  });
});
