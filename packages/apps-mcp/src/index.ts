// MCP Olibia: Creador de Apps. Le enseña el SDK a un agente de programación y
// le da herramientas para crear, validar y empaquetar una app.
//
// Esta entrada es la del servidor local (usa Node). La del remoto, que solo
// trae las herramientas de consulta y no importa nada de Node, es
// `@olibia-internal/apps-mcp/remote`.

export { startStdioServer, LOCAL_TOOLS } from './stdio';
export type { StdioServerOptions } from './stdio';

export { createRemoteHandler, REMOTE_TOOLS } from './remote';
export type { RemoteHandlerOptions } from './remote';

export { createAppsMcpServer, SERVER_NAME, SERVER_TITLE } from './server';
export type { AppsMcpServerOptions } from './server';

export { KNOWLEDGE_TOOLS } from './tools/knowledge';
export { PROJECT_TOOLS } from './tools/local';
export { createSession, ToolError, LEARN_TOOL } from './tools/types';
export type { AppsMcpTool, Session, ToolContext, ToolGroup } from './tools/types';

export { TOOL_GUIDE, MAX_VALIDATION_ATTEMPTS } from './content/tool-guide';
export { FEEDBACK_FILE } from './tools/feedback';
