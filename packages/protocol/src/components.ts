import type { AggregateSpec, RecordValues, RecordsQuerySpec } from './payloads';
import type { JsonValue } from './sanitize';

// ── Lo que el árbol lleva además del catálogo ───────────────────────────────
//
// El catálogo de componentes describe cada nodo (tipo, propiedades, eventos).
// Acá van las pocas convenciones que el árbol necesita y el catálogo no puede
// decir: las ranuras con nombre, los datos de una tabla, una lista o una
// gráfica, y la carga de cada evento. Las comparten el runtime y el anfitrión.

/**
 * Tipo de nodo reservado. Agrupa los hijos que van a una ranura con nombre
 * (las `actions` de una sección): el árbol solo tiene una lista de hijos por
 * nodo, así que la ranura viaja como un hijo más, con `{ name }`.
 */
export const SLOT_NODE_TYPE = '#slot';

export interface SlotNodeProps {
  /** El nombre de la ranura en el catálogo, como `actions`. */
  name: string;
}

/**
 * Una consulta que corre Olibia. Viaja en la propiedad `query` de `table`,
 * `list` (registros) o `chart` (agregado): las filas nunca cruzan a la app.
 */
export type HostQuery =
  | { $query: 'records'; spec: RecordsQuerySpec }
  | { $query: 'aggregate'; spec: AggregateSpec };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Si el valor tiene la forma de una consulta que corre Olibia (no valida el `spec`). */
export const isHostQuery = (value: unknown): value is HostQuery =>
  isObject(value) &&
  (value.$query === 'records' || value.$query === 'aggregate') &&
  isObject(value.spec) &&
  typeof value.spec.object === 'string';

/** Una fila literal (propiedad `rows` de `table` y `list`): un `id` y sus campos. */
export interface LiteralRow {
  id: string;
  [field: string]: JsonValue;
}

/** Un punto literal (propiedad `points` de `chart`). */
export interface LiteralPoint {
  key?: string;
  label: string;
  value: number;
}

/** La carga (`payload`) de `event.dispatch`, según el nombre del evento. */
export interface NodeEventPayloads {
  onClick: undefined;
  /** El `id` de la fila y solo las columnas declaradas. */
  onRowClick: { id: string; values: RecordValues };
  /** Los valores del formulario, por la `key` de cada campo. */
  onSubmit: { values: RecordValues };
  /** El valor nuevo de un campo. */
  onChange: { value: JsonValue };
}

export type NodeEventName = keyof NodeEventPayloads;

/** El `root` de un `root.error` que no es de ninguna raíz (un error de carga). */
export const NO_ROOT = '';
