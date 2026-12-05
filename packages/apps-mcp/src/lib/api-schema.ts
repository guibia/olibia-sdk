import type { ApiSchema } from '../data/types';

// ── Leer un esquema del contrato de la API ──────────────────────────────────
//
// Los datos guardan cada esquema como viene en el contrato, con sus
// referencias sin expandir. Acá se resuelven al responder: el esquema se
// escribe como una lista anidada (lo que lee un agente) y, si la operación no
// trae un ejemplo, se arma uno.

const SCHEMA_REF = '#/components/schemas/';
const MAX_SAMPLE_DEPTH = 5;
/** Cuántos valores de una lista cerrada se muestran antes de resumir. */
const MAX_ENUM_VALUES = 24;

type Schema = Readonly<Record<string, unknown>>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asSchema = (value: unknown): Schema => (isObject(value) ? value : {});
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
const scalar = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value));

interface Resolved {
  schema: Schema;
  /** El nombre del esquema del contrato del que sale, si sale de uno. */
  name?: string;
}

export interface SchemaReader {
  /** El esquema como una lista anidada de Markdown, hasta `depth` niveles. */
  describe(schema: ApiSchema, depth: number): string;
  /** Un ejemplo armado a partir del esquema. En un pedido, solo lo obligatorio. */
  sample(schema: ApiSchema, mode: 'request' | 'response'): unknown;
}

