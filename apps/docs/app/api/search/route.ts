import { createFromSource } from 'fumadocs-core/search/server';
import { getApiIndex, getApiTag } from '@/lib/api/data';
import { source } from '@/lib/source';

// El índice del buscador se genera al compilar y se sirve como un archivo
// estático: la búsqueda corre en el navegador, sin servidor.
export const revalidate = false;

export const { staticGET: GET } = createFromSource(source, {
  buildIndex(page) {
    const base = { id: page.url, url: page.url, title: page.data.title, description: page.data.description };

    // Una página de la referencia se indexa desde sus datos: cada operación
    // entra con su resumen (que lleva a su ancla), su ruta y su `operationId`.
    // Las descripciones no entran: triplicarían el peso del índice.
    const reference = page.data.reference ? getApiTag(page.data.reference) : undefined;
    if (reference) {
      // La página de los tipos de evento suma cada tipo: `record.created` lleva a su tabla.
      const events = getApiIndex().events;
      const eventTypes = events && events.slug === page.data.reference ? events.types : [];
      return {
        ...base,
        structuredData: {
          headings: [
            ...(eventTypes.length > 0 ? [{ id: 'tipos', content: 'Tipos de evento' }] : []),
            ...reference.operations.map((operation) => ({ id: operation.id, content: operation.summary })),
          ],
          contents: [
            ...eventTypes.map((type) => ({ heading: 'tipos', content: type })),
            ...reference.operations.flatMap((operation) => [
              { heading: operation.id, content: `${operation.method} ${operation.path}`.trim() },
              { heading: operation.id, content: operation.id },
            ]),
          ],
        },
      };
    }

    return { ...base, structuredData: page.data.structuredData };
  },
});
