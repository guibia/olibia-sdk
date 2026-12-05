import { LIMITS } from './limits';

// Deja pasar solo JSON. El clon estructurado de `postMessage` puede traer
// `Map`, `Date`, `Blob` o funciones: nada de eso cruza el puente. Las claves
// que tocan el prototipo se descartan.

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/** Marca interna: el valor no es JSON válido o pasa un tope. */
const INVALID = Symbol('invalid');

const isPlainObject = (value: object): value is Record<string, unknown> => {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const clean = (value: unknown, depth: number): JsonValue | typeof INVALID => {
  if (value === null) return null;
  switch (typeof value) {
    case 'string':
      return value.length > LIMITS.stringLength ? INVALID : value;
    case 'boolean':
      return value;
    case 'number':
      return Number.isFinite(value) ? value : INVALID;
    case 'object':
      break;
    default:
      return INVALID;
  }
  if (depth >= LIMITS.valueDepth) return INVALID;
  if (Array.isArray(value)) {
    if (value.length > LIMITS.valueEntries) return INVALID;
    const out: JsonValue[] = [];
    for (const item of value) {
      const cleaned = clean(item, depth + 1);
      if (cleaned === INVALID) return INVALID;
      out.push(cleaned);
    }
    return out;
  }
  if (!isPlainObject(value)) return INVALID;
  const keys = Object.keys(value);
  if (keys.length > LIMITS.valueEntries) return INVALID;
  const out: { [key: string]: JsonValue } = {};
  for (const key of keys) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    const item = value[key];
    // `undefined` no existe en JSON: la clave simplemente no viaja.
    if (item === undefined) continue;
    const cleaned = clean(item, depth + 1);
    if (cleaned === INVALID) return INVALID;
    out[key] = cleaned;
  }
  return out;
};

/**
 * Una copia del valor que solo contiene JSON, o `undefined` si trae algo que
 * no lo es (una función, una fecha, un número no finito) o pasa un tope.
 */
export const sanitizeJson = (value: unknown): JsonValue | undefined => {
  const cleaned = clean(value, 0);
  return cleaned === INVALID ? undefined : cleaned;
};

/** Lo mismo, pero exige un objeto: es la forma de las propiedades y las cargas. */
export const sanitizeRecord = (value: unknown): Record<string, JsonValue> | undefined => {
  const cleaned = sanitizeJson(value);
  return typeof cleaned === 'object' && cleaned !== null && !Array.isArray(cleaned)
    ? cleaned
    : undefined;
};
