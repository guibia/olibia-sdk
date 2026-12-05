import { createRemoteHandler } from '@olibia-internal/apps-mcp/remote';
import { site } from '@/lib/site';

// El MCP Olibia: Creador de Apps remoto, en `/mcp`. Le enseña el SDK a un
// agente de programación (Claude Code, Cursor) sin instalar nada. Trae solo
// las herramientas de aprender y de consultar: la documentación, el catálogo
// de componentes, los lugares de una app y el índice de la API. Las que
// crean, validan y empaquetan una app trabajan sobre el disco y viven en el
// servidor local, `npx olibia mcp`.
//
// No guarda sesiones: cada pedido se atiende solo. Por eso acepta solo POST.
export const dynamic = 'force-dynamic';

const handler = createRemoteHandler({ siteUrl: site.url === '' ? null : site.url });

export { handler as GET, handler as POST, handler as DELETE, handler as OPTIONS };
