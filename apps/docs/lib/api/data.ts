import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ApiIndex, ApiOperation, ApiTagData } from '@/lib/api/types';

// Los datos de la referencia se leen del disco al compilar. Son archivos
// grandes: leerlos así evita que TypeScript y el empaquetador los procesen.
// Solo se usa desde el servidor (páginas estáticas y rutas que se generan al compilar).
const DATA_DIR = join(process.cwd(), 'lib/api/generated');

const cache = new Map<string, unknown>();

function read<T>(file: string): T {
  if (!cache.has(file)) cache.set(file, JSON.parse(readFileSync(join(DATA_DIR, file), 'utf8')));
  return cache.get(file) as T;
}

/** El índice: las etiquetas con sus operaciones resumidas. */
export function getApiIndex(): ApiIndex {
  return read<ApiIndex>('index.json');
}

/** El detalle de una página de la referencia, por su nombre (`records`, `event-types`). */
export function getApiTag(slug: string): ApiTagData | undefined {
  const index = getApiIndex();
  const known = index.tags.some((tag) => tag.slug === slug) || index.events?.slug === slug;
  return known ? read<ApiTagData>(`tags/${slug}.json`) : undefined;
}

let operationPages: Map<string, string> | undefined;

/** Una operación por su `operationId`. */
export function getApiOperation(id: string): ApiOperation | undefined {
  if (!operationPages) {
    const index = getApiIndex();
    operationPages = new Map();
    for (const tag of index.tags) for (const operation of tag.operations) operationPages.set(operation.id, tag.slug);
    for (const operation of index.events?.operations ?? []) operationPages.set(operation.id, index.events!.slug);
  }
  const slug = operationPages.get(id);
  return slug ? getApiTag(slug)?.operations.find((operation) => operation.id === id) : undefined;
}
