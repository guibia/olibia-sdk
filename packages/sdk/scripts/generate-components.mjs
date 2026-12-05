#!/usr/bin/env node
// Genera los componentes tipados del SDK a partir del catálogo.
//
// Lee `catalog/native-app-manifest.json` (el catálogo de las apps nativas,
// sincronizado desde olibia-web) y `catalog/sdk-primitives.json` (lo que el
// SDK le agrega) y escribe tres archivos:
//
//   packages/runtime/src/client/components.generated.ts
//     Solo tipos: las propiedades de cada componente (sacadas de su JSON
//     Schema), los eventos como funciones y las ranuras como hijos.
//   packages/runtime/src/client/catalog.generated.ts
//     La huella del catálogo y la tabla que usa el runtime para armar cada
//     nodo.
//   packages/sdk/components.json
//     El mismo catálogo como datos. Lo leen el CLI, el sitio y el
//     MCP Olibia: Creador de Apps.
//     Sus `limits` son los topes del protocolo (`packages/protocol/src/limits.ts`):
//     los que hace cumplir Olibia sobre una app del SDK.
//
// Uso:
//   node scripts/generate-components.mjs           escribe los archivos
//   node scripts/generate-components.mjs --check   falla si están viejos

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

const SOURCES = {
  catalog: join(repoRoot, 'catalog/native-app-manifest.json'),
  primitives: join(repoRoot, 'catalog/sdk-primitives.json'),
  limits: join(repoRoot, 'packages/protocol/src/limits.ts')
};

export const OUTPUTS = {
  types: join(repoRoot, 'packages/runtime/src/client/components.generated.ts'),
  catalog: join(repoRoot, 'packages/runtime/src/client/catalog.generated.ts'),
  json: join(repoRoot, 'packages/sdk/components.json')
};

/** Tipo de nodo reservado para las ranuras con nombre. Igual a `SLOT_NODE_TYPE` del protocolo. */
const SLOT_NODE_TYPE = '#slot';

/** La misma huella que escribe `scripts/sync-catalog.mjs`: no depende del formato del archivo. */
const hashOf = text =>
  createHash('sha256')
    .update(JSON.stringify(JSON.parse(text)))
    .digest('hex');

// ── JSON Schema a TypeScript ────────────────────────────────────────────────

const REF_PREFIX = '#/$defs/';
const META_KEYS = new Set(['$schema', '$defs', 'description', 'x-ts']);

const isRef = schema =>
  typeof schema === 'object' &&
  schema !== null &&
  typeof schema.$ref === 'string' &&
  schema.$ref.startsWith(REF_PREFIX);

const refName = schema => schema.$ref.slice(REF_PREFIX.length);

/** Sigue las referencias hasta llegar a un esquema con contenido. */
const derefOf = (schema, defs) => {
  let current = schema;
  const seen = new Set();
  while (isRef(current)) {
    const name = refName(current);
    if (seen.has(name) || !defs[name]) throw new Error(`referencia sin destino: ${name}`);
    seen.add(name);
    current = defs[name];
  }
  return current;
};

/**
 * La forma canónica de un esquema: con las referencias resueltas y las claves
 * en orden. Una referencia a una definición que ya se está recorriendo queda
 * como una marca de recursión, para que dos esquemas iguales den la misma
 * forma aunque sus definiciones se llamen distinto.
 */
const canonOf = (schema, defs, stack = []) => {
  if (schema === true) return {};
  if (isRef(schema)) {
    const name = refName(schema);
    const at = stack.indexOf(name);
    if (at !== -1) return { $rec: stack.length - at };
    if (!defs[name]) throw new Error(`referencia sin destino: ${name}`);
    return canonOf(defs[name], defs, [...stack, name]);
  }
  const out = {};
  for (const key of Object.keys(schema).sort()) {
    if (META_KEYS.has(key)) continue;
    const value = schema[key];
    if (key === 'properties') {
      out.properties = Object.fromEntries(
        Object.keys(value)
          .sort()
          .map(name => [name, canonOf(value[name], defs, stack)])
      );
    } else if (key === 'anyOf') {
      out.anyOf = value.map(item => canonOf(item, defs, stack));
    } else if (
      (key === 'items' || key === 'additionalProperties' || key === 'propertyNames') &&
      typeof value === 'object' &&
      value !== null
    ) {
      out[key] = canonOf(value, defs, stack);
    } else {
      out[key] = value;
    }
  }
  return out;
};

