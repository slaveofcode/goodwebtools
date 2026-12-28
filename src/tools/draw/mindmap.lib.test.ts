import { describe, it, expect } from 'vitest';
import {
  addChild, addSibling, countNodes, find, fromJson, fromOutline, isInside, layout, mapSvg, moveTo, neighbour, node, parentOf, remove, setText, shift, toJson, toOutline, wrap, type MapNode,
} from './mindmap.lib';

const measure = (s: string, size: number) => s.length * size * 0.6;
const n = (id: string, ...children: MapNode[]): MapNode => ({ id, text: id, children });
const tree = () => n('root', { ...n('a', n('a1'), n('a2')), side: 'r' }, { ...n('b', n('b1')), side: 'l' });

describe('editing the tree', () => {
  it('adds, renames, removes without touching the old tree', () => {
    const t = tree(), t2 = addChild(t, 'a', node('new', 'x'));
    expect(find(t, 'x')).toBeNull();
    expect(find(t2, 'a')!.children.map(c => c.id)).toEqual(['a1', 'a2', 'x']);
    expect(addSibling(t, 'a1', node('s', 's')).children[0].children.map(c => c.id)).toEqual(['a1', 's', 'a2']);
    expect(addSibling(t, 'root', node('s', 's'))).toBe(t);
    expect(find(setText(t, 'b1', 'Hi'), 'b1')!.text).toBe('Hi');
    expect(countNodes(remove(t, 'a'))).toBe(3);
    expect(remove(t, 'root')).toBe(t);
    expect(parentOf(t, 'b1')!.id).toBe('b');
  });
  it('puts new main branches on the lighter side', () => {
    let t = n('root');
    for (const id of ['1', '2', '3', '4']) t = addChild(t, 'root', node(id, id));
    expect(t.children.map(c => c.side)).toEqual(['r', 'l', 'r', 'l']);
  });
  it('moves a branch, but never into itself', () => {
    const t = moveTo(tree(), 'a', 'b1');
    expect(find(t, 'b1')!.children[0].id).toBe('a');
    expect(countNodes(t)).toBe(6);
    const same = tree();
    expect(moveTo(same, 'a', 'a1')).toBe(same);
    expect(moveTo(same, 'root', 'a')).toBe(same);
    expect(isInside(same, 'a', 'a2')).toBe(true);
    expect(isInside(same, 'a', 'b')).toBe(false);
  });
  it('shifts within the parent, on the same side for main branches', () => {
    expect(shift(tree(), 'a2', -1).children[0].children.map(c => c.id)).toEqual(['a2', 'a1']);
    const t = tree();
    expect(shift(t, 'a', 1)).toBe(t); // the only one on its side
  });
});

describe('layout', () => {
  it('never lets boxes overlap and keeps sides apart', () => {
    let t = n('root');
    for (let i = 0; i < 9; i++) { t = addChild(t, 'root', node(`Branch ${i} with a rather long name that wraps over lines`, `b${i}`)); for (let j = 0; j < i; j++) t = addChild(t, `b${i}`, node(`Leaf ${j}`, `b${i}-${j}`)); }
    const l = layout(t, measure);
    expect(l.boxes).toHaveLength(countNodes(t));
    for (const a of l.boxes) for (const b of l.boxes) if (a.id < b.id) {
      expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.id} ${b.id}`).toBe(true);
    }
    const root = l.boxes.find(b => b.id === 'root')!;
    for (const c of t.children) {
      const b = l.boxes.find(x => x.id === c.id)!;
      if (c.side === 'r') expect(b.x).toBeGreaterThan(root.x + root.w); else expect(b.x + b.w).toBeLessThan(root.x);
    }
    expect(l.edges).toHaveLength(countNodes(t) - 1);
  });
  it('can put everything on the right, and hides folded branches', () => {
    const l = layout(tree(), measure, 'right'), root = l.boxes.find(b => b.id === 'root')!;
    expect(l.boxes.every(b => b.id === 'root' || b.x > root.x + root.w)).toBe(true);
    const folded = tree(); folded.children[0].folded = true;
    const f = layout(folded, measure);
    expect(f.boxes.map(b => b.id)).not.toContain('a1');
    expect(f.boxes.find(b => b.id === 'a')!.hidden).toBe(2);
  });
  it('moves with the arrow keys the way it looks', () => {
    const l = layout(tree(), measure);
    expect(neighbour(l, 'root', 'right')).toBe('a');
    expect(neighbour(l, 'root', 'left')).toBe('b');
    expect(neighbour(l, 'b', 'left')).toBe('b1');
    expect(neighbour(l, 'b', 'right')).toBe('root');
    expect(neighbour(l, 'a1', 'down')).toBe('a2');
    expect(neighbour(l, 'a1', 'up')).toBeNull();
  });
  it('wraps words, breaks very long ones and keeps typed line breaks', () => {
    expect(wrap('one two three', 10, 50, measure)).toEqual(['one two', 'three']);
    expect(wrap('aaaaaaaaaaaa', 10, 30, measure)).toEqual(['aaaaa', 'aaaaa', 'aa']);
    expect(wrap('a\nb', 10, 50, measure)).toEqual(['a', 'b']);
    expect(wrap('', 10, 50, measure)).toEqual(['']);
  });
});

describe('files', () => {
  it('writes an outline and reads it back', () => {
    const md = toOutline(tree());
    expect(md).toBe('# root\n\n- a\n  - a1\n  - a2\n- b\n  - b1\n');
    const back = fromOutline(md)!;
    expect(toOutline(back)).toBe(md);
  });
  it('reads headings, numbered and tab-indented lists', () => {
    expect(toOutline(fromOutline('# Plan\n## One\n- x\n\t- y\n## Two\n1. z')!)).toBe('# Plan\n\n- One\n  - x\n    - y\n- Two\n  - z\n');
    expect(toOutline(fromOutline('a\nb')!)).toBe('# a\n\n- b\n');
    expect(toOutline(fromOutline('- a\n- b')!)).toBe('# …\n\n- a\n- b\n');
    expect(fromOutline('  \n')).toBeNull();
  });
  it('round-trips JSON and rejects anything else', () => {
    const t = tree();
    expect(fromJson(toJson(t))).toEqual(t);
    expect(fromJson('{"a":1}')).toBeNull();
    expect(fromJson('x')).toBeNull();
    // Two nodes may not share an id.
    const dup = fromJson(JSON.stringify({ root: n('r', n('same'), n('same')) }))!;
    expect(new Set([dup.children[0].id, dup.children[1].id]).size).toBe(2);
  });
  it('makes a safe SVG', () => {
    const svg = mapSvg(layout(n('<b> & "x"'), measure), { background: '#ffffff' });
    expect(svg).toContain('&lt;b&gt; &amp; ');
    expect(new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror')).toBeNull();
  });
});