export const createSchemaReader = (schemas: ReadonlyMap<string, ApiSchema>): SchemaReader => {
  /** Sigue un `$ref` hasta su valor. Las claves que lo acompañan ganan sobre las del referido. */
  const deref = (input: unknown): Resolved => {
    let current = asSchema(input);
    let name: string | undefined;
    const overrides: Record<string, unknown> = {};
    const seen = new Set<string>();
    for (;;) {
      const ref = asText(current.$ref);
      if (ref === undefined || !ref.startsWith(SCHEMA_REF) || seen.has(ref)) break;
      seen.add(ref);
      const { $ref: _ref, ...siblings } = current;
      for (const [key, value] of Object.entries(siblings)) if (!(key in overrides)) overrides[key] = value;
      name ??= ref.slice(SCHEMA_REF.length);
      current = asSchema(schemas.get(ref.slice(SCHEMA_REF.length)));
    }
    return { schema: { ...current, ...overrides }, ...(name === undefined ? {} : { name }) };
  };

  /** Une las partes de un `allOf` en un solo esquema de objeto. */
  const mergeAllOf = (schema: Schema): Schema => {
    if (!Array.isArray(schema.allOf)) return schema;
    const { allOf, ...rest } = schema;
    const properties: Record<string, unknown> = { ...asSchema(rest.properties) };
    const required: unknown[] = [...asList(rest.required)];
    const merged: Record<string, unknown> = { ...rest };
    for (const part of asList(allOf)) {
      const resolved = mergeAllOf(deref(part).schema);
      Object.assign(properties, asSchema(resolved.properties));
      required.push(...asList(resolved.required));
      merged.type ??= resolved.type;
      merged.description ??= resolved.description;
      if (resolved.additionalProperties !== undefined) merged.additionalProperties ??= resolved.additionalProperties;
    }
    merged.properties = properties;
    merged.required = required;
    merged.type ??= 'object';
    return merged;
  };

  const typesOf = (schema: Schema): { types: string[]; nullable: boolean } => {
    const list = Array.isArray(schema.type) ? schema.type.map(String) : typeof schema.type === 'string' ? [schema.type] : [];
    return { types: list.filter(type => type !== 'null'), nullable: list.includes('null') };
  };

  const variantsOf = (schema: Schema): unknown[] | undefined =>
    Array.isArray(schema.oneOf) ? schema.oneOf : Array.isArray(schema.anyOf) ? schema.anyOf : undefined;

  const typeLabel = (schema: Schema, name?: string): string => {
    const { types } = typesOf(schema);
    if (variantsOf(schema)) return 'uno de';
    if (types.includes('array') || schema.items !== undefined) {
      const item = deref(schema.items);
      return `array de ${item.name ?? typeLabel(mergeAllOf(item.schema))}`;
    }
    if (types.includes('object') || schema.properties !== undefined || schema.additionalProperties !== undefined) return 'object';
    if (types.length > 0) return types.join(' | ');
    if (schema.const !== undefined) return typeof schema.const;
    if (schema.enum !== undefined) return 'string';
    return name ? 'object' : 'cualquiera';
  };

  const constraintsOf = (schema: Schema): string[] => {
    const list: string[] = [];
    const add = (key: string, text: (value: unknown) => string): void => {
      if (schema[key] !== undefined) list.push(text(schema[key]));
    };
    add('minimum', value => `mínimo ${String(value)}`);
    add('maximum', value => `máximo ${String(value)}`);
    add('minLength', value => `al menos ${String(value)} caracteres`);
    add('maxLength', value => `hasta ${String(value)} caracteres`);
    add('minItems', value => `al menos ${String(value)} elementos`);
    add('maxItems', value => `hasta ${String(value)} elementos`);
    add('pattern', value => `patrón \`${String(value)}\``);
    return list;
  };

  /** Lo que se dice de un campo después de su nombre y su tipo. */
  const factsOf = (schema: Schema, name: string | undefined, flags: { recursive?: boolean; truncated?: boolean; open?: boolean }): string => {
    const values = asList(schema.enum).map(scalar);
    const shown = values.slice(0, MAX_ENUM_VALUES).map(value => `\`${value}\``);
    const constraints = constraintsOf(schema);
    return [
      asText(schema.description) ?? '',
      values.length > 0 ? `Valores: ${shown.join(', ')}${values.length > shown.length ? ` y ${values.length - shown.length} más` : ''}.` : '',
      schema.const !== undefined ? `Siempre \`${scalar(schema.const)}\`.` : '',
      schema.default !== undefined ? `Por defecto: \`${scalar(schema.default)}\`.` : '',
      constraints.length > 0 ? `Límites: ${constraints.join(', ')}.` : '',
      schema.readOnly === true ? 'Solo lectura.' : '',
      schema.writeOnly === true ? 'Solo se escribe: no vuelve en las respuestas.' : '',
      flags.recursive ? `Tiene la misma forma que \`${name ?? ''}\`, que ya aparece más arriba.` : '',
      flags.truncated ? 'Tiene más niveles: pide un `depth` mayor para verlos.' : '',
      flags.open ? 'Admite otros campos.' : ''
    ]
      .filter(text => text !== '')
      .join(' ');
  };

  const typeText = (schema: Schema, name: string | undefined): string => {
    const label = typeLabel(schema, name);
    const parts = [label];
    if (name && !label.includes(name)) parts.push(name);
    const format = asText(schema.format);
    if (format) parts.push(format);
    if (typesOf(schema).nullable) parts.push('o null');
    return parts.join(', ');
  };

  interface Walk {
    stack: readonly string[];
    level: number;
    depth: number;
  }

  /** Las líneas de lo que un esquema lleva adentro: sus campos o sus formas posibles. */
  const childLines = (input: unknown, walk: Walk): { lines: string[]; flags: { recursive?: boolean; truncated?: boolean; open?: boolean } } => {
    const { schema: raw, name } = deref(input);
    const schema = mergeAllOf(raw);
    if (name && walk.stack.includes(name)) return { lines: [], flags: { recursive: true } };
    const stack = name ? [...walk.stack, name] : walk.stack;
    const indent = '  '.repeat(walk.level);
    const inner: Walk = { stack, level: walk.level + 1, depth: walk.depth };

    const variantLines = (variants: unknown[], innerStack: readonly string[]): string[] =>
      variants.flatMap((variant, index) => {
        const resolved = deref(variant);
        const shape = mergeAllOf(resolved.schema);
        const children = childLines(variant, { ...inner, stack: innerStack });
        const facts = factsOf(shape, resolved.name, children.flags);
        const label = resolved.name ?? `Opción ${index + 1}`;
        return [`${indent}- Forma \`${label}\` (${typeLabel(shape, resolved.name)})${facts ? `: ${facts}` : ''}`, ...children.lines];
      });

    const variants = variantsOf(schema);
    if (variants) {
      if (walk.level >= walk.depth) return { lines: [], flags: { truncated: true } };
      return { lines: variantLines(variants, stack), flags: {} };
    }

    // Una lista muestra los campos de sus elementos.
    let shape = schema;
    let shapeStack = stack;
    if (schema.items !== undefined) {
      const item = deref(schema.items);
      if (item.name && stack.includes(item.name)) return { lines: [], flags: { recursive: true } };
      shape = mergeAllOf(item.schema);
      if (item.name) shapeStack = [...stack, item.name];
      const itemVariants = variantsOf(shape);
      if (itemVariants) {
        if (walk.level >= walk.depth) return { lines: [], flags: { truncated: true } };
        return { lines: variantLines(itemVariants, shapeStack), flags: {} };
      }
    }

    const properties = Object.entries(asSchema(shape.properties));
    const extra = shape.additionalProperties;
    if (properties.length === 0 && !isObject(extra)) {
      const open = extra === true && (typesOf(shape).types.includes('object') || shape.properties !== undefined);
      return { lines: [], flags: open ? { open: true } : {} };
    }
    if (walk.level >= walk.depth) return { lines: [], flags: { truncated: true } };

    const required = new Set(asList(shape.required).map(String));
    const lineOf = (key: string, property: unknown, mark: string): string[] => {
      const resolved = deref(property);
      const merged = mergeAllOf(resolved.schema);
      const children = childLines(property, { ...inner, stack: shapeStack });
      const facts = factsOf(merged, resolved.name, children.flags);
      const described = Object.entries(asSchema(merged.enumDescriptions)).map(
        ([value, description]) => `${indent}  - \`${value}\`: ${String(description)}`
      );
      return [`${indent}- \`${key}\` (${typeText(merged, resolved.name)}${mark})${facts ? `: ${facts}` : ''}`, ...described, ...children.lines];
    };
    const lines = properties.flatMap(([key, property]) => lineOf(key, property, required.has(key) ? ', obligatorio' : ''));
    if (isObject(extra)) lines.push(...lineOf('{clave}', extra, ', una clave cualquiera'));
    return { lines, flags: extra === true ? { open: true } : {} };
  };

  const describe = (schema: ApiSchema, depth: number): string => {
    const resolved = deref(schema);
    const merged = mergeAllOf(resolved.schema);
    const children = childLines(schema, { stack: [], level: 0, depth: Math.max(1, depth) });
    const facts = factsOf(merged, resolved.name, children.flags);
    return [`Tipo: ${typeText(merged, resolved.name)}.${facts ? ` ${facts}` : ''}`, ...children.lines].join('\n');
  };

  const FORMAT_SAMPLES: Readonly<Record<string, string>> = {
    uuid: '7c1f0c9e-3b52-4a7e-9d43-2f6a1b8e5c10',
    'date-time': '2026-11-20T14:12:09Z',
    date: '2026-11-20',
    time: '14:12:09',
    email: 'ana@empresa.com',
    uri: 'https://empresa.com/recurso',
    url: 'https://empresa.com/recurso',
    binary: '(binario)'
  };

  const sampleOf = (input: unknown, mode: 'request' | 'response', stack: readonly string[], depth: number): unknown => {
    const { schema: raw, name } = deref(input);
    const schema = mergeAllOf(raw);
    if (Object.keys(schema).length === 0) return undefined;

    if (schema.example !== undefined) return schema.example;
    if (schema.default !== undefined) return schema.default;
    if (schema.const !== undefined) return schema.const;
    const [firstValue] = asList(schema.enum);
    if (firstValue !== undefined) return firstValue;

    if (name && stack.includes(name)) return undefined;
    const nextStack = name ? [...stack, name] : stack;

    const [firstVariant] = variantsOf(schema) ?? [];
    if (firstVariant !== undefined) return sampleOf(firstVariant, mode, nextStack, depth + 1);

    const { types } = typesOf(schema);
    if (types.includes('array') || schema.items !== undefined) {
      if (depth >= MAX_SAMPLE_DEPTH) return [];
      const item = sampleOf(schema.items, mode, nextStack, depth + 1);
      return item === undefined ? [] : [item];
    }
    if (types.includes('object') || schema.properties !== undefined || schema.additionalProperties !== undefined) {
      if (depth >= MAX_SAMPLE_DEPTH) return {};
      const required = new Set(asList(schema.required).map(String));
      const entries = Object.entries(asSchema(schema.properties)).filter(([, property]) => {
        const resolved = deref(property).schema;
        return mode === 'request' ? resolved.readOnly !== true : resolved.writeOnly !== true;
      });
      const chosen = mode === 'request' && required.size > 0 ? entries.filter(([key]) => required.has(key)) : entries;
      const result: Record<string, unknown> = {};
      for (const [key, property] of chosen) {
        const value = sampleOf(property, mode, nextStack, depth + 1);
        if (value !== undefined) result[key] = value;
      }
      if (chosen.length === 0 && isObject(schema.additionalProperties)) {
        const value = sampleOf(schema.additionalProperties, mode, nextStack, depth + 1);
        if (value !== undefined) result.clave = value;
      }
      return result;
    }
    if (types.includes('string')) return FORMAT_SAMPLES[asText(schema.format) ?? ''] ?? 'string';
    if (types.includes('integer') || types.includes('number')) return typeof schema.minimum === 'number' ? schema.minimum : 1;
    if (types.includes('boolean')) return true;
    return undefined;
  };

  return {
    describe,
    sample: (schema, mode) => sampleOf(schema, mode, [], 0)
  };
};