const keyOf = (schema, defs) => JSON.stringify(canonOf(schema, defs));

/** Los nombres de las definiciones que un esquema nombra directamente. */
const refsIn = schema => {
  const found = [];
  const visit = value => {
    if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (typeof value === 'object' && value !== null) {
      if (isRef(value)) found.push(refName(value));
      else Object.values(value).forEach(visit);
    }
  };
  visit(schema);
  return found;
};

/** Si una definición se nombra a sí misma, directa o indirectamente. */
const reachesItself = (name, defs) => {
  const seen = new Set();
  const pending = refsIn(defs[name] ?? {});
  while (pending.length > 0) {
    const next = pending.pop();
    if (next === name) return true;
    if (seen.has(next)) continue;
    seen.add(next);
    pending.push(...refsIn(defs[next] ?? {}));
  }
  return false;
};

const literalOf = value =>
  typeof value === 'string' ? `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : String(value);

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const propKeyOf = name => (IDENTIFIER.test(name) ? name : literalOf(name));

const PRIMITIVE_TYPES = {
  string: 'string',
  number: 'number',
  integer: 'number',
  boolean: 'boolean',
  null: 'null'
};

const unionOf = parts => [...new Set(parts)].join(' | ');

const wrapForArray = type => (type.includes(' | ') || type.includes('=>') ? `(${type})` : type);

/** Lo que el esquema dice además del tipo, en palabras. */
const constraintsOf = schema => {
  const notes = [];
  if (typeof schema.description === 'string') notes.push(schema.description);
  const length = (min, max, unit, units) => {
    if (min !== undefined && max !== undefined) notes.push(`Entre ${min} y ${max} ${units}.`);
    else if (min !== undefined) notes.push(`Mínimo ${min} ${min === 1 ? unit : units}.`);
    else if (max !== undefined) notes.push(`Máximo ${max} ${max === 1 ? unit : units}.`);
  };
  length(schema.minLength, schema.maxLength, 'carácter', 'caracteres');
  length(schema.minItems, schema.maxItems, 'elemento', 'elementos');
  if (schema.minimum !== undefined && schema.maximum !== undefined) {
    notes.push(`Entre ${schema.minimum} y ${schema.maximum}.`);
  } else if (schema.minimum !== undefined) {
    notes.push(`Mínimo ${schema.minimum}.`);
  } else if (schema.maximum !== undefined) {
    notes.push(`Máximo ${schema.maximum}.`);
  }
  if (schema.exclusiveMinimum !== undefined) notes.push(`Mayor que ${schema.exclusiveMinimum}.`);
  if (schema.pattern !== undefined) notes.push(`Patrón: \`${schema.pattern}\`.`);
  return notes;
};

const docBlock = (lines, indent) => {
  const clean = lines.filter(line => line !== undefined && line !== null);
  if (clean.length === 0) return '';
  if (clean.length === 1) return `${indent}/** ${clean[0]} */\n`;
  return `${indent}/**\n${clean.map(line => `${indent} * ${line}`.trimEnd()).join('\n')}\n${indent} */\n`;
};

/**
 * Convierte esquemas a tipos. `named` lleva los tipos con nombre propio (por
 * su forma canónica); `aliases` junta los tipos recursivos que no lo tienen.
 */
