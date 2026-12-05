import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { buildServerInstructions } from './content/learn';
import { createSession, type AppsMcpTool, type Session, type ToolContext } from './tools/types';

// ── El servidor ─────────────────────────────────────────────────────────────
//
// Un servidor es una lista de herramientas más lo que necesitan para correr.
// Los dos transportes (stdio y HTTP) arman el suyo con esta función: cambia
// qué herramientas reciben, no cómo se definen.

/** El nombre con el que el servidor se presenta. Es el de `.mcp.json` en una app nueva. */
export const SERVER_NAME = 'olibia-apps';
export const SERVER_TITLE = 'MCP Olibia: Creador de Apps';

export interface AppsMcpServerOptions {
  tools: readonly AppsMcpTool[];
  /** La versión del paquete `olibia`. */
  version: string;
  /** La carpeta donde arrancó el servidor. `null` si no toca el disco. */
  cwd: string | null;
  /** La dirección pública del sitio de documentación, para las direcciones de las páginas. */
  siteUrl?: string | null;
  /** Lo que el servidor recuerda de la sesión. Por defecto, una sesión nueva. */
  session?: Session;
}

export const createAppsMcpServer = (options: AppsMcpServerOptions): McpServer => {
  const toolNames = options.tools.map(tool => tool.name);
  const context: ToolContext = {
    session: options.session ?? createSession(),
    version: options.version,
    siteUrl: options.siteUrl ? options.siteUrl.replace(/\/+$/, '') : null,
    cwd: options.cwd,
    toolNames
  };
  const server = new McpServer(
    { name: SERVER_NAME, title: SERVER_TITLE, version: options.version },
    { instructions: buildServerInstructions(toolNames), capabilities: { tools: {} } }
  );
  for (const tool of options.tools) tool.register(server, context);
  return server;
};
