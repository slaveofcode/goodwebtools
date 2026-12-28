/** Type definitions in several languages from a JSON sample. Pure. */
import { repairJson, type JsonFix } from './json-repair.lib';

// ---------------------------------------------------------------- shapes

/** Everything seen at one place in the JSON; several flags on means a union. */
export interface Shape {
  nul: boolean; bool: boolean; int: boolean; float: boolean; str: boolean;
  /** Shape of the items when a list was seen here. */
  arr?: Shape;
  obj?: Obj;
}
export interface Obj { fields: Map<string, { shape: Shape; optional: boolean }> }

const none = (): Shape => ({ nul: false, bool: false, int: false, float: false, str: false });

function mergeObj(a: Obj, b: Obj): Obj {
  const fields: Obj['fields'] = new Map();
  for (const [k, f] of a.fields) {
    const g = b.fields.get(k);
    fields.set(k, g ? { shape: merge(f.shape, g.shape), optional: f.optional || g.optional } : { ...f, optional: true });
  }
  for (const [k, g] of b.fields) if (!a.fields.has(k)) fields.set(k, { ...g, optional: true });
  return { fields };
}

export function merge(a: Shape, b: Shape): Shape {
  const s: Shape = { nul: a.nul || b.nul, bool: a.bool || b.bool, int: a.int || b.int, float: a.float || b.float, str: a.str || b.str };
  const arr = a.arr && b.arr ? merge(a.arr, b.arr) : a.arr ?? b.arr;
  const obj = a.obj && b.obj ? mergeObj(a.obj, b.obj) : a.obj ?? b.obj;
  if (arr) s.arr = arr;
  if (obj) s.obj = obj;
  return s;
}

const I64 = { min: -(2n ** 63n), max: 2n ** 63n - 1n };

/**
 * The shape of a text that JSON.parse already accepts. It reads the text itself
 * because JSON.parse turns 1.0 into 1 and moves keys like "2" to the front.
 */
export function inferShape(json: string): Shape {
  let i = 0;
  const ws = () => { while (i < json.length && ' \t\n\r'.includes(json[i])) i++; };
  const string = (): string => {
    const from = i++;
    while (json[i] !== '"') i += json[i] === '\\' ? 2 : 1;
    return JSON.parse(json.slice(from, ++i)) as string;
  };
  const value = (): Shape => {
    ws();
    const s = none();
    const c = json[i];
    if (c === '"') { string(); s.str = true; }
    else if (c === '{') {
      const fields: Obj['fields'] = new Map();
      i++; ws();
      while (json[i] !== '}') {
        const key = string();
        ws(); i++; // :
        fields.set(key, { shape: value(), optional: false });
        ws(); if (json[i] === ',') { i++; ws(); }
      }
      i++;
      s.obj = { fields };
    } else if (c === '[') {
      let item = none();
      i++; ws();
      while (json[i] !== ']') { item = merge(item, value()); ws(); if (json[i] === ',') i++; ws(); }
      i++;
      s.arr = item;
    } else if (c === 't') { i += 4; s.bool = true; } else if (c === 'f') { i += 5; s.bool = true; } else if (c === 'n') { i += 4; s.nul = true; } else {
      const from = i;
      while (i < json.length && /[-+\d.eE]/.test(json[i])) i++;
      const token = json.slice(from, i);
      const whole = /^-?\d+$/.test(token) && (token.length < 19 || (BigInt(token) >= I64.min && BigInt(token) <= I64.max));
      if (whole) s.int = true; else s.float = true;
    }
    return s;
  };
  return value();
}

// ---------------------------------------------------------------- names

function words(key: string): string[] {
  return key.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^a-zA-Z\d]+/).filter(Boolean).map(w => w.toLowerCase());
}
const cap = (w: string) => w[0].toUpperCase() + w.slice(1);

export function pascal(key: string): string {
  const s = words(key).map(cap).join('');
  return !s ? 'Field' : /^\d/.test(s) ? `N${s}` : s;
}
export const camel = (key: string): string => { const p = pascal(key); const w = words(key); return w.length && /^\d/.test(w[0]) ? `n${p.slice(1)}` : w.length ? w[0] + w.slice(1).map(cap).join('') : 'field'; };
export const snake = (key: string): string => { const s = words(key).join('_'); return !s ? 'field' : /^\d/.test(s) ? `n${s}` : s; };

