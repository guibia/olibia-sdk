// Lee esquemas del contrato: resuelve `$ref`, arma el árbol que pinta la
// referencia y fabrica un ejemplo cuando el contrato no trae uno.

const MAX_TREE_DEPTH = 6;
const MAX_SAMPLE_DEPTH = 5;

/** Resuelve referencias locales (`#/components/...`) del documento. */
export function createResolver(document) {
  function lookup(ref) {
    if (!ref.startsWith('#/')) throw new Error(`Referencia externa no admitida: ${ref}`);
    let node = document;
    for (const part of ref.slice(2).split('/')) {
      node = node?.[part.replace(/~1/gu, '/').replace(/~0/gu, '~')];
    }
    if (node === undefined) throw new Error(`Referencia rota: ${ref}`);
    return node;
  }

  /**
   * Sigue un `$ref` hasta el valor. Las claves que acompañan al `$ref` (una
   * descripción propia) ganan sobre las del esquema referido.
   */
  function deref(node) {
    let current = node;
    let name;
    const overrides = {};
    const seen = new Set();
    while (current && typeof current === 'object' && typeof current.$ref === 'string') {
      if (seen.has(current.$ref)) throw new Error(`Referencia circular directa: ${current.$ref}`);
      seen.add(current.$ref);
      const { $ref, ...siblings } = current;
      // Gana la clave más cercana a quien refiere: no se pisa una ya anotada.
      for (const [key, sibling] of Object.entries(siblings)) if (!(key in overrides)) overrides[key] = sibling;
      name ??= $ref.split('/').pop();
      current = lookup($ref);
    }
    const value = current && typeof current === 'object' ? { ...current, ...overrides } : current;
    return { value, name };
  }

  return { deref };
}

const scalar = (value) => (typeof value === 'string' ? value : JSON.stringify(value));

/** Los tipos de un esquema sin `null`, y si admite `null`. */
function typesOf(schema) {
  const list = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  return { types: list.filter((type) => type !== 'null'), nullable: list.includes('null') };
}

/** Une las partes de un `allOf` en un solo esquema de objeto. */
function mergeAllOf(schema, deref) {
  if (!Array.isArray(schema.allOf)) return schema;
  const { allOf, ...rest } = schema;
  const merged = { ...rest, properties: { ...(rest.properties ?? {}) }, required: [...(rest.required ?? [])] };
  for (const part of allOf) {
    const resolved = mergeAllOf(deref(part).value ?? {}, deref);
    Object.assign(merged.properties, resolved.properties ?? {});
    merged.required.push(...(resolved.required ?? []));
    merged.type ??= resolved.type;
    merged.description ??= resolved.description;
    if (resolved.additionalProperties !== undefined) merged.additionalProperties ??= resolved.additionalProperties;
  }
  merged.type ??= 'object';
  return merged;
}

function constraintsOf(schema) {
  const list = [];
  if (schema.minimum !== undefined) list.push(`mínimo ${schema.minimum}`);
  if (schema.maximum !== undefined) list.push(`máximo ${schema.maximum}`);
  if (schema.minLength !== undefined) list.push(`al menos ${schema.minLength} caracteres`);
  if (schema.maxLength !== undefined) list.push(`hasta ${schema.maxLength} caracteres`);
  if (schema.minItems !== undefined) list.push(`al menos ${schema.minItems} elementos`);
  if (schema.maxItems !== undefined) list.push(`hasta ${schema.maxItems} elementos`);
  if (schema.minProperties !== undefined) list.push(`al menos ${schema.minProperties} claves`);
  if (schema.maxProperties !== undefined) list.push(`hasta ${schema.maxProperties} claves`);
  if (schema.pattern !== undefined) list.push(`patrón ${schema.pattern}`);
  return list;
}

/**
 * Arma el árbol de un esquema: nombre, tipo, si es obligatorio, descripción,
 * valores y sus hijos. Los ciclos se cortan y la profundidad tiene tope.
 */
