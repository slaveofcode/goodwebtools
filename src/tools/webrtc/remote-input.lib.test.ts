import { describe, it, expect } from 'vitest';
import { encodeInput, decodeInput, pointFromEvent, MAX_TEXT } from './remote-input.lib';

describe('remote input messages', () => {
  it('round-trips pointer, wheel and key input', () => {
    const inputs = [
      { t: 'down', x: 0.25, y: 0.5, b: 0 },
      { t: 'up', x: 0.25, y: 0.5, b: 0 },
      { t: 'move', x: 1, y: 0 },
      { t: 'wheel', x: 0.5, y: 0.5, dx: 0, dy: 120 },
      { t: 'key', key: 'a', code: 'KeyA', shift: false, ctrl: false, alt: false, meta: false },
      { t: 'text', text: 'hello' },
    ] as const;
    for (const i of inputs) expect(decodeInput(encodeInput(i))).toEqual(i);
  });

  it('rejects points outside the shared tab', () => {
    expect(decodeInput(JSON.stringify({ kind: 'input', input: { t: 'down', x: 1.2, y: 0.5, b: 0 } }))).toBeNull();
    expect(decodeInput(JSON.stringify({ kind: 'input', input: { t: 'move', x: -0.1, y: 0.5 } }))).toBeNull();
    expect(decodeInput(JSON.stringify({ kind: 'input', input: { t: 'down', x: 'a', y: 0.5, b: 0 } }))).toBeNull();
  });

  it('rejects unknown kinds, buttons and oversized text', () => {
    expect(decodeInput(JSON.stringify({ kind: 'input', input: { t: 'eval', code: 'x' } }))).toBeNull();
    expect(decodeInput(JSON.stringify({ kind: 'input', input: { t: 'down', x: 0, y: 0, b: 7 } }))).toBeNull();
    expect(decodeInput(JSON.stringify({ kind: 'input', input: { t: 'text', text: 'x'.repeat(MAX_TEXT + 1) } }))).toBeNull();
    expect(decodeInput(JSON.stringify({ kind: 'input', input: { t: 'key', key: 'x'.repeat(40), code: 'KeyA' } }))).toBeNull();
    expect(decodeInput(JSON.stringify({ kind: 'chat', text: 'hi' }))).toBeNull();
    expect(decodeInput('nope')).toBeNull();
  });

  it('clamps wheel deltas', () => {
    expect(decodeInput(JSON.stringify({ kind: 'input', input: { t: 'wheel', x: 0.5, y: 0.5, dx: 0, dy: 99999 } })))
      .toEqual({ t: 'wheel', x: 0.5, y: 0.5, dx: 0, dy: 2000 });
  });
});

describe('pointFromEvent', () => {
  // A 1000×500 video box showing a 1600×900 frame: bars of ~56 px left and right.
  const box = { left: 0, top: 0, width: 1000, height: 500 };
  it('maps a click on the picture to the shared tab', () => {
    expect(pointFromEvent(500, 250, box, 1600, 900)).toEqual({ x: 0.5, y: 0.5 });
  });
  it('ignores clicks on the black bars', () => {
    expect(pointFromEvent(20, 250, box, 1600, 900)).toBeNull();
  });
  it('is null before the video has a size', () => {
    expect(pointFromEvent(500, 250, box, 0, 0)).toBeNull();
  });
});