export function singular(word: string): string {
  if (/(ss|us|is|news|series|species)$/i.test(word)) return word;
  if (/[^aeiou]ies$/i.test(word)) return word.replace(/ies$/i, 'y');
  if (/(ss|x|z|ch|sh)es$/i.test(word)) return word.slice(0, -2);
  return /[^s]s$/i.test(word) ? word.slice(0, -1) : word;
}

/** Names the languages below use themselves. */
const TAKEN = new Set(`Any Array BaseModel Boolean Box Config ConfigDict Date Deserialize Dictionary Double Err Error Field Function HashMap Int Integer
JsonElement JsonObject JsonPropertyName List Long Map None Number Object Ok Option Promise Record Result Self Serializable Serialize SerialName Set Some String Symbol True False Unit Value Vec`.split(/\s+/));

interface Named { name: string; obj: Obj }
interface Plan { root: string; shape: Shape; names: Map<Obj, string>; parentFirst: Named[]; childFirst: Named[] }

/** Without `unions` a mixed value has no type of its own, so objects inside it get no name either. */
function plan(shape: Shape, rootName: string, unions: boolean): Plan {
  const names = new Map<Obj, string>();
  const used = new Map<string, string>(); // name → signature
  const parentFirst: Named[] = [];
  const childFirst: Named[] = [];
  const sig = (s: Shape): string => `${+s.nul}${+s.bool}${+s.int}${+s.float}${+s.str}${s.arr ? `[${sig(s.arr)}]` : ''}${s.obj ? `{${[...s.obj.fields].map(([k, f]) => `${JSON.stringify(k)}${f.optional ? '?' : ''}${sig(f.shape)}`).join()}}` : ''}`;
  const visit = (s: Shape, base: string, parent: string) => {
    if (!unions && count(s) > 1) return;
    if (s.arr) visit(s.arr, parent ? pascal(singular(base)) : `${base}Item`, parent || ' ');
    if (!s.obj?.fields.size) return;
    const mine = sig({ ...none(), obj: s.obj });
    const plain = TAKEN.has(base) ? `${base}Model` : base;
    const tries = [plain, ...(parent.trim() ? [`${parent}${plain}`] : [])];
    let name = tries.find(n => !used.has(n) || used.get(n) === mine);
    for (let n = 2; !name; n++) if (!used.has(`${plain}${n}`) || used.get(`${plain}${n}`) === mine) name = `${plain}${n}`;
    names.set(s.obj, name);
    const fresh = !used.has(name);
    used.set(name, mine);
    if (fresh) parentFirst.push({ name, obj: s.obj });
    for (const [k, f] of s.obj.fields) visit(f.shape, pascal(k), name);
    if (fresh) childFirst.push({ name, obj: s.obj });
  };
  const root = TAKEN.has(rootName) ? `${rootName}Model` : rootName;
  if (!isObject(shape)) used.set(root, 'root');
  visit(shape, root, '');
  return { root, shape, names, parentFirst, childFirst };
}

/** The whole document is one object, so no alias is needed for the root. */
const isObject = (s: Shape) => !!s.obj?.fields.size && !s.arr;

