import { describe, it, expect } from 'vitest';
import { jsonToCode, inferShape, pascal, snake, camel, singular, type Target } from './json-to-code.lib';

const code = (json: string, target: Target = 'typescript', root = 'Root', style?: 'interface' | 'type') => jsonToCode(json, { target, root, style }).code;

describe('names', () => {
  it('splits keys into words', () => {
    expect(pascal('first_name')).toBe('FirstName');
    expect(pascal('HTMLBody-v2')).toBe('HtmlBodyV2');
    expect(camel('First Name')).toBe('firstName');
    expect(snake('userID')).toBe('user_id');
    expect(snake('createdAt')).toBe('created_at');
    expect(pascal('3d')).toBe('N3d');
    expect(pascal('日本')).toBe('Field');
    expect(pascal('café')).toBe('Cafe');
  });
  it('finds the singular of a list name', () => {
    expect(['users', 'categories', 'addresses', 'boxes', 'status', 'news', 'analysis', 'glass', 'data', 'houses', 'series'].map(singular))
      .toEqual(['user', 'category', 'address', 'box', 'status', 'news', 'analysis', 'glass', 'data', 'house', 'series']);
  });
});

describe('inferShape', () => {
  it('tells 1 from 1.0 and keeps numbers too big for 64 bits as floats', () => {
    expect(inferShape('1')).toMatchObject({ int: true, float: false });
    expect(inferShape('1.0')).toMatchObject({ int: false, float: true });
    expect(inferShape('1e3')).toMatchObject({ float: true });
    expect(inferShape('-9223372036854775808')).toMatchObject({ int: true, float: false });
    expect(inferShape('9223372036854775808')).toMatchObject({ int: false, float: true });
  });
});

describe('TypeScript', () => {
  it('nested objects and lists get their own types', () => {
    expect(code('{"id":1,"name":"Ani","address":{"city":"Solo"},"orders":[{"total":9.5}],"tags":["a"]}')).toBe(`export interface Root {
  id: number;
  name: string;
  address: Address;
  orders: Order[];
  tags: string[];
}

export interface Address {
  city: string;
}

export interface Order {
  total: number;
}
`);
  });
  it('keys missing from some list items are optional, null is a union', () => {
    expect(code('[{"a":1,"b":null},{"a":2,"b":"x","c":true}]', 'typescript', 'Row')).toBe(`export type Row = RowItem[];

export interface RowItem {
  a: number;
  b: string | null;
  c?: boolean;
}
`);
  });
  it('mixed lists are unions in brackets, empty ones unknown', () => {
    expect(code('{"m":[1,"a",null],"e":[],"o":{},"n":null,"x":[[1],["a"]]}')).toBe(`export interface Root {
  m: (number | string | null)[];
  e: unknown[];
  o: Record<string, unknown>;
  n: null;
  x: (number | string)[][];
}
`);
  });
  it('an object that is sometimes a string', () => {
    expect(code('[{"v":{"a":1}},{"v":"none"}]')).toContain('v: string | V;');
  });
  it('quotes odd keys, keeps order, and can write type aliases', () => {
    expect(code('{"2":1,"content-type":"x","1":2,"a\\"b":1,"_ok$":1}', 'typescript', 'Root', 'type')).toBe(`export type Root = {
  "2": number;
  "content-type": string;
  "1": number;
  "a\\"b": number;
  _ok$: number;
};
`);
  });
  it('a plain value or a list of values', () => {
    expect(code('"x"')).toBe('export type Root = string;\n');
    expect(code('[1,2]')).toBe('export type Root = number[];\n');
    expect(code('[]')).toBe('export type Root = unknown[];\n');
  });
  it('same name, same shape is one type; same name, other shape gets the parent’s name', () => {
    const c = code('{"a":{"item":{"x":1}},"b":{"item":{"x":2}},"c":{"item":{"y":2}}}');
    expect(c.match(/interface Item /g)).toHaveLength(1);
    expect(c).toContain('interface CItem {\n  y: number;');
  });
  it('does not shadow built-in names', () => {
    expect(code('{"date":{"day":1}}')).toContain('date: DateModel;');
  });
  it('an object seen empty once has every key optional', () => {
    expect(code('[{"p":{}},{"p":{"a":1}}]')).toContain('  a?: number;');
  });
});

