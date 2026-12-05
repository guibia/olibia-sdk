import { z } from 'zod';
import { getDocPages } from '../data';
import type { DocPage } from '../data/types';
import { createSearchIndex, normalize, snippetOf, type SearchIndex } from '../lib/search';
import { defineTool, ToolError } from './types';

// ── Consultar la documentación ──────────────────────────────────────────────

let index: SearchIndex<DocPage> | undefined;

const docsIndex = (): SearchIndex<DocPage> => {
  index ??= createSearchIndex(
    getDocPages().map(page => ({
      item: page,
      fields: [
        { text: page.title, weight: 6 },
        { text: page.description, weight: 3 },
        { text: page.headings.join('\n'), weight: 3 },
        { text: page.path, weight: 2 },
        { text: page.markdown, weight: 1 }
      ]
    }))
  );
  return index;
};

/** `/sdk/cli/`, `sdk/cli.md` y `https://sitio/sdk/cli#uso` son la misma página: `sdk/cli`. */
export const normalizeDocPath = (input: string): string => {
  let path = input.trim();
  try {
    if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
  } catch {
    // No era una dirección: se toma como ruta.
  }
  return path
    .replace(/[#?].*$/, '')
    .replace(/\.mdx?$/i, '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/(^|\/)index$/, '');
};

const inSection = (page: DocPage, section: string): boolean => {
  const wanted = normalize(section).replace(/^\/+|\/+$/g, '');
  return normalize(page.section) === wanted || page.path === wanted || page.path.startsWith(`${wanted}/`);
};

const urlOf = (siteUrl: string | null, path: string): string | null => (siteUrl === null ? null : `${siteUrl}/${path}`);

const MAX_PENDING_LISTED = 5;

export const searchDocs = defineTool({
  name: 'search_docs',
  title: 'Buscar en la documentación',
  description:
    'Busca en la documentación de Olibia (guía de inicio, formas sin código, SDK, publicar, API, IA y agentes, administración) y devuelve las páginas que mejor responden, con un tramo de cada una. Úsala para ubicar dónde se explica un tema; después lee la página entera con `fetch_doc`. Busca con palabras del tema, en español. Para los componentes y sus propiedades usa `list_components` y `get_component`; para una operación de la API, `search_api`.',
  group: 'lookup',
  fileSystem: false,
  readOnly: true,
  input: {
    query: z.string().min(2).max(200).describe('Las palabras del tema, como «acción personalizada endpoint» o «paginación cursor».'),
    section: z
      .string()
      .max(80)
      .optional()
      .describe('Para acotar: el nombre de un grupo del menú («SDK», «API», «Apps sin código») o el comienzo de una ruta (`api/reference`).'),
    limit: z.number().int().min(1).max(20).default(8).describe('Cuántas páginas devolver. Por defecto, 8.')
  },
  output: {
    results: z.array(
      z.object({
        path: z.string().describe('La ruta de la página: se lee con `fetch_doc`.'),
        title: z.string(),
        description: z.string(),
        section: z.string(),
        heading: z.string().nullable().describe('El título de la sección donde está el tramo.'),
        snippet: z.string().nullable().describe('El tramo de la página que mejor responde.')
      })
    ),
    pending: z
      .array(z.object({ path: z.string(), title: z.string() }))
      .describe('Páginas sobre el tema que todavía no están escritas: solo dicen qué van a cubrir.'),
    total_pages: z.number().int().describe('Cuántas páginas tiene la documentación.'),
    next: z.string()
  },
  run: ({ query, section, limit }) => {
    const pages = getDocPages();
    const hits = docsIndex()
      .search(query, pages.length)
      .filter(hit => (section === undefined ? true : inSection(hit.item, section)));
    const written = hits.filter(hit => !hit.item.pending).slice(0, limit);
    const pending = hits
      .filter(hit => hit.item.pending)
      .slice(0, MAX_PENDING_LISTED)
      .map(hit => ({ path: hit.item.path, title: hit.item.title }));

    const results = written.map(hit => {
      const snippet = snippetOf(hit.item.markdown, query);
      return {
        path: hit.item.path,
        title: hit.item.title,
        description: hit.item.description,
        section: hit.item.section,
        heading: snippet?.heading ?? null,
        snippet: snippet?.text ?? null
      };
    });

    const pendingNote =
      pending.length > 0
        ? ' Hay páginas sobre el tema que todavía no están escritas: para el SDK, lo que falte está en `learn_olibia_apps`, `get_component` y `get_extension_schema`.'
        : '';
    const next =
      results.length > 0
        ? `Lee la página que responde con \`fetch_doc\` y su \`path\`.${pendingNote}`
        : `Ninguna página escrita responde a esa búsqueda. Prueba con otras palabras o sin \`section\`.${pendingNote}`;

    const text = [
      results.length > 0 ? `${results.length} ${results.length === 1 ? 'página' : 'páginas'} para «${query}»:` : `Sin resultados para «${query}».`,
      ...results.map(result =>
        [
          `- **${result.title}** (\`${result.path}\`, ${result.section}): ${result.description}`,
          ...(result.snippet ? [`  ${result.heading ? `En «${result.heading}»: ` : ''}${result.snippet}`] : [])
        ].join('\n')
      ),
      ...(pending.length > 0 ? [`En preparación: ${pending.map(page => `\`${page.path}\``).join(', ')}.`] : [])
    ].join('\n');

    return { data: { results, pending, total_pages: pages.length, next }, text };
  }
});

/** Una página más larga que esto se corta: ninguna de las escritas a mano llega. */
const MAX_PAGE_CHARS = 60_000;

export const fetchDoc = defineTool({
  name: 'fetch_doc',
  title: 'Leer una página de la documentación',
  description:
    'Devuelve una página entera de la documentación de Olibia, en Markdown, por su ruta (la que da `search_docs`, como `no-code/custom-actions` o `api/authentication`). Los enlaces que empiezan con `/` son rutas de otras páginas: se leen con esta misma herramienta. Las páginas de la referencia de la API listan sus operaciones en una línea cada una; el detalle de una operación sale con `get_api_operation`.',
  group: 'lookup',
  fileSystem: false,
  readOnly: true,
  input: {
    path: z.string().min(1).max(300).describe('La ruta de la página, como `start-guide/ways-to-build`. También sirve con `/` adelante o con `.md` al final.')
  },
  output: {
    path: z.string(),
    title: z.string(),
    description: z.string(),
    section: z.string(),
    pending: z.boolean().describe('La página todavía no está escrita: solo dice qué va a cubrir.'),
    url: z.string().nullable().describe('La dirección de la página en el sitio, si se conoce.'),
    markdown: z.string().describe('La página completa: título, resumen y contenido.'),
    truncated: z.boolean(),
    next: z.string()
  },
  run: ({ path }, context) => {
    const wanted = normalizeDocPath(path);
    const pages = getDocPages();
    const page = pages.find(item => item.path === wanted);
    if (!page) {
      const close = docsIndex()
        .search(wanted.replace(/[/-]/g, ' '), 5)
        .map(hit => `\`${hit.item.path}\``);
      throw new ToolError(
        'doc_not_found',
        `No hay una página con la ruta \`${wanted}\`.`,
        close.length > 0
          ? `Prueba con una de estas: ${close.join(', ')}. O busca el tema con \`search_docs\`.`
          : 'Busca el tema con `search_docs`: devuelve la ruta de cada página.'
      );
    }
    const full = [`# ${page.title}`, page.description, page.markdown].filter(part => part !== '').join('\n\n');
    const truncated = full.length > MAX_PAGE_CHARS;
    const markdown = truncated ? `${full.slice(0, MAX_PAGE_CHARS)}\n\n(La página sigue: se cortó por su largo.)` : full;
    const next = page.pending
      ? 'Esta página todavía no está escrita. Para el SDK, lo que falta está en `learn_olibia_apps`, `get_component` y `get_extension_schema`.'
      : page.reference
        ? 'Pide el detalle de la operación que necesitas con `get_api_operation` y su `operation_id`.'
        : 'Si la página nombra otra con un enlace que empieza con `/`, léela con `fetch_doc`. Si ya tienes lo que necesitas, sigue con el paso del ciclo en el que estabas.';
    return {
      data: {
        path: page.path,
        title: page.title,
        description: page.description,
        section: page.section,
        pending: page.pending === true,
        url: urlOf(context.siteUrl, page.path),
        markdown,
        truncated,
        next
      },
      text: markdown
    };
  }
});