/** Give each key of an object its own field name. */
function fieldNames(obj: Obj, make: (key: string) => string): Map<string, string> {
  const used = new Set<string>();
  return new Map([...obj.fields.keys()].map(k => {
    const base = make(k);
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base}${n}`;
    used.add(name);
    return [k, name];
  }));
}

const count = (s: Shape) => +s.bool + +(s.int || s.float) + +s.str + +!!s.arr + +!!s.obj;
const str = JSON.stringify;

// ---------------------------------------------------------------- languages

export type Target = 'typescript' | 'go' | 'python' | 'pydantic' | 'rust' | 'kotlin' | 'csharp';
export const TARGETS: { id: Target; name: string; ext: string }[] = [
  { id: 'typescript', name: 'TypeScript', ext: 'ts' }, { id: 'go', name: 'Go', ext: 'go' }, { id: 'python', name: 'Python (dataclass)', ext: 'py' }, { id: 'pydantic', name: 'Python (Pydantic)', ext: 'py' },
  { id: 'rust', name: 'Rust (serde)', ext: 'rs' }, { id: 'kotlin', name: 'Kotlin', ext: 'kt' }, { id: 'csharp', name: 'C#', ext: 'cs' },
];

function typescript(p: Plan, style: 'interface' | 'type'): string {
  const parts = (s: Shape): string[] => [
    ...(s.int || s.float ? ['number'] : []), ...(s.bool ? ['boolean'] : []), ...(s.str ? ['string'] : []),
    ...(s.arr ? [`${parts(s.arr).length > 1 ? `(${type(s.arr)})` : type(s.arr)}[]`] : []),
    ...(s.obj ? [p.names.get(s.obj) ?? 'Record<string, unknown>'] : []), ...(s.nul ? ['null'] : []),
  ];
  const type = (s: Shape): string => parts(s).join(' | ') || 'unknown';
  const blocks = p.parentFirst.map(({ name, obj }) => {
    const body = [...obj.fields].map(([k, f]) => `  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : str(k)}${f.optional ? '?' : ''}: ${type(f.shape)};`).join('\n');
    return style === 'type' ? `export type ${name} = {\n${body}\n};` : `export interface ${name} {\n${body}\n}`;
  });
  if (!isObject(p.shape) || p.shape.nul) blocks.unshift(`export type ${p.root} = ${type(p.shape)};`);
  return blocks.join('\n\n');
}

const INITIALISMS = new Set('api ascii cpu css dns eof html http https id ip json os sql ssh tcp tls ttl udp ui uri url utf8 uuid vm xml'.split(' '));

function go(p: Plan): string {
  const name = (k: string) => { const s = words(k).map(w => (INITIALISMS.has(w) ? w.toUpperCase() : cap(w))).join(''); return !s ? 'Field' : /^\d/.test(s) ? `N${s}` : s; };
  const base = (s: Shape): string => {
    if (count(s) !== 1) return 'any';
    if (s.bool) return 'bool';
    if (s.str) return 'string';
    if (s.arr) return `[]${type(s.arr)}`;
    if (s.obj) return p.names.get(s.obj) ?? 'map[string]any';
    return s.float ? 'float64' : 'int64';
  };
  const type = (s: Shape, optional = false): string => { const b = base(s); return (s.nul || optional) && !/^(any$|\[\]|map\[)/.test(b) ? `*${b}` : b; };
  const blocks = p.parentFirst.map(({ name: n, obj }) => {
    const names = fieldNames(obj, name);
    const rows = [...obj.fields].map(([k, f]) => {
      // encoding/json ignores tags with other characters than these.
      const ok = /^[\p{L}\p{N}!#$%&()*+\-./:;<=>?@[\]^_{|}~ ]+$/u.test(k);
      return [names.get(k)!, type(f.shape, f.optional), ok ? `\`json:"${k}${f.optional ? ',omitempty' : k === '-' ? ',' : ''}"\`` : `\`json:"-"\` // this key cannot be written in a tag: ${str(k)}`];
    });
    const w = [0, 1].map(c => Math.max(...rows.map(r => Array.from(r[c]).length)));
    return `type ${n} struct {\n${rows.map(r => `\t${r[0].padEnd(w[0])} ${r[1].padEnd(w[1])} ${r[2]}`).join('\n')}\n}`;
  });
  if (!isObject(p.shape)) blocks.unshift(`type ${p.root} ${type(p.shape)}`);
  return ['package main', ...blocks].join('\n\n');
}

const PY_WORDS = new Set(`False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield
Any BaseModel ConfigDict Field dataclass int float str bool list dict`.split(/\s+/));
/** Names Pydantic models already have. */
const PYDANTIC_WORDS = new Set('construct copy dict fields from_orm json parse_file parse_obj parse_raw schema schema_json update_forward_refs validate'.split(' '));

