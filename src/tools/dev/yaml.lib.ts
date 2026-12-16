import { parse, stringify } from 'yaml';
import { parseJsonLenient } from './json-repair.lib';

/** Convert a JSON string to YAML. */
export function jsonToYaml(input: string): string {
  const data = parseJsonLenient(input).value;
  return stringify(data).trimEnd();
}

/** Convert a YAML string to pretty JSON. */
export function yamlToJson(input: string): string {
  const data = parse(input);
  return JSON.stringify(data, null, 2);
}
