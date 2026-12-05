import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type {
  AggregateSpec,
  AppResponsePayloads,
  JsonValue,
  RecordRow,
  RecordValues,
  RecordsQuerySpec
} from '@olibia-internal/protocol';
import type { RuntimeCore } from '../core';
import { OlibiaError } from '../shared/errors';
import type { FilterOperator } from './components.generated';
import { useRootScope } from './context';

// ── Datos por hooks ─────────────────────────────────────────────────────────
//
// La app pide por el puente y Olibia responde con los permisos de quien mira
// y solo con los campos pedidos. Los hooks suspenden mientras esperan y
// guardan la respuesta: dos componentes que piden lo mismo comparten el pedido.

/** Un filtro con el vocabulario de las vistas de Olibia. */
export interface RecordFilterInput {
  /** El slug de la propiedad. */
  field: string;
  operator: FilterOperator;
  value?: JsonValue;
}

/** Una consulta de registros. */
export interface RecordsQueryInput extends Omit<RecordsQuerySpec, 'filters'> {
  filters?: RecordFilterInput[];
}

/** Un agregado: contar, sumar, promediar, mínimo o máximo, con o sin agrupar. */
export interface AggregateInput extends Omit<AggregateSpec, 'filters'> {
  filters?: RecordFilterInput[];
}

export interface RecordTarget {
  object: string;
  id: string;
  /** Las propiedades que se piden. Sin esto, las visibles para quien mira. */
  fields?: string[];
}

export interface RecordResult {
  record: RecordRow | null;
  /** Vuelve a leer. Lo ya leído se sigue mostrando hasta que llega lo nuevo. */
  invalidate: () => void;
}

export type RecordsPage = AppResponsePayloads['data.query'];

export interface RecordsResult extends RecordsPage {
  invalidate: () => void;
}

export type AggregateData = AppResponsePayloads['data.aggregate'];

export interface AggregateResult extends AggregateData {
  invalidate: () => void;
}

export type ActionResult = AppResponsePayloads['action.run'];

/** Una función que trae datos, sola o con sus argumentos: `fn` o `[fn, ...args]`. */
export type AsyncLoader = (() => Promise<unknown>) | readonly [(...args: never[]) => Promise<unknown>, ...unknown[]];

export type AsyncValue<L> = L extends () => Promise<infer T>
  ? T
  : L extends readonly [(...args: never[]) => Promise<infer T>, ...unknown[]]
    ? T
    : never;

export interface AsyncCacheResult<L extends Readonly<Record<string, AsyncLoader>>> {
  values: { [K in keyof L]: AsyncValue<L[K]> };
  /** Vuelve a traer una clave, o todas. */
  invalidate: (key?: keyof L & string) => void;
}

export interface BatchOptions {
  /** Registros por tanda. Máximo y valor por defecto: 250. */
  batchSize?: number;
}

export interface BatchSummary {
  total: number;
  succeeded: number;
  failed: number;
  /** Las tandas que fallaron, con su error. Las demás siguieron. */
  errors: { recordIds: string[]; error: unknown }[];
}

export const MAX_BATCH_SIZE = 250;

type CacheKind = 'get' | 'query' | 'aggregate' | 'async';

interface CacheMeta {
  kind: CacheKind;
  object?: string;
  recordId?: string;
  name?: string;
}

interface Entry<T = unknown> {
  status: 'pending' | 'resolved' | 'rejected';
  value: T | undefined;
  error: unknown;
  /** Se cumple cuando termina la carga en curso, salga bien o mal. */
  promise: Promise<void>;
  load: () => Promise<T>;
  meta: CacheMeta;
  run: number;
  version: number;
  /** Se invalidó cuando nadie lo miraba: se vuelve a leer al próximo uso. */
  stale: boolean;
  listeners: Set<() => void>;
  idleSince: number;
}

const SWEEP_ABOVE = 200;
const IDLE_MS = 60_000;

/** Una clave estable para un valor: no depende del orden de las claves de un objeto. */
export const stableKey = (value: unknown): string =>
  JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return item;
    const record = item as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map(key => [key, record[key]])
    );
  }) ?? 'undefined';

