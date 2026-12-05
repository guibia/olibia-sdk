import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createAppsMcpServer, createSession, type AppsMcpTool, type Session } from '../src/index';

const here = dirname(fileURLToPath(import.meta.url));

/** The sample projects of the CLI: a small app and stub `olibia` and `react` packages. */
const CLI_FIXTURES = join(here, '..', '..', 'cli', 'test', 'fixtures');

export const VERSION = '9.9.9';

const created: string[] = [];

/** An empty temporary directory, removed by `cleanup`. */
export const tempDir = (prefix = 'olibia-apps-mcp-'): string => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  created.push(dir);
  return dir;
};

/** Copies the CLI's sample app to a temporary directory, with the stub packages in its `node_modules`. */
export const createProject = (): string => {
  const root = tempDir();
  cpSync(join(CLI_FIXTURES, 'basic'), root, { recursive: true });
  cpSync(join(CLI_FIXTURES, 'stubs', 'olibia'), join(root, 'node_modules', 'olibia'), { recursive: true });
  cpSync(join(CLI_FIXTURES, 'stubs', 'react'), join(root, 'node_modules', 'react'), { recursive: true });
  return root;
};

export const write = (root: string, file: string, content: string): void => {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};

export const read = (root: string, file: string): string => readFileSync(join(root, file), 'utf8');

/** Replaces text in a project file. Fails if the text is not there, so a test never passes by accident. */
export const replaceIn = (root: string, file: string, search: string, replacement: string): void => {
  const content = read(root, file);
  if (!content.includes(search)) throw new Error(`"${search}" is not in ${file}`);
  write(root, file, content.replace(search, replacement));
};

export interface ToolCall {
  isError: boolean;
  /** The structured content of the result. */
  data: Record<string, unknown>;
  /** The text of the result. */
  text: string;
}

export interface Connection {
  client: Client;
  session: Session;
  call(name: string, args?: Record<string, unknown>): Promise<ToolCall>;
}

const closers: (() => Promise<void>)[] = [];

/** Starts a server with the given tools and connects a client to it, in memory. */
export const connect = async (
  tools: readonly AppsMcpTool[],
  options: { cwd?: string | null; session?: Session; siteUrl?: string } = {}
): Promise<Connection> => {
  const session = options.session ?? createSession();
  const server = createAppsMcpServer({ tools, version: VERSION, cwd: options.cwd ?? null, session, siteUrl: options.siteUrl ?? null });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: 'apps-mcp-tests', version: '0.0.0' });
  await client.connect(clientTransport);
  closers.push(async () => {
    await client.close();
    await server.close();
  });
  // Listing the tools makes the client check every structured result against its output schema.
  await client.listTools();

  const call = async (name: string, args: Record<string, unknown> = {}): Promise<ToolCall> => {
    const result = await client.callTool({ name, arguments: args });
    const content = Array.isArray(result.content) ? (result.content as { type: string; text?: string }[]) : [];
    return {
      isError: result.isError === true,
      data: (result.structuredContent ?? {}) as Record<string, unknown>,
      text: content.map(item => item.text ?? '').join('\n')
    };
  };
  return { client, session, call };
};

export const cleanup = async (): Promise<void> => {
  for (const close of closers.splice(0)) await close().catch(() => undefined);
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
};
