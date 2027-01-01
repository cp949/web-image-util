/**
 * 확장자가 `.svg`가 아닌 스킴 없는 경로의 SVG 응답도 sanitizer를 거치는지 검증한다.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureImageElement } from '../../../src/utils/converters';
import { resetImageDecodeAdapter, setImageDecodeAdapter } from '../../../src/utils/image-decode.internal';
import { withFetchMock } from '../../utils';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>';

let decodedSources: string[] = [];

beforeEach(() => {
  decodedSources = [];
  setImageDecodeAdapter({
    decode: (_img, src) => {
      decodedSources.push(src ?? '');
      return Promise.resolve();
    },
  });
});

afterEach(() => {
  resetImageDecodeAdapter();
  vi.restoreAllMocks();
});

describe('보안: 확장자 없는 경로의 SVG', () => {
  it.each(['/api/icon', './icons/logo', 'assets/avatar?id=1'])('%s 응답이 SVG면 정제한 뒤 디코드한다', async (path) => {
    const fetchMock = vi.fn(
      async () => new Response(SVG, { status: 200, headers: { 'content-type': 'image/svg+xml' } })
    );

    await withFetchMock(fetchMock, async () => {
      await ensureImageElement(path);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    // 작은 SVG는 Base64 data URL로 디코드된다.
    expect(decodedSources).toHaveLength(1);
    const decoded = atob(decodedSources[0]!.split(',')[1]!);
    expect(decoded).toContain('<rect');
    expect(decoded).not.toContain('<script');
  });
});