const createConverter = named => {
  const aliases = [];

  const tsOf = (schema, ctx) => {
    if (schema === true) return 'JsonValue';
    if (typeof schema['x-ts'] === 'string') return schema['x-ts'];

    const key = keyOf(schema, ctx.defs);
    if (key !== ctx.skip && named.has(key)) return named.get(key);

    if (isRef(schema)) {
      const name = refName(schema);
      const target = ctx.defs[name];
      const recursive = reachesItself(name, ctx.defs);
      if (recursive && key !== ctx.skip) {
        // Un tipo que se nombra a sí mismo necesita un alias.
        const alias = `CatalogValue${aliases.length + 1}`;
        named.set(key, alias);
        aliases.push({ name: alias, type: tsOf(target, { ...ctx, skip: undefined }) });
        return alias;
      }
      return tsOf(target, ctx.skip === key ? ctx : { ...ctx, skip: undefined });
    }

    if (Array.isArray(schema.anyOf)) {
      return unionOf(schema.anyOf.map(item => tsOf(item, { ...ctx, skip: undefined })));
    }
    if (schema.const !== undefined) return literalOf(schema.const);
    if (Array.isArray(schema.enum)) return unionOf(schema.enum.map(literalOf));
    if (Array.isArray(schema.type)) return unionOf(schema.type.map(type => PRIMITIVE_TYPES[type]));

    switch (schema.type) {
      case 'string':
      case 'number':
      case 'integer':
      case 'boolean':
      case 'null':
        return PRIMITIVE_TYPES[schema.type];
      case 'array':
        return `${wrapForArray(schema.items ? tsOf(schema.items, { ...ctx, skip: undefined }) : 'JsonValue')}[]`;
      case 'object':
        return objectOf(schema, ctx);
      default:
        // Un esquema sin tipo acepta cualquier valor JSON.
        return 'JsonValue';
    }
  };

  const objectOf = (schema, ctx) => {
    const inner = { ...ctx, skip: undefined };
    const required = new Set(schema.required ?? []);
    const fields = Object.entries(schema.properties ?? {}).map(
      ([name, value]) => `${propKeyOf(name)}${required.has(name) ? '' : '?'}: ${tsOf(value, inner)}`
    );
    if (typeof schema.additionalProperties === 'object' && schema.additionalProperties !== null) {
      fields.push(`[key: string]: ${tsOf(schema.additionalProperties, inner)}`);
    }
    return fields.length === 0 ? 'Record<string, never>' : `{ ${fields.join('; ')} }`;
  };

  return { tsOf, aliases };
};

// ── El catálogo ─────────────────────────────────────────────────────────────

const pascalOf = type => type.charAt(0).toUpperCase() + type.slice(1);

const singularOf = name => (name.endsWith('s') ? name.slice(0, -1) : name);

const DATA_KINDS = {
  'crm.records': {
    queryType: 'RecordsQuery',
    literalProp: 'rows',
    literalType: 'LiteralRow[]',
    queryDoc: 'Una consulta que corre Olibia, armada con `recordsQuery(...)`. Las filas no pasan por la app.',
    literalDoc: 'Filas que pone la app. Cada una lleva su `id`. Hasta 500.',
    wireQuery: {
      description: 'Una consulta de registros que corre Olibia (`recordsQuery`).',
      type: 'object',
      properties: { $query: { type: 'string', const: 'records' }, spec: { type: 'object' } },
      required: ['$query', 'spec'],
      additionalProperties: false
    },
    wireLiteral: {
      description: 'Filas literales, en vez de una consulta.',
      type: 'array',
      maxItems: 500,
      items: { type: 'object', properties: { id: { type: 'string', minLength: 1 } }, required: ['id'] }
    }
  },
  'crm.series': {
    queryType: 'AggregateQuery',
    literalProp: 'points',
    literalType: 'LiteralPoint[]',
    queryDoc: 'Un agregado que corre Olibia, armado con `aggregateQuery(...)`.',
    literalDoc: 'Puntos que pone la app. Hasta 500.',
    wireQuery: {
      description: 'Un agregado que corre Olibia (`aggregateQuery`).',
      type: 'object',
      properties: { $query: { type: 'string', const: 'aggregate' }, spec: { type: 'object' } },
      required: ['$query', 'spec'],
      additionalProperties: false
    },
    wireLiteral: {
      description: 'Puntos literales, en vez de un agregado.',
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: { key: { type: 'string' }, label: { type: 'string' }, value: { type: 'number' } },
        required: ['label', 'value'],
        additionalProperties: false
      }
    }
  }
};