export class DataCache {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly warn: (message: string) => void) {}

  read<T>(key: string, load: () => Promise<T>, meta: CacheMeta): Entry<T> {
    const found = this.entries.get(key) as Entry<T> | undefined;
    if (found) {
      found.load = load;
      if (found.stale) this.reload(found as Entry);
      return found;
    }
    if (this.entries.size >= SWEEP_ABOVE) this.sweep();
    const entry: Entry<T> = {
      status: 'pending',
      value: undefined,
      error: undefined,
      promise: Promise.resolve(),
      load,
      meta,
      run: 0,
      version: 0,
      stale: false,
      listeners: new Set(),
      idleSince: Date.now()
    };
    this.entries.set(key, entry as Entry);
    this.start(entry);
    return entry;
  }

  subscribe(key: string, listener: () => void): () => void {
    const entry = this.entries.get(key);
    if (!entry) return () => undefined;
    entry.listeners.add(listener);
    // Se invalidó entre que el componente pintó y se suscribió: se lee ahora.
    if (entry.stale) this.reload(entry);
    return () => {
      entry.listeners.delete(listener);
      if (entry.listeners.size === 0) entry.idleSince = Date.now();
    };
  }

  version(key: string): number {
    return this.entries.get(key)?.version ?? 0;
  }

  invalidateKey(key: string): void {
    const entry = this.entries.get(key);
    if (entry) this.restart(entry);
  }

  invalidate(matches: (meta: CacheMeta) => boolean): void {
    for (const entry of [...this.entries.values()]) {
      if (matches(entry.meta)) this.restart(entry);
    }
  }

  clear(): void {
    this.entries.clear();
  }

  private restart(entry: Entry): void {
    // Lo que nadie está mirando no se pide ahora: queda marcado y se vuelve a
    // leer cuando alguien lo necesite.
    if (entry.listeners.size === 0 && entry.status !== 'pending') {
      entry.stale = true;
      return;
    }
    this.reload(entry);
  }

  private reload(entry: Entry): void {
    entry.stale = false;
    // Lo que falló vuelve a esperar; lo que ya se leyó se sigue mostrando.
    if (entry.status === 'rejected') entry.status = 'pending';
    this.start(entry);
  }

  private start<T>(entry: Entry<T>): void {
    const run = ++entry.run;
    let loading: Promise<T>;
    try {
      loading = entry.load();
    } catch (error) {
      loading = Promise.reject(error);
    }
    entry.promise = loading.then(
      value => {
        if (entry.run !== run) return;
        entry.status = 'resolved';
        entry.value = value;
        entry.error = undefined;
        this.notify(entry);
      },
      (error: unknown) => {
        if (entry.run !== run) return;
        if (entry.status === 'resolved') {
          this.warn('No se pudo volver a leer un dato: se sigue mostrando el anterior.');
        } else {
          entry.status = 'rejected';
          entry.error = error;
        }
        this.notify(entry);
      }
    );
  }

  private notify(entry: Entry<never> | Entry): void {
    entry.version += 1;
    for (const listener of [...entry.listeners]) listener();
  }

  private sweep(): void {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.listeners.size === 0 && entry.status !== 'pending' && now - entry.idleSince > IDLE_MS) {
        this.entries.delete(key);
      }
    }
  }
}

const callLoader = (loader: AsyncLoader): Promise<unknown> => {
  if (typeof loader === 'function') return loader();
  const [fn, ...args] = loader;
  return fn(...(args as never[]));
};

