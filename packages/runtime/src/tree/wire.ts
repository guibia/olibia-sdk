import { sanitizeJson, type JsonValue, type NodeProps } from '@olibia-internal/protocol';
import { NODE_SPECS, type NodeSpec } from '../client/catalog.generated';

// ── De las propiedades de React a lo que viaja ──────────────────────────────
//
// Del árbol solo sale JSON. Las funciones no viajan: de cada una queda el
// nombre del evento, y la función vigente se guarda acá para cuando Olibia
// avise que ese evento ocurrió.

export type NodeEventFunction = (payload: JsonValue | undefined) => unknown;

export interface WireNode {
  props: NodeProps;
  /** Los eventos que el nodo escucha, en orden alfabético. */
  events: string[];
  handlers: Map<string, NodeEventFunction>;
}

/** Avisa a quien programa de una propiedad que no pudo viajar. */
export type WireReport = (message: string) => void;

const EVENT_NAME = /^on[A-Z][A-Za-z0-9]*$/;
const MAX_EVENT_NAME_LENGTH = 40;
const MAX_EVENTS_PER_NODE = 16;

const specs: Readonly<Record<string, NodeSpec>> = NODE_SPECS;

/** Lo que el catálogo dice de un tipo de nodo, si lo conoce. */
export const specOf = (type: string): NodeSpec | undefined =>
  Object.prototype.hasOwnProperty.call(specs, type) ? specs[type] : undefined;

/** Si el texto hijo de este tipo pasa a una propiedad (y entonces no crea nodos). */
export const textPropOf = (type: string): string | null => specOf(type)?.textProp ?? null;

export const isTextChild = (value: unknown): value is string | number =>
  typeof value === 'string' || typeof value === 'number';

export const wireOf = (type: string, props: Readonly<Record<string, unknown>>, report: WireReport): WireNode => {
  const spec = specOf(type);
  const out: NodeProps = {};
  const handlers = new Map<string, NodeEventFunction>();

  for (const [name, value] of Object.entries(props)) {
    if (name === 'key' || name === 'ref') continue;
    if (name === 'children') {
      // El texto hijo pasa a la propiedad que el catálogo espera.
      const textProp = spec?.textProp;
      if (textProp && isTextChild(value) && props[textProp] === undefined) out[textProp] = String(value);
      continue;
    }
    // `null` y `undefined` son «sin valor»: la propiedad no viaja.
    if (value === undefined || value === null) continue;
    if (typeof value === 'function') {
      if (EVENT_NAME.test(name) && name.length <= MAX_EVENT_NAME_LENGTH && handlers.size < MAX_EVENTS_PER_NODE) {
        handlers.set(name, value as NodeEventFunction);
      } else {
        report(`La propiedad \`${name}\` de \`${type}\` es una función y no es un evento: no viaja.`);
      }
      continue;
    }
    const clean = sanitizeJson(value);
    if (clean === undefined) {
      report(`La propiedad \`${name}\` de \`${type}\` no es JSON (o pasa un tope): no viaja.`);
      continue;
    }
    out[spec?.renames[name] ?? name] = clean;
  }

  return { props: out, events: [...handlers.keys()].sort(), handlers };
};

/** Si dos valores JSON son iguales, por contenido. */
export const jsonEqual = (a: JsonValue | undefined, b: JsonValue | undefined): boolean => {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || a === undefined || b === undefined) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => jsonEqual(item, b[index]));
  }
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every(key => Object.prototype.hasOwnProperty.call(b, key) && jsonEqual(a[key], b[key]));
};

export interface PropsDiff {
  set: NodeProps;
  unset: string[];
  /** La lista nueva de eventos, o `null` si no cambió. */
  events: string[] | null;
}

/** Lo que cambió entre dos estados de un nodo, o `null` si no cambió nada que viaje. */
export const diffOf = (
  before: { props: NodeProps; events: readonly string[] },
  after: { props: NodeProps; events: readonly string[] }
): PropsDiff | null => {
  const set: NodeProps = {};
  const unset: string[] = [];
  for (const [key, value] of Object.entries(after.props)) {
    if (!jsonEqual(before.props[key], value)) set[key] = value;
  }
  for (const key of Object.keys(before.props)) {
    if (!Object.prototype.hasOwnProperty.call(after.props, key)) unset.push(key);
  }
  const sameEvents =
    before.events.length === after.events.length && before.events.every((name, index) => name === after.events[index]);
  if (Object.keys(set).length === 0 && unset.length === 0 && sameEvents) return null;
  return { set, unset, events: sameEvents ? null : [...after.events] };
};