const acceptsOf = slot => (slot.accepts === '*' ? 'cualquier componente' : slot.accepts.join(', '));

/** Une el catálogo con lo que agrega el SDK: una entrada por tipo de nodo. */
const mergeCatalog = (catalog, primitives) => {
  const entries = [
    ...catalog.components.map(component => ({ ...component, source: 'catalog' })),
    ...primitives.components.map(component => ({ ...component, source: 'sdk' }))
  ];
  return entries.map(component => {
    const { type } = component;
    const name = primitives.names[type];
    if (!name) throw new Error(`falta el nombre del componente \`${type}\` en sdk-primitives.json`);

    const defs = component.props.$defs ?? {};
    const properties = { ...(component.props.properties ?? {}) };
    const required = new Set(component.props.required ?? []);

    const extension = primitives.extends[type];
    if (extension) {
      Object.assign(properties, extension.properties ?? {});
      for (const key of extension.optional ?? []) required.delete(key);
    }

    // Las propiedades que apuntan a una consulta: en el SDK son la consulta
    // misma o los datos literales.
    const data = [];
    for (const [prop, kinds] of Object.entries(component.queryProps ?? {})) {
      const kind = DATA_KINDS[kinds[0]];
      if (!kind) throw new Error(`tipo de consulta desconocido en \`${type}\`: ${kinds[0]}`);
      delete properties[prop];
      required.delete(prop);
      data.push({ prop, kind });
    }

    const renames = primitives.renames[type] ?? {};
    const textProp = primitives.textProps[type] ?? null;
    if (textProp && !properties[textProp]) {
      throw new Error(`\`${type}\` no tiene la propiedad de texto \`${textProp}\``);
    }

    return {
      type,
      name,
      source: component.source,
      category: component.category,
      summary: component.summary,
      useWhen: component.useWhen,
      avoid: component.avoid,
      placements: component.placements,
      events: component.events,
      slots: component.slots,
      defaults: component.defaults,
      provides: component.provides,
      textProp,
      renames,
      defs,
      properties,
      required: [...required],
      data
    };
  });
};

/** Las propiedades tal como viajan en el árbol, como JSON Schema. */
const wireSchemaOf = entry => {
  const properties = { ...entry.properties };
  for (const { prop, kind } of entry.data) {
    properties[prop] = kind.wireQuery;
    properties[kind.literalProp] = kind.wireLiteral;
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties,
    ...(entry.required.length > 0 ? { required: entry.required } : {}),
    additionalProperties: false,
    ...(Object.keys(entry.defs).length > 0 ? { $defs: entry.defs } : {})
  };
};

// ── El archivo de tipos ─────────────────────────────────────────────────────

const HEADER = `// ─────────────────────────────────────────────────────────────────────────────
// ARCHIVO GENERADO. NO LO EDITES A MANO.
//
// Lo escribe \`packages/sdk/scripts/generate-components.mjs\` a partir de
// \`catalog/native-app-manifest.json\` (el catálogo de las apps nativas de
// olibia-web) y \`catalog/sdk-primitives.json\` (lo que agrega el SDK).
// Para regenerarlo: \`corepack pnpm --filter olibia generate\`.
// ─────────────────────────────────────────────────────────────────────────────
`;