function python(p: Plan, pydantic: boolean): string {
  let any = false;
  const type = (s: Shape, optional = false): string => {
    const parts = [
      ...(s.bool ? ['bool'] : []), ...(s.float ? ['float'] : s.int ? ['int'] : []), ...(s.str ? ['str'] : []),
      ...(s.arr ? [`list[${type(s.arr)}]`] : []), ...(s.obj ? [p.names.get(s.obj) ?? ((any = true), 'dict[str, Any]')] : []),
    ];
    if (!parts.length) { any = true; return 'Any'; }
    return [...parts, ...(s.nul || optional ? ['None'] : [])].join(' | ');
  };
  const classes = new Set(p.parentFirst.map(c => c.name));
  let aliased = false;
  const blocks = p.childFirst.map(({ name, obj }) => {
    const names = fieldNames(obj, k => {
      const n = pydantic || !/^[A-Za-z_]\w*$/.test(k) || /^__/.test(k) ? snake(k) : k;
      return PY_WORDS.has(n) || classes.has(n) || (pydantic && (PYDANTIC_WORDS.has(n) || n.startsWith('model_'))) ? `${n}_` : n;
    });
    const list = [...obj.fields];
    const sorted = pydantic ? list : [...list.filter(([, f]) => !f.optional), ...list.filter(([, f]) => f.optional)]; // a default may not come before a field without one
    let own = false;
    const body = sorted.map(([k, f]) => {
      const n = names.get(k)!, t = type(f.shape, f.optional);
      if (n === k) return `    ${n}: ${t}${f.optional ? ' = None' : ''}`;
      own = true;
      return pydantic ? `    ${n}: ${t} = Field(${f.optional ? 'default=None, ' : ''}alias=${str(k)})` : `    ${n}: ${t}${f.optional ? ' = None' : ''}  # JSON key: ${str(k)}`;
    }).join('\n');
    aliased ||= own;
    return pydantic ? `class ${name}(BaseModel):\n${own ? '    model_config = ConfigDict(populate_by_name=True)\n\n' : ''}${body}` : `@dataclass\nclass ${name}:\n${body}`;
  });
  if (!isObject(p.shape)) blocks.push(`${p.root} = ${type(p.shape)}`);
  const imports: string[] = [];
  if (!pydantic && p.childFirst.length) imports.push('from dataclasses import dataclass');
  if (any) imports.push('from typing import Any');
  let head = imports.join('\n');
  if (pydantic && p.childFirst.length) head += `${head ? '\n\n' : ''}from pydantic import BaseModel${aliased ? ', ConfigDict, Field' : ''}`;
  return [...(head ? [head] : []), ...blocks].join('\n\n\n');
}

const RUST_WORDS = new Set('abstract as async await become box break const continue crate do dyn else enum extern false final fn for gen if impl in let loop macro match mod move mut override priv pub ref return self static struct super trait true try type typeof unsafe unsized use virtual where while yield'.split(' '));

function rust(p: Plan): string {
  const base = (s: Shape): string => {
    if (count(s) !== 1) return 'serde_json::Value';
    if (s.bool) return 'bool';
    if (s.str) return 'String';
    if (s.arr) return `Vec<${type(s.arr)}>`;
    if (s.obj) return p.names.get(s.obj) ?? 'serde_json::Map<String, serde_json::Value>';
    return s.float ? 'f64' : 'i64';
  };
  const type = (s: Shape, optional = false): string => (s.nul || optional ? `Option<${base(s)}>` : base(s));
  const blocks = p.parentFirst.map(({ name, obj }) => {
    const names = fieldNames(obj, k => { const n = snake(k); return RUST_WORDS.has(n) ? `${n}_` : n; });
    const body = [...obj.fields].map(([k, f]) => {
      const n = names.get(k)!;
      const attrs = [...(n === k ? [] : [`rename = ${rustStr(k)}`]), ...(f.optional ? ['skip_serializing_if = "Option::is_none"'] : [])];
      return `${attrs.length ? `    #[serde(${attrs.join(', ')})]\n` : ''}    pub ${n}: ${type(f.shape, f.optional)},`;
    }).join('\n');
    return `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${name} {\n${body}\n}`;
  });
  if (!isObject(p.shape)) blocks.unshift(`pub type ${p.root} = ${type(p.shape)};`);
  return [...(p.parentFirst.length ? ['use serde::{Deserialize, Serialize};'] : []), ...blocks].join('\n\n');
}
const rustStr = (s: string) => str(s).replace(/\\u([\da-f]{4})/gi, '\\u{$1}').replace(/\\b/g, '\\u{8}').replace(/\\f/g, '\\u{c}');