describe('Go', () => {
  it('aligned like gofmt, initialisms, pointers for optional and null', () => {
    expect(code('[{"id":1,"image_url":"x","price":1.5,"note":null,"tags":["a"]},{"id":2,"image_url":null,"price":2}]', 'go', 'Product')).toBe(`package main

type Product []ProductItem

type ProductItem struct {
	ID       int64    \`json:"id"\`
	ImageURL *string  \`json:"image_url"\`
	Price    float64  \`json:"price"\`
	Note     any      \`json:"note,omitempty"\`
	Tags     []string \`json:"tags,omitempty"\`
}
`);
  });
  it('unions are any, and keys that make the same field stay apart', () => {
    const c = code('{"v":[1,"a"],"user_name":"a","userName":"b","-":1}', 'go');
    expect(c).toMatch(/V +\[\]any/);
    expect(c).toMatch(/UserName +string/);
    expect(c).toMatch(/UserName2 +string/);
    expect(c).toContain('`json:"-,"`');
  });
  it('writes no struct for an object that only lives inside an any', () => {
    expect(code('[{"v":{"a":1}},{"v":"none"}]', 'go')).not.toContain('type V');
    expect(code('[{"v":{"a":1}},{"v":"none"}]', 'pydantic')).toContain('v: str | V');
  });
});

describe('Python', () => {
  it('dataclasses: children first, optional last, keywords renamed', () => {
    expect(code('[{"class":"a","when":{"at":1}},{"b":2,"when":{"at":1}}]', 'python')).toBe(`from dataclasses import dataclass


@dataclass
class When:
    at: int


@dataclass
class RootItem:
    when: When
    class_: str | None = None  # JSON key: "class"
    b: int | None = None


Root = list[RootItem]
`);
  });
  it('Pydantic: snake_case with aliases', () => {
    expect(code('{"userId":1,"schema":"x","zip":null}', 'pydantic')).toBe(`from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class Root(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: int = Field(alias="userId")
    schema_: str = Field(alias="schema")
    zip: Any
`);
    expect(code('[{"aB":1},{}]', 'pydantic')).toContain('a_b: int | None = Field(default=None, alias="aB")');
  });
});

describe('Rust, Kotlin, C#', () => {
  it('Rust with serde', () => {
    expect(code('[{"userId":1,"type":"x"},{"userId":2.5,"x":[1,"a"]}]', 'rust')).toBe(`use serde::{Deserialize, Serialize};

pub type Root = Vec<RootItem>;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RootItem {
    #[serde(rename = "userId")]
    pub user_id: f64,
    #[serde(rename = "type", skip_serializing_if = "Option::is_none")]
    pub type_: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub x: Option<Vec<serde_json::Value>>,
}
`);
  });
  it('Kotlin with kotlinx.serialization', () => {
    expect(code('{"user_id":1,"$ref":"a","list":[]}', 'kotlin')).toBe(`import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class Root(
    @SerialName("user_id")
    val userId: Long,
    @SerialName("\\$ref")
    val ref: String,
    val list: List<JsonElement>,
)
`);
  });
  it('C# property never has the name of its class', () => {
    const c = code('{"root":1,"name":null,"cups":[{"a":1},{}]}', 'csharp');
    expect(c).toContain('[JsonPropertyName("root")]\n    public required long RootValue { get; set; }');
    expect(c).toContain('public required JsonElement? Name { get; set; }');
    expect(c).toContain('public required List<Cup> Cups { get; set; }');
    expect(c).toContain('public long? A { get; set; }');
  });
});

describe('input', () => {
  it('repairs almost-JSON, throws on the rest', () => {
    expect(jsonToCode('{"a":1.0,} // c', { target: 'go', root: 'x' })).toMatchObject({ fixes: ['comments', 'trailing-commas'] });
    expect(() => code('{a}')).toThrow();
    expect(code('{"a":1}', 'typescript', '  my type! ')).toContain('interface MyType');
    expect(code('{"a":1}', 'typescript', '')).toContain('interface Root');
  });
});