const anchorsOf = catalog => {
  const propsOf = type => {
    const component = catalog.components.find(item => item.type === type);
    if (!component) throw new Error(`el catálogo no tiene el componente \`${type}\``);
    return component.props;
  };
  const text = propsOf('text');
  const textValue = derefOf(text.properties.content, text.$defs ?? {});
  if (!Array.isArray(textValue.anyOf) || textValue.anyOf.length !== 3) {
    throw new Error('la forma de un texto del catálogo cambió: revisa el generador');
  }
  const textDefs = text.$defs ?? {};
  const valueRef = derefOf(textValue.anyOf[1], textDefs);
  const valueTemplate = derefOf(textValue.anyOf[2], textDefs);
  const valueFormat = derefOf(valueRef.properties.format, textDefs);
  const progress = propsOf('progress');
  return [
    { name: 'ValueFormat', schema: valueFormat, defs: textDefs, doc: 'Cómo se muestra un valor.' },
    {
      name: 'ValueRef',
      schema: valueRef,
      defs: textDefs,
      doc: 'Una ruta que resuelve Olibia al pintar, como `row.name` en una lista. Se arma con `row(...)`.'
    },
    {
      name: 'ValueTemplate',
      schema: valueTemplate,
      defs: textDefs,
      doc: 'Un texto con huecos que resuelve Olibia, como `{{row.name}}`. Se arma con `template(...)`.'
    },
    { name: 'TextValue', schema: textValue, defs: textDefs, doc: 'Un texto: literal, una ruta o un texto con huecos.' },
    {
      name: 'DynamicValue',
      schema: progress.properties.value,
      defs: progress.$defs ?? {},
      doc: 'Un valor: literal, una ruta, un texto con huecos, una lista o un objeto de valores.'
    }
  ];
};

