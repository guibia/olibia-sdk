// Convierte las páginas del sitio de documentación (https://olibia.com/docs)
// en Markdown, con su título, su resumen y su ruta. Es lo que consultan
// `search_docs` y `fetch_doc`.
//
// El sitio vive en el repo de olibia-web, en su módulo `developer-docs`
// (`scripts/lib/olibia-web-docs.mjs` lo encuentra): de ahí salen las páginas
// (`content/docs`), el menú (`models/navigation.ts`) y el paso de MDX a
// Markdown (`utils/mdxToMarkdown.ts`, el mismo con el que el sitio sirve cada
// página como `/docs/<ruta>.md`). La diferencia está en la referencia de la
// API: acá cada operación queda en una línea, y su detalle se pide con
// `get_api_operation`.

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { build } from 'esbuild';
import ts from 'typescript';
import YAML from 'yaml';

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/;

const attribute = (attributes, name) => new RegExp(`${name}="([^"]*)"`).exec(attributes)?.[1];

const walk = dir =>
  readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(entry => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return walk(path);
      return entry.isFile() && entry.name.endsWith('.mdx') ? [path] : [];
    });

/** `sdk/places/index.mdx` es `sdk/places`; `sdk/cli.mdx` es `sdk/cli`. */
const pathOf = (contentDir, file) =>
  relative(contentDir, file)
    .split(sep)
    .join('/')
    .replace(/\.mdx$/u, '')
    .replace(/(^|\/)index$/u, '');

// ── El menú ─────────────────────────────────────────────────────────────────

const textOf = node => (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : undefined);

const propertyOf = (object, name) =>
  object.properties.find(
    property => ts.isPropertyAssignment(property) && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) && property.name.text === name
  )?.initializer;

/** El nombre de la lista del menú en `models/navigation.ts`. */
const NAVIGATION_NAMES = new Set(['DOCS_NAVIGATION', 'navigation']);

/**
 * Los grupos del menú con sus páginas, leídos de `models/navigation.ts` sin
 * ejecutarlo. Si el archivo cambia de forma, devuelve una lista vacía y las
 * páginas se agrupan por su carpeta.
 */
export const readNavigation = navigationFile => {
  let source;
  try {
    source = ts.createSourceFile(navigationFile, readFileSync(navigationFile, 'utf8'), ts.ScriptTarget.Latest, true);
  } catch {
    return [];
  }
  let array;
  const visit = node => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      NAVIGATION_NAMES.has(node.name.text) &&
      node.initializer &&
      ts.isArrayLiteralExpression(node.initializer)
    ) {
      array = node.initializer;
    }
    if (!array) ts.forEachChild(node, visit);
  };
  visit(source);
  if (!array) return [];

  const pagesOf = list =>
    list && ts.isArrayLiteralExpression(list)
      ? list.elements.flatMap(element => {
          if (!ts.isObjectLiteralExpression(element)) return [];
          const slug = textOf(propertyOf(element, 'slug'));
          if (slug === undefined) return [];
          return [{ slug, title: textOf(propertyOf(element, 'title')) ?? '' }, ...pagesOf(propertyOf(element, 'children'))];
        })
      : [];

  return array.elements.flatMap(element => {
    if (!ts.isObjectLiteralExpression(element)) return [];
    const title = textOf(propertyOf(element, 'title'));
    return title === undefined ? [] : [{ title, pages: pagesOf(propertyOf(element, 'items')) }];
  });
};

/** El nombre del grupo cuando el menú no dice nada de una página: sale de su carpeta. */
const FOLDER_SECTIONS = {
  'start-guide': 'Empezar',
  'no-code': 'Apps sin código',
  api: 'API',
  sdk: 'SDK',
  ai: 'IA y agentes',
  admin: 'Administración',
  'release-notes': 'Novedades'
};

const createPlacer = navigation => {
  const entries = navigation.flatMap((group, groupIndex) =>
    group.pages.map((page, pageIndex) => ({ slug: page.slug, section: group.title, order: groupIndex * 10_000 + pageIndex }))
  );
  return path => {
    const exact = entries.find(entry => entry.slug === path);
    if (exact) return { section: exact.section, order: exact.order };
    // Una página que el menú no lista (las de la referencia) va con la más cercana que sí.
    const parent = entries
      .filter(entry => path.startsWith(`${entry.slug}/`))
      .sort((a, b) => b.slug.length - a.slug.length)[0];
    if (parent) return { section: parent.section, order: parent.order + 0.5 };
    const folder = path.split('/')[0] ?? '';
    return { section: FOLDER_SECTIONS[folder] ?? folder, order: 1_000_000 };
  };
};

// ── De MDX a Markdown ───────────────────────────────────────────────────────
//
// El sitio ya sabe pasar una página a Markdown (`utils/mdxToMarkdown.ts`, lo
// que sirve como `/docs/<ruta>.md`). Se usa ese mismo código, compilado al
// vuelo: así una pieza nueva del sitio se traduce acá igual que allá, con los
// enlaces bajo `/docs`. Si no se puede cargar, queda la copia de este archivo,
// que cubre las piezas básicas.

