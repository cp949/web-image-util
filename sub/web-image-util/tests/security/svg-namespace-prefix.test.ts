/**
 * namespace prefix를 붙인 요소·XLink 참조가 lightweight 정제와 intake guard를
 * 우회하지 못하는지 검증한다.
 */

import { describe, expect, it } from 'vitest';
import { assertSafeSvgContent } from '../../src/core/source-converter/svg/intake-guard.internal';
import { sanitizeSvgStrict } from '../../src/svg-sanitizer';
import { inspectSvg } from '../../src/utils/inspect-svg';
import { sanitizeSvgForRendering } from '../../src/utils/svg-sanitizer';

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/** 본문을 prefix `s`(SVG)·`x`(XLink)가 선언된 SVG 루트로 감싼다. */
function wrap(body: string): string {
  return `<svg xmlns="${SVG_NS}" xmlns:s="${SVG_NS}" xmlns:s_a.b="${SVG_NS}" xmlns:x="${XLINK_NS}">${body}</svg>`;
}

/** [이름, 입력 본문, 정제 후 남으면 안 되는 문자열] */
const THREATS: Array<[string, string, string]> = [
  ['prefix script', '<s:script>alert(1)</s:script>', 'alert(1)'],
  ['prefix 자가 닫힘 script', '<s:script href="#a"/>', 's:script'],
  ['_와 .이 든 prefix script', '<s_a.b:script>alert(1)</s_a.b:script>', 'alert(1)'],
  ['prefix foreignObject', '<s:foreignObject><body>x</body></s:foreignObject>', 'foreignObject'],
  ['prefix 자가 닫힘 foreignObject', '<s:foreignObject/>', 'foreignObject'],
  ['prefix style 본문 url()', '<s:style>rect{fill:url(https://evil.test/a)}</s:style>', 'evil.test'],
  ['xlink가 아닌 prefix의 href', '<image x:href="https://evil.test/a.png"/>', 'evil.test'],
  ['_와 .이 든 prefix 태그의 href', '<s_a.b:image href="https://evil.test/a.png"/>', 'evil.test'],
  ['prefix 태그의 on* 핸들러', '<s_a.b:rect onload="alert(1)"/>', 'alert(1)'],
  [
    'href를 겨냥한 prefix animate',
    '<a href="#a"><s:animate attributeName="href" values="https://evil.test/"/></a>',
    'evil.test',
  ],
];

describe('보안: namespace prefix 우회', () => {
  describe('lightweight 정제', () => {
    it.each(THREATS)('%s를 제거한다', (_name, body, forbidden) => {
      expect(sanitizeSvgForRendering(wrap(body))).not.toContain(forbidden);
    });

    it('prefix XLink의 내부 프래그먼트 참조는 보존한다', () => {
      expect(sanitizeSvgForRendering(wrap('<use x:href="#icon"/>'))).toContain('x:href="#icon"');
    });

    it('이름이 href로 끝나기만 하는 속성은 건드리지 않는다', () => {
      expect(sanitizeSvgForRendering(wrap('<rect data-href="https://example.com/"/>'))).toContain(
        'data-href="https://example.com/"'
      );
    });
  });

  describe('intake guard', () => {
    // guard가 prefix 없는 형태에서 검사하는 범위(script, 외부 href, style url(), on*)만 대상이다.
    // foreignObject와 animate는 정제 단계가 담당한다.
    it.each(THREATS.filter(([name]) => !/foreignObject|animate/.test(name)))(
      '정제하지 않은 %s를 거부한다',
      (_name, body) => {
        expect(() => assertSafeSvgContent(wrap(body))).toThrow('forbidden construct');
      }
    );
  });

  it('inspectSvg()는 prefix script·foreignObject를 finding으로 보고한다', () => {
    const report = inspectSvg(wrap('<s:script>alert(1)</s:script><s:foreignObject/>'));

    expect(report.findings.map((finding) => finding.code)).toEqual(
      expect.arrayContaining(['has-script-element', 'has-foreign-object'])
    );
  });

  it('닫히지 않은 긴 태그 이름을 선형 시간에 처리한다', () => {
    const startedAt = performance.now();
    sanitizeSvgForRendering(`<${'a'.repeat(200_000)}`);
    expect(performance.now() - startedAt).toBeLessThan(2000);
  });

  describe('strict 정제', () => {
    it.each(THREATS)('%s를 제거한다', (_name, body, forbidden) => {
      expect(sanitizeSvgStrict(wrap(body))).not.toContain(forbidden);
    });
  });
});