const buildTypes = ({ catalog, entries }) => {
  const named = new Map();
  const anchors = anchorsOf(catalog);
  for (const anchor of anchors) named.set(keyOf(anchor.schema, anchor.defs), anchor.name);
  const converter = createConverter(named);

  const out = [HEADER];
  out.push(
    "import type { ReactNode } from 'react';",
    'import type {',
    '  Destination,',
    '  HostQuery,',
    '  JsonValue,',
    '  LiteralPoint,',
    '  LiteralRow,',
    '  NodeEventName,',
    '  NodeEventPayloads',
    "} from '@olibia-internal/protocol';",
    ''
  );

  out.push('// ── Valores ─────────────────────────────────────────────────────────────────', '');
  for (const anchor of anchors) {
    const key = keyOf(anchor.schema, anchor.defs);
    const type = converter.tsOf(anchor.schema, { defs: anchor.defs, skip: key });
    out.push(`/** ${anchor.doc} */`);
    out.push(
      type.startsWith('{ ') && !type.includes(' | ')
        ? `export interface ${anchor.name} ${type.replace(/^\{ /, '{\n  ').replace(/; /g, ';\n  ').replace(/ \}$/, ';\n}')}`
        : `export type ${anchor.name} = ${type};`
    );
    out.push('');
  }

  const unionLines = values => values.map(value => `  | ${literalOf(value)}`).join('\n');
  out.push(
    '/** Los íconos del design system que una app puede nombrar. */',
    `export type IconName =\n${unionLines(catalog.appIcons)};`,
    '',
    '/** Los colores de un ícono de app. */',
    `export type IconColor =\n${unionLines(catalog.appIconColors)};`,
    '',
    '/** Los operadores de filtro: el vocabulario de las vistas de Olibia. */',
    `export type FilterOperator =\n${unionLines(catalog.filterOperators)};`,
    ''
  );

  out.push(
    '// ── Datos, eventos e hijos ──────────────────────────────────────────────────',
    '',
    '/** Una consulta de registros que corre Olibia. Se arma con `recordsQuery(...)`. */',
    "export type RecordsQuery = Extract<HostQuery, { $query: 'records' }>;",
    '',
    '/** Un agregado que corre Olibia. Se arma con `aggregateQuery(...)`. */',
    "export type AggregateQuery = Extract<HostQuery, { $query: 'aggregate' }>;",
    '',
    '/** Texto como hijo de un componente: pasa a la propiedad que el catálogo espera. */',
    'export type TextChildren = string | number | readonly (string | number | null | undefined | false)[];',
    '',
    '/** La función de un evento. Si devuelve una promesa, el control muestra la carga hasta que termina. */',
    'export type NodeEventHandler<E extends NodeEventName> = NodeEventPayloads[E] extends undefined',
    '  ? () => void | Promise<void>',
    '  : (event: NodeEventPayloads[E]) => void | Promise<void>;',
    ''
  );

  out.push('// ── Componentes ─────────────────────────────────────────────────────────────', '');

  const interfaces = [];
  for (const entry of entries) {
    const propsName = `${pascalOf(entry.type)}Props`;
    const ctx = { defs: entry.defs, skip: undefined };
    const required = new Set(entry.required);
    const sdkNameOf = wireName =>
      Object.entries(entry.renames).find(([, wire]) => wire === wireName)?.[0] ?? wireName;

    const extra = [];
    const lines = [];
    for (const [wireName, schema] of Object.entries(entry.properties)) {
      const resolved = isRef(schema) ? derefOf(schema, entry.defs) : schema;
      const notes = [
        ...(typeof schema.description === 'string' && schema !== resolved ? [schema.description] : []),
        ...constraintsOf(resolved)
      ];
      if (Object.prototype.hasOwnProperty.call(entry.defaults ?? {}, wireName)) {
        notes.push(`Por defecto: \`${JSON.stringify(entry.defaults[wireName])}\`.`);
      }
      const name = sdkNameOf(wireName);
      if (name !== wireName) notes.push(`En el árbol viaja como \`${wireName}\`.`);

      let type = converter.tsOf(schema, ctx);
      // Una lista de objetos sale con nombre propio, para poder tiparla afuera.
      const items = resolved.type === 'array' && resolved.items ? derefOf(resolved.items, entry.defs) : null;
      if (items && items.type === 'object' && !named.has(keyOf(items, entry.defs))) {
        const itemName = `${pascalOf(entry.type)}${pascalOf(singularOf(wireName))}`;
        const itemRequired = new Set(items.required ?? []);
        const itemLines = Object.entries(items.properties ?? {}).map(([itemProp, itemSchema]) => {
          const itemResolved = isRef(itemSchema) ? derefOf(itemSchema, entry.defs) : itemSchema;
          return `${docBlock(constraintsOf(itemResolved), '  ')}  ${propKeyOf(itemProp)}${
            itemRequired.has(itemProp) ? '' : '?'
          }: ${converter.tsOf(itemSchema, ctx)};`;
        });
        extra.push(
          `/** Un elemento de \`${wireName}\` en \`${entry.name}\`. */\nexport interface ${itemName} {\n${itemLines.join('\n')}\n}\n`
        );
        type = `${itemName}[]`;
      }

      const isText = wireName === entry.textProp;
      if (isText) notes.push('También se puede pasar como texto hijo.');
      lines.push(
        `${docBlock(notes, '  ')}  ${propKeyOf(name)}${required.has(wireName) && !isText ? '' : '?'}: ${type};`
      );
    }

    for (const { prop, kind } of entry.data) {
      lines.push(`${docBlock([kind.queryDoc], '  ')}  ${prop}?: ${kind.queryType};`);
      lines.push(`${docBlock([kind.literalDoc], '  ')}  ${kind.literalProp}?: ${kind.literalType};`);
    }

    for (const event of entry.events) {
      lines.push(`${docBlock([`Evento \`${event}\`.`], '  ')}  ${event}?: NodeEventHandler<'${event}'>;`);
    }

    const slots = Object.entries(entry.slots ?? {});
    for (const [slot, definition] of slots) {
      const notes = [
        slot === 'children'
          ? `Los hijos. Acepta: ${acceptsOf(definition)}.`
          : `Ranura \`${slot}\`. Acepta: ${acceptsOf(definition)}.`
      ];
      if (definition.max) notes.push(`Máximo ${definition.max}.`);
      lines.push(`${docBlock(notes, '  ')}  ${slot}?: ReactNode;`);
    }
    if (entry.textProp && !slots.some(([slot]) => slot === 'children')) {
      lines.push(
        `${docBlock([`Texto hijo: pasa a \`${entry.textProp}\`.`], '  ')}  children?: TextChildren;`
      );
    }

    const doc = [
      `\`${entry.name}\` (nodo \`${entry.type}\`). ${entry.summary}`,
      '',
      `Cuándo usarlo: ${entry.useWhen}`,
      ...(entry.avoid ? [`Evitar: ${entry.avoid}`] : []),
      `Lugares: ${entry.placements.join(', ')}.`
    ];
    interfaces.push(
      `${extra.join('\n')}${extra.length > 0 ? '\n' : ''}${docBlock(doc, '')}export interface ${propsName} {\n${
        lines.length > 0 ? lines.join('\n') : '  // Sin propiedades.'
      }\n}\n`
    );
  }

  if (converter.aliases.length > 0) {
    for (const alias of converter.aliases) {
      out.push(`/** Un valor recursivo del catálogo. */`, `export type ${alias.name} = ${alias.type};`, '');
    }
  }
  out.push(interfaces.join('\n'));

  out.push(
    '/** Las propiedades de cada tipo de nodo. */',
    `export interface NodePropsByType {\n${entries
      .map(entry => `  ${propKeyOf(entry.type)}: ${pascalOf(entry.type)}Props;`)
      .join('\n')}\n}`,
    ''
  );

  return out.join('\n');
};