export const createData = (core: RuntimeCore, cache: DataCache) => {
  const { bridge } = core;

  const useEntry = <T>(key: string, load: () => Promise<T>, meta: CacheMeta): Entry<T> => {
    const entry = cache.read(key, load, meta);
    const subscribe = useCallback((listener: () => void) => cache.subscribe(key, listener), [key]);
    const getVersion = (): number => cache.version(key);
    useSyncExternalStore(subscribe, getVersion, getVersion);
    // Suspende hasta que llegue; un error sube al límite de errores más cercano.
    if (entry.status === 'pending') throw entry.promise;
    if (entry.status === 'rejected') throw entry.error;
    return entry;
  };

  const getRecord = (target: RecordTarget): Promise<RecordRow | null> =>
    bridge
      .request('data.get', {
        object: target.object,
        recordId: target.id,
        ...(target.fields ? { fields: target.fields } : {})
      })
      .then(response => response.record);

  const queryRecords = (query: RecordsQueryInput): Promise<RecordsPage> => bridge.request('data.query', { query });

  const aggregateRecords = (aggregate: AggregateInput): Promise<AggregateData> =>
    bridge.request('data.aggregate', { aggregate });

  const invalidateObject = (object: string): void =>
    cache.invalidate(meta => meta.kind !== 'async' && meta.object === object);

  const useRecord = (target: Partial<RecordTarget> = {}): RecordResult => {
    const { context } = useRootScope();
    const object = target.object ?? context.record?.object;
    const id = target.id ?? context.record?.recordId;
    if (!object || !id) {
      throw new OlibiaError(
        'invalid',
        '`useRecord()` sin argumentos lee el registro abierto. Fuera de una ficha, pasa `object` e `id`.'
      );
    }
    const { fields } = target;
    const key = stableKey(['get', object, id, fields ?? null]);
    const entry = useEntry(key, () => getRecord({ object, id, ...(fields ? { fields } : {}) }), {
      kind: 'get',
      object,
      recordId: id
    });
    const invalidate = useCallback(() => cache.invalidateKey(key), [key]);
    const record = entry.value ?? null;
    return useMemo(() => ({ record, invalidate }), [record, invalidate]);
  };

  const useRecords = (query: RecordsQueryInput): RecordsResult => {
    const key = stableKey(['query', query]);
    const entry = useEntry(key, () => queryRecords(query), { kind: 'query', object: query.object });
    const invalidate = useCallback(() => cache.invalidateKey(key), [key]);
    const page = entry.value;
    return useMemo(
      () => ({
        rows: page?.rows ?? [],
        total: page?.total ?? null,
        page: page?.page ?? 1,
        pageSize: page?.pageSize ?? 0,
        invalidate
      }),
      [page, invalidate]
    );
  };

  const useAggregate = (aggregate: AggregateInput): AggregateResult => {
    const key = stableKey(['aggregate', aggregate]);
    const entry = useEntry(key, () => aggregateRecords(aggregate), { kind: 'aggregate', object: aggregate.object });
    const invalidate = useCallback(() => cache.invalidateKey(key), [key]);
    const data = entry.value;
    return useMemo(
      () => ({ points: data?.points ?? [], total: data?.total ?? null, invalidate }),
      [data, invalidate]
    );
  };

  const useAsyncCache = <const L extends Readonly<Record<string, AsyncLoader>>>(loaders: L): AsyncCacheResult<L> => {
    const names = Object.keys(loaders);
    const keys = names.map(name => {
      const loader = loaders[name];
      const args = typeof loader === 'function' || loader === undefined ? [] : loader.slice(1);
      return `async:${name}:${stableKey(args)}`;
    });
    // Todas las claves empiezan a cargar a la vez: no esperan una a la otra.
    const entries = names.map((name, index) =>
      cache.read(
        keys[index] ?? name,
        () => {
          const loader = loaders[name];
          return loader ? callLoader(loader) : Promise.resolve(undefined);
        },
        { kind: 'async', name }
      )
    );
    const joined = keys.join('\n');
    const subscribe = useCallback(
      (listener: () => void) => {
        const offs = joined.split('\n').map(key => cache.subscribe(key, listener));
        return () => offs.forEach(off => off());
      },
      [joined]
    );
    const getVersion = (): string => keys.map(key => cache.version(key)).join(',');
    useSyncExternalStore(subscribe, getVersion, getVersion);

    const pending = entries.filter(entry => entry.status === 'pending');
    if (pending.length > 0) throw Promise.all(pending.map(entry => entry.promise));
    const failed = entries.find(entry => entry.status === 'rejected');
    if (failed) throw failed.error;

    const invalidate = useCallback(
      (name?: keyof L & string) => {
        for (const key of joined.split('\n')) {
          if (name === undefined || key.startsWith(`async:${name}:`)) cache.invalidateKey(key);
        }
      },
      [joined]
    );
    const values = Object.fromEntries(names.map((name, index) => [name, entries[index]?.value])) as AsyncCacheResult<L>['values'];
    return { values, invalidate };
  };

  const updateRecord = async (input: { object: string; id: string; values: RecordValues }): Promise<RecordRow> => {
    const response = await bridge.request('data.update', {
      object: input.object,
      recordId: input.id,
      values: input.values
    });
    invalidateObject(input.object);
    return response.record;
  };

  const createRecord = async (input: { object: string; values: RecordValues }): Promise<RecordRow> => {
    const response = await bridge.request('data.create', { object: input.object, values: input.values });
    invalidateObject(input.object);
    return response.record;
  };

  const runAction = (key: string, input: RecordValues = {}, options: { dryRun?: boolean } = {}): Promise<ActionResult> =>
    bridge.request('action.run', { key, input, ...(options.dryRun ? { dryRun: true } : {}) });

  const refresh = async (): Promise<void> => {
    cache.invalidate(meta => meta.kind !== 'async');
    await bridge.request('data.refresh', {});
  };

  const runRecordBatches = async (
    recordIds: readonly string[],
    run: (batch: string[], index: number) => void | Promise<void>,
    options: BatchOptions = {}
  ): Promise<BatchSummary> => {
    const size = Math.max(1, Math.min(MAX_BATCH_SIZE, Math.floor(options.batchSize ?? MAX_BATCH_SIZE)));
    const summary: BatchSummary = { total: recordIds.length, succeeded: 0, failed: 0, errors: [] };
    for (let start = 0, index = 0; start < recordIds.length; start += size, index += 1) {
      const batch = recordIds.slice(start, start + size);
      try {
        await run(batch, index);
        summary.succeeded += batch.length;
      } catch (error) {
        summary.failed += batch.length;
        summary.errors.push({ recordIds: batch, error });
      }
    }
    return summary;
  };

  return {
    useRecord,
    useRecords,
    useAggregate,
    useAsyncCache,
    getRecord,
    queryRecords,
    aggregateRecords,
    updateRecord,
    createRecord,
    runAction,
    refresh,
    runRecordBatches
  };
};

export type DataApi = ReturnType<typeof createData>;
