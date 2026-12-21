import { describe, it, expect } from 'vitest';
import { tools } from './tools';
import { objects, tasks, ALL_TOOLS_ONLY, getObjectOrTask, objectForCategory, l10n, type L10n } from './objects';

const all = [...objects, ...tasks];
const placed = new Set(all.flatMap(o => o.groups.flatMap(g => g.actions.map(a => a.tool))));
const inGroup = (slug: string, tool: string) =>
  getObjectOrTask(slug)?.groups.some(g => g.actions.some(a => a.tool === tool)) ?? false;

function allCopy(): L10n[] {
  return all.flatMap(o => [
    o.name, o.hint, o.question, o.seoTitle, o.seoDescription,
    ...o.groups.flatMap(g => [g.title, ...g.actions.map(a => a.label)]),
  ]);
}

describe('objects registry', () => {
  it('object and task slugs match the spec', () => {
    expect(objects.map(o => o.slug)).toEqual(['pdf', 'image', 'video', 'audio', 'word', 'spreadsheet', 'ktp', 'text', 'code', 'files']);
    expect(tasks.map(t => t.slug)).toEqual(['calculate', 'test-device', 'record', 'send', 'notes', 'maps', 'play', 'time']);
    expect(objects.every(o => o.kind === 'object')).toBe(true);
    expect(tasks.every(t => t.kind === 'task')).toBe(true);
  });

  it('every web tool is reachable', () => {
    const missing = tools.filter(t => !t.desktopOnly && !placed.has(t.id) && !ALL_TOOLS_ONLY.includes(t.id)).map(t => t.id);
    expect(missing).toEqual([]);
  });

  it('ALL_TOOLS_ONLY is short and real', () => {
    expect(ALL_TOOLS_ONLY.length).toBeLessThanOrEqual(10);
    expect(ALL_TOOLS_ONLY).toEqual(expect.arrayContaining(['legacy-letter', 'ghost-backup']));
    for (const id of ALL_TOOLS_ONLY) expect(tools.some(t => t.id === id), id).toBe(true);
  });

  it('every action names a real web tool', () => {
    for (const id of placed) {
      const tool = tools.find(t => t.id === id);
      expect(tool, id).toBeDefined();
      expect(tool?.desktopOnly, id).toBeFalsy();
    }
  });

  it('placement calls hold', () => {
    for (const id of ['uuid-gen', 'password-gen', 'api-client']) expect(inGroup('code', id), id).toBe(true);
    for (const id of ['notepad', 'todo', 'code-scratchpad', 'sqlite-playground']) expect(inGroup('notes', id), id).toBe(true);
    const notes = getObjectOrTask('notes')!;
    expect(notes.name.en).toBe('Notes & sketches');
    expect(notes.name.id).toBe('Catatan & sketsa');
  });

  it('pdf groups follow the spec', () => {
    const pdf = getObjectOrTask('pdf')!;
    expect(pdf.groups.map(g => g.title.en)).toEqual(['Make it smaller / fix it', 'Pages', 'Edit & sign', 'Turn it into…', 'Make a PDF from…', 'Privacy & lock']);
    const from = pdf.groups.find(g => g.title.en === 'Make a PDF from…')!;
    expect(from.actions.length).toBeGreaterThan(0);
    expect(from.actions.every(a => !a.takesFile)).toBe(true);
    const compress = pdf.groups.flatMap(g => g.actions).find(a => a.tool === 'pdf-compress');
    expect(compress?.takesFile).toBe(true);
  });

  it('copy is complete in both languages', () => {
    for (const c of allCopy()) {
      expect(c.en.trim(), JSON.stringify(c)).not.toBe('');
      expect(c.id.trim(), JSON.stringify(c)).not.toBe('');
    }
  });

  it('Indonesian copy never says "alat"', () => {
    const bad = allCopy().map(c => c.id).filter(s => /\balat\b/i.test(s));
    expect(bad).toEqual([]);
  });

  it('slugs do not clash with existing pages', () => {
    const taken = ['tools', 'category', 'guides', 'about', 'contact', 'privacy', 'terms', 'support', 'extension', 'changelog', 'licenses', 'settings', 'download', 'overlay', 'countdown', 'first-run', 'screen-selector', 'ask-agent', 'id', 'manifests'];
    for (const o of all) expect(taken, o.slug).not.toContain(o.slug);
    expect(new Set(all.map(o => o.slug)).size).toBe(all.length);
  });

  it('task actions never take a dropped file', () => {
    const wrong = tasks.flatMap(t => t.groups.flatMap(g => g.actions.filter(a => a.takesFile).map(a => `${t.slug}:${a.tool}`)));
    expect(wrong).toEqual([]);
  });

  it('objectForCategory finds the matching object', () => {
    expect(objectForCategory('PDF')?.slug).toBe('pdf');
    expect(objectForCategory('Image')?.slug).toBe('image');
  });

  it('l10n picks the language', () => {
    expect(l10n({ en: 'a', id: 'b' }, 'en')).toBe('a');
    expect(l10n({ en: 'a', id: 'b' }, 'id')).toBe('b');
  });
});