// ── La tabla que usa el runtime ─────────────────────────────────────────────

const buildCatalog = ({ catalog, entries, catalogHash }) => {
  const out = [HEADER];
  out.push(
    '/** La huella del catálogo con el que se generó este archivo. Viaja en `ready`. */',
    `export const CATALOG_HASH = '${catalogHash}';`,
    '',
    '/** La versión del esquema del catálogo. */',
    `export const CATALOG_SCHEMA_VERSION = ${catalog.schemaVersion};`,
    ''
  );
  out.push(
    '/** Lo que el runtime necesita saber de cada tipo de nodo para armarlo. */',
    'export interface NodeSpec {',
    '  /** El nombre del componente en `olibia/client`. */',
    '  readonly component: string;',
    "  readonly source: 'catalog' | 'sdk';",
    '  readonly events: readonly string[];',
    '  /** Las ranuras, en orden. `children` son los hijos directos. */',
    '  readonly slots: readonly string[];',
    '  /** La propiedad que recibe el texto hijo. */',
    '  readonly textProp: string | null;',
    '  /** Propiedades que cambian de nombre al viajar (del SDK al árbol). */',
    '  readonly renames: Readonly<Record<string, string>>;',
    '}',
    ''
  );
  const specLines = entries.map(entry => {
    const slots = Object.keys(entry.slots ?? {});
    return `  ${propKeyOf(entry.type)}: {\n    component: ${literalOf(entry.name)},\n    source: ${literalOf(
      entry.source
    )},\n    events: [${entry.events.map(literalOf).join(', ')}],\n    slots: [${slots
      .map(literalOf)
      .join(', ')}],\n    textProp: ${entry.textProp ? literalOf(entry.textProp) : 'null'},\n    renames: {${Object.entries(
      entry.renames
    )
      .map(([from, to]) => ` ${propKeyOf(from)}: ${literalOf(to)} `)
      .join(',')}}\n  }`;
  });
  out.push(`export const NODE_SPECS = {\n${specLines.join(',\n')}\n} as const satisfies Record<string, NodeSpec>;`, '');
  out.push('/** Los tipos de nodo que el SDK sabe armar. */', 'export type NodeType = keyof typeof NODE_SPECS;', '');
  return out.join('\n');
};

// ── El catálogo como datos ──────────────────────────────────────────────────