export function createTreeBuilder({ deref, clean }) {
  function typeLabel(schema, name) {
    const { types } = typesOf(schema);
    if (Array.isArray(schema.oneOf) || Array.isArray(schema.anyOf)) return 'uno de';
    if (types.includes('array') || schema.items) {
      const item = schema.items ? deref(schema.items) : { value: {} };
      const inner = item.name ?? typeLabel(mergeAllOf(item.value ?? {}, deref));
      return `array de ${inner}`;
    }
    if (types.includes('object') || schema.properties || schema.additionalProperties) return 'object';
    if (types.length > 0) return types.join(' | ');
    if (schema.const !== undefined) return typeof schema.const;
    if (schema.enum) return 'string';
    return name ? 'object' : 'cualquiera';
  }

  function build(input, context) {
    const { stack, depth, where } = context;
    const { value: raw, name: refName } = deref(input ?? {});
    const schema = mergeAllOf(raw ?? {}, deref);
    const { nullable } = typesOf(schema);
    const node = { type: typeLabel(schema, refName) };

    if (refName) node.ref = refName;
    const description = clean(schema.description, where);
    if (description) node.description = description;
    if (schema.format) node.format = schema.format;
    if (nullable) node.nullable = true;
    if (schema.enum) node.enum = schema.enum.map(scalar);
    if (schema.const !== undefined) node.const = scalar(schema.const);
    if (schema.default !== undefined) node.default = scalar(schema.default);
    if (schema.readOnly) node.readOnly = true;
    if (schema.writeOnly) node.writeOnly = true;
    const constraints = constraintsOf(schema);
    if (constraints.length > 0) node.constraints = constraints;

    if (refName && stack.includes(refName)) {
      node.recursive = true;
      return node;
    }
    const nextStack = refName ? [...stack, refName] : stack;
    const child = (schemaNode) => build(schemaNode, { stack: nextStack, depth: depth + 1, where });

    const variants = schema.oneOf ?? schema.anyOf;
    if (Array.isArray(variants)) {
      if (depth >= MAX_TREE_DEPTH) node.truncated = true;
      else {
        node.variants = variants.map((variant, index) => {
          const built = child(variant);
          return { label: built.ref ?? `Opción ${index + 1}`, node: built };
        });
      }
      return node;
    }

    // Una lista muestra los campos de sus elementos.
    let shape = schema;
    let shapeStack = nextStack;
    if (schema.items) {
      const item = deref(schema.items);
      if (item.name && nextStack.includes(item.name)) {
        node.recursive = true;
        return node;
      }
      shape = mergeAllOf(item.value ?? {}, deref);
      if (item.name) shapeStack = [...nextStack, item.name];
      const itemVariants = shape.oneOf ?? shape.anyOf;
      if (Array.isArray(itemVariants) && depth < MAX_TREE_DEPTH) {
        node.variants = itemVariants.map((variant, index) => {
          const built = build(variant, { stack: shapeStack, depth: depth + 1, where });
          return { label: built.ref ?? `Opción ${index + 1}`, node: built };
        });
        return node;
      }
      if (!node.enum && shape.enum) node.enum = shape.enum.map(scalar);
    }

    const properties = Object.entries(shape.properties ?? {});
    const extra = shape.additionalProperties;
    if (properties.length === 0 && (extra === undefined || extra === true || extra === false)) {
      if (extra === true && (shape.type === 'object' || shape.properties)) node.open = true;
      return node;
    }
    if (depth >= MAX_TREE_DEPTH) {
      node.truncated = true;
      return node;
    }

    const required = new Set(shape.required ?? []);
    const grow = (schemaNode) => build(schemaNode, { stack: shapeStack, depth: depth + 1, where });
    node.children = properties.map(([name, property]) => {
      const built = grow(property);
      built.name = name;
      if (required.has(name)) built.required = true;
      return built;
    });
    if (extra && typeof extra === 'object') {
      const built = grow(extra);
      built.name = '{clave}';
      built.mapKey = true;
      node.children.push(built);
    } else if (extra === true) {
      node.open = true;
    }
    return node;
  }

  return (schema, where) => build(schema, { stack: [], depth: 0, where });
}

const FORMAT_SAMPLES = {
  uuid: '7c1f0c9e-3b52-4a7e-9d43-2f6a1b8e5c10',
  'date-time': '2026-11-20T14:12:09Z',
  date: '2026-11-20',
  time: '14:12:09',
  email: 'ana@empresa.com',
  uri: 'https://empresa.com/recurso',
  url: 'https://empresa.com/recurso',
  binary: '(binario)',
};

/**
 * Fabrica un ejemplo a partir de un esquema. `mode` decide qué entra: en un
 * pedido, lo obligatorio; en una respuesta, todo.
 */
export function createSampler({ deref }) {
  function sample(input, context) {
    const { stack, depth, mode } = context;
    const { value: raw, name } = deref(input ?? {});
    if (!raw || typeof raw !== 'object') return undefined;
    const schema = mergeAllOf(raw, deref);

    if (schema.example !== undefined) return schema.example;
    if (Array.isArray(schema.examples) && schema.examples.length > 0) return schema.examples[0];
    if (schema.default !== undefined) return schema.default;
    if (schema.const !== undefined) return schema.const;
    if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];

    if (name && stack.includes(name)) return undefined;
    const next = { stack: name ? [...stack, name] : stack, depth: depth + 1, mode };

    const variants = schema.oneOf ?? schema.anyOf;
    if (Array.isArray(variants) && variants.length > 0) return sample(variants[0], next);

    const { types } = typesOf(schema);
    if (types.includes('array') || schema.items) {
      if (depth >= MAX_SAMPLE_DEPTH) return [];
      const item = sample(schema.items ?? {}, next);
      return item === undefined ? [] : [item];
    }
    if (types.includes('object') || schema.properties || schema.additionalProperties) {
      if (depth >= MAX_SAMPLE_DEPTH) return {};
      const required = new Set(schema.required ?? []);
      const entries = Object.entries(schema.properties ?? {}).filter(([, property]) => {
        const resolved = deref(property).value ?? {};
        return mode === 'request' ? !resolved.readOnly : !resolved.writeOnly;
      });
      const chosen = mode === 'request' && required.size > 0 ? entries.filter(([key]) => required.has(key)) : entries;
      const result = {};
      for (const [key, property] of chosen) {
        const value = sample(property, next);
        if (value !== undefined) result[key] = value;
      }
      if (chosen.length === 0 && schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        const value = sample(schema.additionalProperties, next);
        if (value !== undefined) result.clave = value;
      }
      return result;
    }
    if (types.includes('string')) return FORMAT_SAMPLES[schema.format] ?? 'string';
    if (types.includes('integer')) return schema.minimum ?? 1;
    if (types.includes('number')) return schema.minimum ?? 1;
    if (types.includes('boolean')) return true;
    return undefined;
  }

  return (schema, mode) => sample(schema, { stack: [], depth: 0, mode });
}
