// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { buildPptx, slideSize, type Slide } from './pptx-write.lib';
import { toBoxes } from '../pdf/pdf-slides.lib';

const box = (text: string, more = {}) => toBoxes([{ text, x: 50, y: 100, width: 80, size: 20, angle: 0, color: 'FF0000', alpha: 1, font: 'Arial', bold: true, italic: false, ...more }]);
const open = (slides: Slide[], width = 600, height = 400) => Object.fromEntries(Object.entries(unzipSync(buildPptx({ width, height, slides, title: 'A & B' }))).map(([k, v]) => [k, /\.(xml|rels)$/.test(k) ? strFromU8(v) : v]));

describe('buildPptx', () => {
  const files = open([{ width: 600, height: 400, boxes: box('Tom & <Jerry>'), color: 'FFFFFF' }, { width: 600, height: 400, boxes: [], picture: { bytes: new Uint8Array([1, 2]), type: 'png', behind: true } }]) as Record<string, string>;
  it('has every part that the other parts point to', () => {
    const types = files['[Content_Types].xml'];
    for (const p of Object.keys(files).filter(k => k.endsWith('.xml') && k !== '[Content_Types].xml')) expect(types, p).toContain(`PartName="/${p}"`);
    for (const [name, xml] of Object.entries(files).filter(([k]) => k.endsWith('.rels'))) {
      const dir = name.replace(/_rels\/[^/]+$/, '');
      for (const [, target] of xml.matchAll(/Target="([^"]+)"/g)) { const path = new URL(target, `file:///${dir}`).pathname.slice(1); expect(Object.keys(files), `${name} -> ${target}`).toContain(path); }
    }
    expect(files['ppt/presentation.xml']).toContain('<p:sldSz cx="7620000" cy="5080000"/>'); // 600 x 400 pt, 12700 each
    expect((files['ppt/presentation.xml'].match(/<p:sldId /g) ?? []).length).toBe(2);
  });
  it('writes text with its place, size, colour and escaped characters', () => {
    const s = files['ppt/slides/slide1.xml'];
    expect(s).toContain('<a:t>Tom &amp; &lt;Jerry&gt;</a:t>'); expect(s).toContain('sz="2000"'); expect(s).toContain('b="1"'); expect(s).toContain('<a:srgbClr val="FF0000"/>'); expect(s).toContain('typeface="Arial"');
    expect(s).toMatch(/<a:off x="635000" y="\d+"\/>/); // 50 pt
    expect(files['docProps/core.xml']).toContain('A &amp; B');
  });
  it('a picture behind the text is the slide background', () => {
    expect(files['ppt/slides/slide2.xml']).toContain('<p:bg>'); expect(files['ppt/slides/_rels/slide2.xml.rels']).toContain('../media/image2.png');
  });
  it('turned text gets a rotation and keeps its middle', () => {
    const s = open([{ width: 600, height: 400, boxes: box('up', { angle: -90 }) }])['ppt/slides/slide1.xml'] as string;
    expect(s).toContain('rot="16200000"');
    const [, x, y, w, h] = /rot="16200000"><a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(s)!.map(Number);
    // The text runs up from (50,100) to (50,20); its middle is a little left of the baseline.
    expect((y + h / 2) / 12700).toBeCloseTo(60, 0); expect((x + w / 2) / 12700).toBeGreaterThan(40); expect((x + w / 2) / 12700).toBeLessThan(50);
  });
});

describe('slideSize', () => {
  it('stays inside what PowerPoint allows (1 to 56 inch)', () => {
    expect(slideSize(600, 400)).toEqual({ width: 600, height: 400 }); expect(slideSize(8064, 100)).toEqual({ width: 4032, height: 72 }); expect(slideSize(36, 36)).toEqual({ width: 72, height: 72 });
  });
});