/** Lo que se compila: el paso a Markdown y los datos del sitio que pide. */
const CONVERTER_ENTRY = [
  "export { mdxToMarkdown } from './utils/mdxToMarkdown';",
  "export { DOCS_API_STATUS, DOCS_SITE } from './models/site';"
].join('\n');

/**
 * Compila el paso a Markdown del sitio y devuelve una función que pasa una
 * página, o `null` si no se puede.
 *
 * @param {object} input
 * @param {string} input.moduleDir  La carpeta del módulo `developer-docs` de olibia-web.
 * @param {{ name: string, description: string }[]} input.scopes  Los alcances del contrato.
 */
export const loadSiteConverter = async ({ moduleDir, scopes }) => {
  try {
    const result = await build({
      stdin: { contents: CONVERTER_ENTRY, resolveDir: moduleDir, sourcefile: 'site-markdown.ts', loader: 'ts' },
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      logLevel: 'silent'
    });
    const code = result.outputFiles[0]?.text;
    if (!code) return null;
    const module = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
    if (typeof module.mdxToMarkdown !== 'function') return null;
    const options = { scopes, apiStatus: module.DOCS_API_STATUS, previewNote: module.DOCS_SITE?.previewNote ?? '' };
    return source => module.mdxToMarkdown(source, options);
  } catch {
    return null;
  }
};

const operationLine = (id, api) => {
  const operation = api.operations.find(item => item.id === id);
  if (!operation) return `- \`${id}\``;
  const route = operation.kind === 'webhook' ? `\`${operation.method}\` a la URL de tu suscripción` : `\`${operation.method} ${operation.path}\``;
  return `- \`${operation.id}\`: ${route}. ${operation.summary}${operation.beta ? ' (beta)' : ''}`;
};

const OPERATIONS_NOTE =
  'El detalle de cada operación (parámetros, cuerpo, respuestas, alcances y un ejemplo) se pide con la herramienta `get_api_operation` y su `operation_id`.';

/**
 * Lo que depende de los datos de la API se resuelve antes, con el índice de
 * este paquete: cada operación de la referencia queda en una línea, y la
 * tabla de alcances sale del contrato.
 */
const resolveApiBlocks = (source, api) => {
  let operationsSeen = false;
  return source
    .replace(/^[ \t]*<ApiOperation\s+id="([^"]+)"[^>]*>[\s\S]*?<\/ApiOperation>[ \t]*$/gm, (_match, id) => {
      const line = operationLine(id, api);
      if (operationsSeen) return line;
      operationsSeen = true;
      return `${OPERATIONS_NOTE}\n\n${line}`;
    })
    .replace(/^[ \t]*<ApiScopes\s*\/>[ \t]*$/gm, () =>
      ['| Alcance | Qué deja hacer |', '| --- | --- |', ...api.scopes.map(scope => `| \`${scope.name}\` | ${scope.description} |`)].join('\n')
    );
};

/** Una nota queda como cita. */
const quote = content =>
  content
    .split('\n')
    .map(line => `> ${line}`.trimEnd())
    .join('\n');