const KOTLIN_WORDS = new Set('as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while'.split(' '));

function kotlin(p: Plan): string {
  const base = (s: Shape): string => {
    if (count(s) !== 1) return 'JsonElement';
    if (s.bool) return 'Boolean';
    if (s.str) return 'String';
    if (s.arr) return `List<${type(s.arr)}>`;
    if (s.obj) return p.names.get(s.obj) ?? 'JsonObject';
    return s.float ? 'Double' : 'Long';
  };
  const type = (s: Shape, optional = false): string => `${base(s)}${s.nul || optional ? '?' : ''}`;
  const blocks = p.parentFirst.map(({ name, obj }) => {
    const names = fieldNames(obj, k => { const n = camel(k); return KOTLIN_WORDS.has(n) ? `${n}_` : n; });
    const body = [...obj.fields].map(([k, f]) => {
      const n = names.get(k)!;
      return `${n === k ? '' : `    @SerialName(${str(k).replace(/\\f/g, '\\u000c').replace(/\$/g, '\\$')})\n`}    val ${n}: ${type(f.shape, f.optional)}${f.optional ? ' = null' : ''},`;
    }).join('\n');
    return `@Serializable\ndata class ${name}(\n${body}\n)`;
  });
  if (!isObject(p.shape)) blocks.unshift(`typealias ${p.root} = ${type(p.shape)}`);
  const all = blocks.join('\n\n');
  const imports = [['@SerialName', 'SerialName'], ['@Serializable', 'Serializable'], ['JsonElement', 'json.JsonElement'], ['JsonObject', 'json.JsonObject']]
    .filter(([seen]) => all.includes(seen)).map(([, path]) => `import kotlinx.serialization.${path}`);
  return [...(imports.length ? [imports.join('\n')] : []), all].join('\n\n');
}

function csharp(p: Plan): string {
  const base = (s: Shape): string => {
    if (count(s) !== 1) return 'JsonElement';
    if (s.bool) return 'bool';
    if (s.str) return 'string';
    if (s.arr) return `List<${type(s.arr)}>`;
    if (s.obj) return p.names.get(s.obj) ?? 'Dictionary<string, JsonElement>';
    return s.float ? 'double' : 'long';
  };
  const type = (s: Shape, optional = false): string => `${base(s)}${s.nul || optional ? '?' : ''}`;
  const blocks = p.parentFirst.map(({ name, obj }) => {
    const names = fieldNames(obj, k => { const n = pascal(k); return n === name ? `${n}Value` : n; });
    const body = [...obj.fields].map(([k, f]) => `    [JsonPropertyName(${str(k)})]\n    public ${f.optional ? '' : 'required '}${type(f.shape, f.optional)} ${names.get(k)} { get; set; }`).join('\n\n');
    return `public class ${name}\n{\n${body}\n}`;
  });
  if (!isObject(p.shape)) blocks.unshift(`// ${p.root}: read this JSON as ${type(p.shape)}`);
  return [['using System.Collections.Generic;', 'using System.Text.Json;', 'using System.Text.Json.Serialization;'].join('\n'), ...blocks].join('\n\n');
}

export interface CodeOptions { target: Target; root: string; style?: 'interface' | 'type' }

/** Throws the JSON.parse error when the text is not JSON, even after the safe repairs. */
export function jsonToCode(input: string, { target, root, style = 'interface' }: CodeOptions): { code: string; fixes: JsonFix[] } {
  let text = input, fixes: JsonFix[] = [];
  try { JSON.parse(text); } catch (e) {
    ({ text, fixes } = repairJson(input));
    try { JSON.parse(text); } catch { throw e; }
  }
  const p = plan(inferShape(text), words(root).length ? pascal(root) : 'Root', target === 'typescript' || target === 'python' || target === 'pydantic');
  const code = target === 'typescript' ? typescript(p, style) : target === 'go' ? go(p) : target === 'rust' ? rust(p) : target === 'kotlin' ? kotlin(p) : target === 'csharp' ? csharp(p) : python(p, target === 'pydantic');
  return { code: `${code}\n`, fixes };
}