/**
 * Los topes que valen para una app del SDK: los del protocolo (`LIMITS`),
 * leídos de su fuente. El catálogo trae otros (`catalog.limits`: 300 nodos,
 * profundidad 6), pero son los de las apps que arma Oli en JSON, no los de
 * una app hecha con código.
 */
const readProtocolLimits = () => {
  // El módulo no importa nada: alcanza con quitarle los tipos y evaluarlo.
  const { code } = transformSync(readFileSync(SOURCES.limits, 'utf8'), { loader: 'ts', format: 'cjs' });
  const module = { exports: {} };
  runInNewContext(code, { module, exports: module.exports });
  const limits = module.exports.LIMITS;
  if (typeof limits !== 'object' || limits === null || Object.values(limits).some(value => typeof value !== 'number')) {
    throw new Error('`packages/protocol/src/limits.ts` no exporta `LIMITS` como un objeto de números.');
  }
  return { ...limits };
};

const buildJson = ({ catalog, primitives, entries, catalogHash, limits }) => {
  const data = {
    $comment:
      'Archivo generado por packages/sdk/scripts/generate-components.mjs. No lo edites a mano.',
    catalog: { sha256: catalogHash, schemaVersion: catalog.schemaVersion },
    slotNodeType: SLOT_NODE_TYPE,
    limits,
    rules: catalog.rules,
    designRules: catalog.designRules,
    icons: catalog.appIcons,
    iconColors: catalog.appIconColors,
    formats: catalog.formats,
    filterOperators: catalog.filterOperators,
    exports: primitives.exports,
    components: entries.map(entry => ({
      name: entry.name,
      type: entry.type,
      source: entry.source,
      category: entry.category,
      summary: entry.summary,
      useWhen: entry.useWhen,
      ...(entry.avoid ? { avoid: entry.avoid } : {}),
      placements: entry.placements,
      events: entry.events,
      slots: entry.slots,
      ...(entry.provides ? { provides: entry.provides } : {}),
      defaults: entry.defaults,
      textProp: entry.textProp,
      renames: entry.renames,
      props: wireSchemaOf(entry)
    }))
  };
  return `${JSON.stringify(data, null, 2)}\n`;
};

/** El contenido de cada archivo generado, por su ruta. */
export const generate = () => {
  const catalogText = readFileSync(SOURCES.catalog, 'utf8');
  const catalog = JSON.parse(catalogText);
  const primitives = JSON.parse(readFileSync(SOURCES.primitives, 'utf8'));
  const catalogHash = hashOf(catalogText);
  const entries = mergeCatalog(catalog, primitives);
  for (const [name, target] of Object.entries(primitives.exports)) {
    if (!entries.some(entry => entry.type === target.type)) {
      throw new Error(`\`${name}\` apunta a un tipo que no existe: ${target.type}`);
    }
  }
  const input = { catalog, primitives, entries, catalogHash, limits: readProtocolLimits() };
  return {
    [OUTPUTS.types]: buildTypes(input),
    [OUTPUTS.catalog]: buildCatalog(input),
    [OUTPUTS.json]: buildJson(input)
  };
};

/** Los archivos generados que no coinciden con lo que hay en disco. */
export const staleFiles = () =>
  Object.entries(generate())
    .filter(([path, content]) => !existsSync(path) || readFileSync(path, 'utf8') !== content)
    .map(([path]) => relative(repoRoot, path));

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  if (process.argv.includes('--check')) {
    const stale = staleFiles();
    if (stale.length > 0) {
      process.stderr.write(
        `generate-components: archivos viejos:\n${stale.map(path => `  ${path}`).join('\n')}\n` +
          'Corre `corepack pnpm --filter olibia generate`.\n'
      );
      process.exit(1);
    }
    process.stdout.write('generate-components: los archivos generados están al día\n');
  } else {
    const files = generate();
    for (const [path, content] of Object.entries(files)) {
      writeFileSync(path, content);
      process.stdout.write(`generate-components: ${relative(repoRoot, path)}\n`);
    }
  }
}