// ── El ejemplo de `curl` ────────────────────────────────────────────────────

/** La llave de muestra: tiene la forma de una llave y el secreto tapado. */
export const SAMPLE_KEY = 'olb_live_XXXXXXXXXXXXXXXXXXXX';

const quote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`;

export interface CurlInput {
  method: string;
  url: string;
  /** Qué va en `Authorization`, si la operación lleva. */
  token: 'key' | 'session' | null;
  headers: readonly { name: string; value: string }[];
  body: { contentType: string; value: unknown } | null;
}

export const buildCurl = ({ method, url, token, headers, body }: CurlInput): string => {
  const lines = [`curl${method === 'GET' ? '' : ` -X ${method}`} ${quote(url)}`];
  if (token) lines.push(`-H ${quote(`Authorization: Bearer ${token === 'key' ? SAMPLE_KEY : '<sesión de la persona>'}`)}`);
  for (const header of headers) lines.push(`-H ${quote(`${header.name}: ${header.value}`)}`);
  if (body) {
    const fields = isObject(body.value) ? Object.entries(body.value) : [];
    if (body.contentType === 'multipart/form-data') {
      for (const [key, field] of fields) lines.push(`-F ${quote(field === '(binario)' ? `${key}=@archivo` : `${key}=${scalar(field)}`)}`);
    } else if (body.contentType === 'application/x-www-form-urlencoded') {
      for (const [key, field] of fields) lines.push(`--data-urlencode ${quote(`${key}=${scalar(field)}`)}`);
    } else if (body.contentType.includes('json')) {
      lines.push(`-H ${quote(`Content-Type: ${body.contentType}`)}`);
      lines.push(`-d ${quote(JSON.stringify(body.value, null, 2))}`);
    } else {
      lines.push(`--data-binary ${quote('@cuerpo')}`);
    }
  }
  return lines.join(' \\\n  ');
};
