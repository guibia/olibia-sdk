import type { Destination } from '@olibia-internal/protocol';
import type { PageSlug, RecordTabId } from '../shared/extensions';
import type { AggregateQuery, RecordsQuery, ValueFormat, ValueRef, ValueTemplate } from './components.generated';
import type { AggregateInput, RecordsQueryInput } from './data';

// Lo que no necesita al runtime: arma valores y nada más. Funciona igual
// dentro de Olibia que en una prueba.

/**
 * Una consulta de registros que corre Olibia. Va en la propiedad `query` de
 * `Table` o `List`: las filas se pintan sin pasar por el código de la app.
 */
export const recordsQuery = (spec: RecordsQueryInput): RecordsQuery => ({ $query: 'records', spec });

/** Un agregado que corre Olibia. Va en la propiedad `query` de `Chart`. */
export const aggregateQuery = (spec: AggregateInput): AggregateQuery => ({ $query: 'aggregate', spec });

/**
 * El valor de un campo de la fila que se está pintando. Para los textos de
 * `List` cuando las filas las trae Olibia.
 */
export const row = (field: string, options: { format?: ValueFormat; fallback?: string } = {}): ValueRef => ({
  $ref: `row.${field}`,
  ...(options.format ? { format: options.format } : {}),
  ...(options.fallback !== undefined ? { fallback: options.fallback } : {})
});

/** Un texto con huecos que completa Olibia, como `{{row.name}} · {{row.city}}`. */
export const template = (text: string): ValueTemplate => ({ $tpl: text });

/** Los destinos a los que una app puede llevar a la persona. */
export const Destinations = {
  /** La ficha de un registro y, si se indica, una de sus pestañas. */
  record: (target: { object: string; recordId: string }, options: { tab?: RecordTabId } = {}): Destination => ({
    kind: 'record',
    object: target.object,
    recordId: target.recordId,
    ...(options.tab ? { tab: options.tab } : {})
  }),
  /** Una página de esta app, por su slug (el nombre de su carpeta). */
  appPage: (slug: PageSlug): Destination => ({ kind: 'appPage', slug }),
  /** Los ajustes de esta app. */
  appSettings: (): Destination => ({ kind: 'appSettings' })
};
