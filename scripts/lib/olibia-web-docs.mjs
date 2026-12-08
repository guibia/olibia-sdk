// Dónde están las páginas de la documentación.
//
// El sitio de documentación (https://olibia.com/docs) vive en el repo de
// olibia-web, en su módulo `developer-docs`. Este repo lo lee en dos lugares:
// los datos del MCP Olibia: Creador de Apps (`packages/apps-mcp`) y el
// chequeo de las muestras de código (`examples/docs-samples`).
//
// El repo de olibia-web se busca en `OLIBIA_WEB_DIR` o, si no está, en
// `../olibia-web`. Sin él (en CI, por ejemplo) devuelve `null` y cada script
// sigue sin esa parte, avisando.

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** La carpeta del módulo dentro de olibia-web. */
export const DOCS_MODULE_PATH = join('src', 'modules', '_global', 'developer-docs');

/**
 * @param {string} repoRoot  La raíz de este repo.
 * @returns {{ webDir: string, moduleDir: string, contentDir: string, navigationFile: string } | null}
 */
export const findOlibiaWebDocs = repoRoot => {
  const webDir = resolve(process.env.OLIBIA_WEB_DIR ?? join(repoRoot, '..', 'olibia-web'));
  const moduleDir = join(webDir, DOCS_MODULE_PATH);
  const contentDir = join(moduleDir, 'content', 'docs');
  const navigationFile = join(moduleDir, 'models', 'navigation.ts');
  if (!existsSync(contentDir) || !existsSync(navigationFile)) return null;
  return { webDir, moduleDir, contentDir, navigationFile };
};
