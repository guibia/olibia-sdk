import type { Discovery } from '../project/discovery';

// ── La entrada que genera el CLI ────────────────────────────────────────────
//
// Nadie escribe el punto de entrada de una app: el CLI lo arma con lo que
// descubrió en las carpetas. Importa cada extensión, cada página y los
// ajustes, y los registra una sola vez con `registerApp`.

/** Con qué nombre se le pasa la entrada a esbuild. Aparece en sus mensajes. */
export const CLIENT_ENTRY_NAME = 'olibia-entry.ts';
export const SERVER_ENTRY_NAME = 'olibia-server-entry.ts';

const HEADER = '// Generado por olibia. No se edita: sale de las carpetas de src/app.';

const importPath = (file: string): string => JSON.stringify(`./${file}`);

/**
 * La entrada del código del cliente. Las rutas son relativas a la raíz del
 * proyecto.
 *
 * ```ts
 * import { registerApp } from 'olibia';
 * import extension0 from './src/app/extensions/iniciar/extension.tsx';
 * import page0 from './src/app/pages/resumen/page.tsx';
 * import settingsSchema from './src/app/settings/schema.ts';
 * import settingsPage from './src/app/settings/page.tsx';
 *
 * registerApp({
 *   extensions: [extension0],
 *   pages: { "resumen": page0 },
 *   settings: { schema: settingsSchema, page: settingsPage },
 *   catalog: "<huella del catálogo>"
 * });
 * ```
 */
export const generateClientEntry = (discovery: Discovery, catalog: string): string => {
  const lines: string[] = [HEADER, "import { registerApp } from 'olibia';"];
  discovery.extensions.forEach((extension, index) => {
    lines.push(`import extension${index} from ${importPath(extension.file)};`);
  });
  discovery.pages.forEach((page, index) => {
    lines.push(`import page${index} from ${importPath(page.file)};`);
  });
  const { settings } = discovery;
  if (settings) {
    lines.push(`import settingsSchema from ${importPath(settings.schemaFile)};`);
    if (settings.pageFile) lines.push(`import settingsPage from ${importPath(settings.pageFile)};`);
  }

  const extensions = discovery.extensions.map((_extension, index) => `extension${index}`).join(', ');
  const pages = discovery.pages.map((page, index) => `${JSON.stringify(page.slug)}: page${index}`).join(', ');
  const settingsValue = settings
    ? `{ schema: settingsSchema${settings.pageFile ? ', page: settingsPage' : ''} }`
    : 'null';

  lines.push(
    '',
    'registerApp({',
    `  extensions: [${extensions}],`,
    `  pages: {${pages === '' ? '' : ` ${pages} `}},`,
    `  settings: ${settingsValue},`,
    `  catalog: ${JSON.stringify(catalog)}`,
    '});',
    ''
  );
  return lines.join('\n');
};

/**
 * La entrada de las funciones de servidor, para `olibia dev`: un módulo que
 * exporta `functions`, cada función por su nombre.
 */
export const generateServerEntry = (discovery: Discovery): string => {
  const lines: string[] = [HEADER];
  discovery.serverFunctions.forEach((fn, index) => {
    lines.push(`import fn${index} from ${importPath(fn.file)};`);
  });
  const entries = discovery.serverFunctions.map((fn, index) => `  ${JSON.stringify(fn.name)}: fn${index}`).join(',\n');
  lines.push('', `export const functions = {${entries === '' ? '' : `\n${entries}\n`}};`, '');
  return lines.join('\n');
};

/**
 * El módulo que reemplaza, en el código del cliente, a un `*.server.ts`: no
 * trae la función, la llama por el puente.
 */
export const generateServerStub = (name: string): string =>
  [
    "import { callServerFunction } from 'olibia/client';",
    `export default (...args) => callServerFunction(${JSON.stringify(name)}, args);`,
    ''
  ].join('\n');

const union = (values: readonly string[]): string =>
  values.length === 0 ? 'never' : values.map(value => JSON.stringify(value)).join(' | ');

/**
 * `.olibia/register.d.ts`: los slugs de las páginas y los ids de las pestañas
 * de esta app. Con eso, un destino que no existe falla al compilar.
 */
export const generateRegisterTypes = (discovery: Discovery): string => {
  const pageSlugs = discovery.pages.map(page => page.slug);
  const tabIds = discovery.extensions.filter(extension => extension.type === 'record-tab').map(extension => extension.id);
  return [
    '// Generado por olibia. No se edita: sale de las carpetas de src/app.',
    "import 'olibia';",
    '',
    "declare module 'olibia' {",
    '  interface Register {',
    `    pageSlug: ${union(pageSlugs)};`,
    `    recordTabId: ${union(tabIds)};`,
    '  }',
    '}',
    ''
  ].join('\n');
};
