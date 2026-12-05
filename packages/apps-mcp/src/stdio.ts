import { resolve } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createAppsMcpServer } from './server';
import { KNOWLEDGE_TOOLS } from './tools/knowledge';
import { PROJECT_TOOLS } from './tools/local';
import type { AppsMcpTool } from './tools/types';

// ── El servidor local ───────────────────────────────────────────────────────
//
// Lo arranca el editor con `olibia mcp` y habla por la entrada y la salida
// estándar. Trae todas las herramientas: las de consulta y las que trabajan
// sobre la app en el disco.

/** Todas las herramientas del servidor local, en el orden en que se usan. */
export const LOCAL_TOOLS: readonly AppsMcpTool[] = [...KNOWLEDGE_TOOLS, ...PROJECT_TOOLS];

export interface StdioServerOptions {
  /** La carpeta de la app: de ahí no salen las rutas relativas. */
  cwd: string;
  /** La versión del paquete `olibia`. */
  version: string;
  /** La dirección pública del sitio de documentación, si se conoce. */
  siteUrl?: string | null;
}

/** La dirección del sitio que configuró quien arrancó el servidor. */
const SITE_URL_ENV = 'OLIBIA_DOCS_URL';

/**
 * Arranca el MCP Olibia: Creador de Apps sobre stdio. La promesa se cumple
 * cuando el cliente cierra la conexión: `olibia mcp` termina ahí.
 *
 * La salida estándar es del protocolo: acá nada escribe en ella.
 */
export const startStdioServer = async (options: StdioServerOptions): Promise<void> => {
  const server = createAppsMcpServer({
    tools: LOCAL_TOOLS,
    version: options.version,
    cwd: resolve(options.cwd),
    siteUrl: options.siteUrl ?? process.env[SITE_URL_ENV] ?? null
  });
  const transport = new StdioServerTransport();
  const closed = new Promise<void>(done => {
    transport.onclose = () => done();
    // El cliente cerró su lado: no queda nadie a quien responder.
    process.stdin.once('end', () => done());
    process.stdin.once('close', () => done());
  });
  await server.connect(transport);
  await closed;
  await server.close().catch(() => undefined);
};
