import { describe, it, expect } from 'vitest';
import { jsonToYaml } from './yaml.lib';
import { jsonToToml } from './toml.lib';
import { jsonToXml } from './xml.lib';
import { jsonToCsv } from './csv.lib';
import { parseJsonFamily } from './json-viewer.lib';
import { beautify } from './code-beautify.lib';
import { parseGeoJsonText } from '../geo/geo-parse.lib';

// JSON pasted from a terminal or log often has a raw line break inside a string.
const BROKEN = '{"name":"Ali\nce","note":"two\tparts"}';

describe('tools that read JSON accept a raw line break inside a string', () => {
  it('JSON to YAML', () => {
    expect(jsonToYaml(BROKEN)).toContain('name: |-');
  });
  it('JSON to TOML', () => {
    expect(jsonToToml(BROKEN)).toContain('name = "Ali\\nce"');
  });
  it('JSON to XML', () => {
    expect(jsonToXml(BROKEN)).toContain('Ali\nce');
  });
  it('JSON to CSV', () => {
    expect(jsonToCsv(BROKEN)).toContain('"Ali\nce"');
  });
  it('JSON Viewer, reporting the repair', () => {
    const r = parseJsonFamily(BROKEN);
    expect(r.ok && r.value).toEqual({ name: 'Ali\nce', note: 'two\tparts' });
    expect(r.ok && r.repaired).toEqual(['line-breaks', 'control-chars']);
  });
  it('Code Beautify (JSON)', async () => {
    expect(await beautify(BROKEN, 'json')).toContain('"name": "Ali\\nce"');
  });
  it('GeoJSON paste', () => {
    const fc = parseGeoJsonText('{"type":"Point","coordinates":[1,2],"x":"a\nb"}');
    expect(fc?.features.length).toBe(1);
  });
});
