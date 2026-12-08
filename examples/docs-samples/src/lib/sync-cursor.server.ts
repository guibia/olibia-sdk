import { kv } from 'olibia/server';

interface SyncCursor {
  page: number;
}

/** Avanza el cursor de una sincronización y devuelve la página que toca leer. */
export default async function nextSyncPage(): Promise<number> {
  const cursor = await kv.get<{ page: number }>('sync:cursor');
  const next: SyncCursor = { page: (cursor?.page ?? 0) + 1 };
  // Vence en una hora: si la sincronización se abandona, empieza de nuevo.
  await kv.set('sync:cursor', { page: next.page }, { ttlSeconds: 3600 });
  return next.page;
}