/** La copia de respaldo del paso a Markdown del sitio: solo las piezas básicas. */
const convertBlocks = text =>
  text
    // La imagen de portada queda como imagen; una figura dibujada no tiene versión en texto.
    .replace(/<Hero\b([^>]*?)(?:\/>|>[\s\S]*?<\/Hero>)/g, (_match, attributes) => {
      const src = attribute(attributes, 'src');
      const alt = attribute(attributes, 'alt') ?? '';
      return src ? `![${alt}](${src})` : '';
    })
    .replace(/<Kbd>([\s\S]*?)<\/Kbd>/g, '`$1`')
    .replace(/<(Note|PreviewNote)>\s*\n([\s\S]*?)\n\s*<\/\1>/g, (_match, _name, content) => quote(content))
    .replace(/<Question\s+title="([^"]*)">/g, '### $1')
    .replace(/^[ \t]*<Card\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Card>)/gm, (_match, attributes, content) => {
      const title = attribute(attributes, 'title') ?? '';
      const href = attribute(attributes, 'href');
      const description = content?.trim().replace(/\s+/g, ' ');
      return `- ${href ? `[${title}](${href})` : title}${description ? `: ${description}` : ''}`;
    })
    .replace(/^\{\/\*[\s\S]*?\*\/\}$/gm, '')
    // Un título con ancla propia (`## Título [#ancla]`) queda sin la marca.
    .replace(/^(#{1,6} .*?)\s*\[#[^\]]+\]\s*$/gm, '$1')
    .replace(/^[ \t]*<\/?(?:Steps|Faq|Cards|Question)\b[^>]*>[ \t]*$/gm, '');

const fallbackConverter = source => {
  const body = source.replace(FRONTMATTER, '');
  // Los bloques de código quedan en las posiciones impares y pasan intactos.
  const segments = body.split(/(^```[\s\S]*?^```[ \t]*$)/m);
  return segments.map((segment, index) => (index % 2 === 1 ? segment : convertBlocks(segment))).join('');
};

/**
 * @param {string} source  El MDX de la página.
 * @param {object} context
 * @param {object} context.api          El índice de la API de este paquete.
 * @param {Function | null} context.convert  El paso a Markdown del sitio, si se pudo cargar.
 * @param {Set<string>} context.unknownTags  Acá se anotan las piezas que nadie supo traducir.
 */
export const mdxToMarkdown = (source, { api, convert, unknownTags }) => {
  const converted = (convert ?? fallbackConverter)(resolveApiBlocks(source, api));
  const segments = converted.split(/(^```[\s\S]*?^```[ \t]*$)/m);
  return (
    segments
      .map((segment, index) =>
        index % 2 === 1
          ? segment
          : // Lo que quede con forma de pieza del sitio no tiene traducción: se quita y se avisa.
            segment.replace(/^[ \t]*<\/?([A-Z][A-Za-z0-9]*)\b[^>]*\/?>[ \t]*$/gm, (_match, name) => {
              unknownTags.add(name);
              return '';
            })
      )
      .join('')
      // Las operaciones de la referencia, seguidas, son una sola lista.
      .replace(/^(- `[A-Za-z0-9_]+`: .*)\n{2,}(?=- `[A-Za-z0-9_]+`: )/gm, '$1\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
};

const unquote = value => {
  const text = value.trim();
  const quoted = /^(["'])([\s\S]*)\1$/.exec(text);
  return quoted ? quoted[2] : text;
};

/**
 * El encabezado de una página. Es YAML; si no se puede leer como YAML (un
 * texto con `: ` sin comillas, por ejemplo), se lee línea por línea, que
 * alcanza para sus campos, y se avisa: así una página a medio escribir no
 * frena los datos.
 */
const parseFrontmatter = (text, file, warnings) => {
  try {
    const data = YAML.parse(text);
    return typeof data === 'object' && data !== null ? data : {};
  } catch {
    warnings.push(`${file}: su encabezado no es YAML válido (¿un texto con \`: \` sin comillas?). Se leyó línea por línea`);
    const data = {};
    for (const line of text.split('\n')) {
      const match = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
      if (!match) continue;
      const value = unquote(match[2]);
      data[match[1]] = value === 'true' ? true : value === 'false' ? false : value;
    }
    return data;
  }
};

/** Los títulos de una página (`##` y `###`), sin contar los de adentro de un bloque de código. */
const headingsOf = markdown =>
  markdown
    .split(/(^```[\s\S]*?^```[ \t]*$)/m)
    .flatMap((segment, index) => (index % 2 === 1 ? [] : [...segment.matchAll(/^#{2,3} (.+)$/gm)].map(match => match[1].trim())));

/**
 * @param {object} input
 * @param {string} input.moduleDir       La carpeta del módulo `developer-docs` de olibia-web.
 * @param {string} input.contentDir      Sus páginas (`content/docs`).
 * @param {string} input.navigationFile  Su menú (`models/navigation.ts`).
 * @param {object} input.api             El índice de la API de este paquete.
 */
export const buildDocs = async ({ moduleDir, contentDir, navigationFile, api }) => {
  const warnings = [];
  const convert = await loadSiteConverter({ moduleDir, scopes: api.scopes });
  if (!convert) warnings.push('no se pudo cargar el paso a Markdown del sitio (utils/mdxToMarkdown.ts): se usa la copia de respaldo');
  const navigation = readNavigation(navigationFile);
  if (navigation.length === 0) warnings.push('no se pudo leer el menú del sitio: las páginas se agrupan por su carpeta');
  const place = createPlacer(navigation);
  const unknownTags = new Set();

  const pages = walk(contentDir).map(file => {
    const path = pathOf(contentDir, file);
    const source = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    const frontmatter = FRONTMATTER.exec(source);
    const data = frontmatter ? parseFrontmatter(frontmatter[1] ?? '', `content/docs/${relative(contentDir, file)}`, warnings) : {};
    if (typeof data.title !== 'string' || typeof data.description !== 'string') {
      throw new Error(`${relative(process.cwd(), file)}: la página no tiene \`title\` y \`description\` en su encabezado`);
    }
    const markdown = mdxToMarkdown(source, { api, convert, unknownTags });
    const { section, order } = place(path);
    return {
      order,
      page: {
        path,
        title: data.title,
        description: data.description,
        section,
        ...(data.pending === true ? { pending: true } : {}),
        ...(typeof data.reference === 'string' ? { reference: data.reference } : {}),
        headings: headingsOf(markdown),
        markdown
      }
    };
  });

  if (unknownTags.size > 0) {
    warnings.push(`piezas del sitio sin versión en Markdown, que se quitaron: ${[...unknownTags].sort().join(', ')}`);
  }

  return {
    pages: pages.sort((a, b) => a.order - b.order || a.page.path.localeCompare(b.page.path)).map(item => item.page),
    warnings
  };
};
