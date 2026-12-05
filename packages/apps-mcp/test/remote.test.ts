import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';
import { KNOWLEDGE_TOOLS, PROJECT_TOOLS } from '../src/index';
import { createRemoteHandler, REMOTE_TOOLS } from '../src/remote';

const URL_OF_SERVER = 'https://docs.example.com/mcp';

const handler = createRemoteHandler({ version: '9.9.9', siteUrl: 'https://docs.example.com' });

/** A JSON-RPC request sent straight to the handler, the way an HTTP client would. */
const post = async (body: unknown): Promise<{ status: number; headers: Headers; json: Record<string, unknown> }> => {
  const response = await handler(
    new Request(URL_OF_SERVER, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify(body)
    })
  );
  const text = await response.text();
  return { status: response.status, headers: response.headers, json: text === '' ? {} : (JSON.parse(text) as Record<string, unknown>) };
};

const clients: Client[] = [];

/** The SDK's own client, connected to the handler over Streamable HTTP. */
const connect = async (): Promise<Client> => {
  const transport = new StreamableHTTPClientTransport(new URL(URL_OF_SERVER), {
    fetch: (input, init) => handler(new Request(input instanceof URL ? input.href : input, init))
  });
  const client = new Client({ name: 'apps-mcp-remote-tests', version: '0.0.0' });
  await client.connect(transport);
  clients.push(client);
  return client;
};

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close().catch(() => undefined);
});

describe('the remote handler', () => {
  it('exposes only the learn and look-up tools, all of them read-only', async () => {
    const client = await connect();

    const { tools } = await client.listTools();
    const names = tools.map(tool => tool.name);

    expect(names).toEqual(KNOWLEDGE_TOOLS.map(tool => tool.name));
    expect(names).toEqual([
      'learn_olibia_apps',
      'get_build_ways',
      'search_docs',
      'fetch_doc',
      'list_components',
      'get_component',
      'get_extension_schema',
      'search_api',
      'get_api_operation',
      'list_actions'
    ]);
    for (const tool of tools) expect(tool.annotations?.readOnlyHint, tool.name).toBe(true);
    // No tool of the remote server touches the file system.
    expect(REMOTE_TOOLS.some(tool => tool.fileSystem)).toBe(false);
    for (const tool of PROJECT_TOOLS) expect(names).not.toContain(tool.name);
  });

  it('answers a tool call through the client of the SDK', async () => {
    const client = await connect();

    const result = await client.callTool({ name: 'get_component', arguments: { name: 'Stats' } });

    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ name: 'Stats', node_type: 'stats' });
  });

  it('introduces itself and says how to work without the project tools', async () => {
    const { status, headers, json } = await post({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } }
    });
    const result = json.result as { serverInfo: { name: string; version: string }; instructions: string; capabilities: Record<string, unknown> };

    expect(status).toBe(200);
    expect(headers.get('content-type')).toContain('application/json');
    expect(result.serverInfo).toMatchObject({ name: 'olibia-apps', version: '9.9.9' });
    expect(result.capabilities).toHaveProperty('tools');
    expect(result.instructions).toContain('Llama primero a `learn_olibia_apps`');
    expect(result.instructions).toContain('npx olibia validate --json');
    expect(result.instructions).not.toContain('`validate_app`');
  });

  it('keeps no session: every request stands on its own', async () => {
    const first = await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    const learn = await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'learn_olibia_apps', arguments: {} } });
    const after = await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_build_ways', arguments: {} } });

    expect(first.headers.get('mcp-session-id')).toBeNull();
    expect((first.json.result as { tools: unknown[] }).tools).toHaveLength(10);
    expect((learn.json.result as { structuredContent: { version: string } }).structuredContent.version).toBe('9.9.9');
    // The server cannot remember the call to `learn_olibia_apps`: the reminder stays, as a condition.
    const reminder = (after.json.result as { structuredContent: { reminder?: string } }).structuredContent.reminder;
    expect(reminder).toMatch(/^Si todavía no llamaste a `learn_olibia_apps`/);
  });

  it('gives the address of a page on the site', async () => {
    const { json } = await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'fetch_doc', arguments: { path: 'api/authentication' } } });

    expect((json.result as { structuredContent: { url: string } }).structuredContent.url).toBe('https://docs.example.com/api/authentication');
  });

  it('does not know the tools that work on a project', async () => {
    const { json } = await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'validate_app', arguments: {} } });
    const result = json.result as { isError?: boolean; content: { text: string }[] };

    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain('validate_app');
  });

  it('only accepts POST, and answers the preflight of a browser', async () => {
    const get = await handler(new Request(URL_OF_SERVER, { method: 'GET', headers: { Accept: 'text/event-stream' } }));
    const remove = await handler(new Request(URL_OF_SERVER, { method: 'DELETE' }));
    const options = await handler(new Request(URL_OF_SERVER, { method: 'OPTIONS' }));

    expect(get.status).toBe(405);
    expect(get.headers.get('allow')).toBe('POST, OPTIONS');
    expect(remove.status).toBe(405);
    expect(options.status).toBe(204);
    expect(options.headers.get('access-control-allow-origin')).toBe('*');
    expect(options.headers.get('access-control-allow-methods')).toBe('POST, OPTIONS');
  });

  it('rejects a body that is not JSON-RPC', async () => {
    const response = await handler(
      new Request(URL_OF_SERVER, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: 'not json'
      })
    );

    expect(response.status).toBe(400);
  });
});
