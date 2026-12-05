import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { getDataMeta } from './data';
import { createAppsMcpServer } from './server';
import { KNOWLEDGE_TOOLS } from './tools/knowledge';
import { createSession, type AppsMcpTool } from './tools/types';

// ── El servidor remoto ──────────────────────────────────────────────────────
//
// El mismo MCP Olibia: Creador de Apps por HTTP (Streamable HTTP), para
// montarlo en una dirección pública: el sitio de documentación lo sirve en
// `/mcp`. Solo trae las herramientas de aprender y de consultar: ninguna toca
// el disco.
//
// No guarda estado: cada pedido arma su servidor, responde y lo cierra. Por
// eso sirve en una función sin servidor, y por eso el recordatorio de
// `learn_olibia_apps` va siempre en condicional: el servidor no puede saber
// si el agente ya la llamó.
//
// Este archivo usa solo lo que existe en cualquier plataforma (`Request`,
// `Response`): no importa nada de Node.

/** Las herramientas del servidor remoto: aprender y consultar. */
export const REMOTE_TOOLS: readonly AppsMcpTool[] = KNOWLEDGE_TOOLS;

export { SERVER_NAME } from './server';

export interface RemoteHandlerOptions {
  /** La versión del paquete `olibia` de la que salen los datos. Por defecto, la de los datos. */
  version?: string;
  /** La dirección pública del sitio de documentación, sin barra final. */
  siteUrl?: string | null;
  /**
   * Los orígenes de navegador que pueden llamar. Por defecto, cualquiera: el
   * servidor solo lee datos públicos y no usa credenciales.
   */
  allowedOrigin?: string;
}

const CORS_HEADERS = (origin: string): Record<string, string> => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Max-Age': '86400'
});

const jsonRpcError = (status: number, message: string, headers: Record<string, string>): Response =>
  new Response(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers }
  });

const withHeaders = (response: Response, headers: Record<string, string>): Response => {
  const merged = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers)) merged.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: merged });
};

/**
 * Crea la función que atiende la dirección del Creador de Apps remoto. Recibe un
 * `Request` y devuelve un `Response`: sirve tal cual como `GET`, `POST`,
 * `DELETE` y `OPTIONS` de una ruta de Next.js.
 */
export const createRemoteHandler = (options: RemoteHandlerOptions = {}): ((request: Request) => Promise<Response>) => {
  const cors = CORS_HEADERS(options.allowedOrigin ?? '*');

  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') {
      // Sin estado no hay sesión que cerrar ni avisos que mandar por un canal abierto.
      return jsonRpcError(405, 'El MCP Olibia: Creador de Apps remoto solo acepta POST: no guarda sesiones.', { Allow: 'POST, OPTIONS', ...cors });
    }

    const server = createAppsMcpServer({
      tools: REMOTE_TOOLS,
      version: options.version ?? getDataMeta().sdkVersion,
      cwd: null,
      siteUrl: options.siteUrl ?? null,
      // `null`: el servidor no sabe si el agente ya llamó a `learn_olibia_apps`.
      session: createSession(null)
    });
    const transport = new WebStandardStreamableHTTPServerTransport({
      // Sin generador de sesiones, el transporte trabaja sin estado.
      sessionIdGenerator: undefined,
      // Una respuesta JSON por pedido: no hace falta dejar un canal abierto.
      enableJsonResponse: true
    });
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(request);
      return withHeaders(response, cors);
    } catch {
      return jsonRpcError(500, 'El MCP Olibia: Creador de Apps remoto no pudo atender el pedido.', cors);
    } finally {
      // El cuerpo ya está armado (respuesta JSON): se puede cerrar sin cortar nada.
      await transport.close().catch(() => undefined);
      await server.close().catch(() => undefined);
    }
  };
};
