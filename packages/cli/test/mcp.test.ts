import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { APPS_MCP_PACKAGE, findAppsMcp, loadAppsMcp } from '../src/mcp';
import { cleanupProjects, createProject, runCli, tempDir, write } from './helpers';

afterEach(cleanupProjects);

/** The address of a command file inside `dir`. The file itself does not need to exist. */
const commandIn = (dir: string): string => pathToFileURL(join(dir, 'cli.js')).href;

/** A stand-in for the server: it remembers how it was started. */
const serverSource = (name: string): string =>
  `export const startStdioServer = async options => { globalThis.__startedAppsMcp = { name: ${JSON.stringify(name)}, ...options }; };\n`;

const started = (): unknown => (globalThis as { __startedAppsMcp?: unknown }).__startedAppsMcp;

/** A folder laid out like `dist/cli/` inside the published package. */
const withBundledServer = (dir: string): void => {
  write(dir, 'package.json', '{ "type": "module" }\n');
  write(dir, 'apps-mcp/server.js', serverSource('bundled'));
};

/** A folder where the workspace package can be resolved from the command. */
const withWorkspacePackage = (dir: string): void => {
  write(dir, `node_modules/${APPS_MCP_PACKAGE}/package.json`, '{ "name": "@olibia-internal/apps-mcp", "type": "module", "exports": { ".": { "default": "./index.js" } } }\n');
  write(dir, `node_modules/${APPS_MCP_PACKAGE}/index.js`, serverSource('workspace'));
};

describe('findAppsMcp', () => {
  it('finds the server that travels next to the command', () => {
    const dir = tempDir();
    withBundledServer(dir);

    expect(findAppsMcp(commandIn(dir))).toEqual({
      source: 'bundled',
      url: pathToFileURL(join(dir, 'apps-mcp', 'server.js')).href
    });
  });

  it('falls back to the workspace package', () => {
    const dir = tempDir();
    withWorkspacePackage(dir);

    expect(findAppsMcp(commandIn(dir))).toEqual({
      source: 'workspace',
      url: pathToFileURL(join(dir, 'node_modules', '@olibia-internal', 'apps-mcp', 'index.js')).href
    });
  });

  it('prefers the bundled server when both exist', () => {
    const dir = tempDir();
    withBundledServer(dir);
    withWorkspacePackage(dir);

    expect(findAppsMcp(commandIn(dir))?.source).toBe('bundled');
  });

  it('finds nothing when the server is in neither place', () => {
    expect(findAppsMcp(commandIn(tempDir()))).toBeNull();
  });
});

describe('loadAppsMcp', () => {
  it('loads the bundled server and starts it with the options of the command', async () => {
    const dir = tempDir();
    withBundledServer(dir);

    const server = await loadAppsMcp(commandIn(dir));
    await server?.startStdioServer({ cwd: '/app', version: '1.2.3' });

    expect(started()).toEqual({ name: 'bundled', cwd: '/app', version: '1.2.3' });
  });

  it('loads the workspace package when nothing is bundled', async () => {
    const dir = tempDir();
    withWorkspacePackage(dir);

    const server = await loadAppsMcp(commandIn(dir));
    await server?.startStdioServer({ cwd: '/app', version: '1.2.3' });

    expect(started()).toEqual({ name: 'workspace', cwd: '/app', version: '1.2.3' });
  });

  it('returns nothing when the server is not installed', async () => {
    expect(await loadAppsMcp(commandIn(tempDir()))).toBeNull();
  });

  it('says so when the server is there but cannot be loaded', async () => {
    const broken = tempDir();
    write(broken, 'package.json', '{ "type": "module" }\n');
    write(broken, 'apps-mcp/server.js', "throw new Error('missing data');\n");
    await expect(loadAppsMcp(commandIn(broken))).rejects.toThrow(/está instalado pero no se pudo cargar: missing data/);

    const empty = tempDir();
    write(empty, 'package.json', '{ "type": "module" }\n');
    write(empty, 'apps-mcp/server.js', 'export const somethingElse = 1;\n');
    await expect(loadAppsMcp(commandIn(empty))).rejects.toThrow(/no trae `startStdioServer`/);
  });
});

describe('olibia mcp', () => {
  it('says the MCP server is not installed, without touching the standard output', async () => {
    // From the sources of this package the server is in neither place: it is not next to
    // the command, and the CLI cannot depend on the package that depends on it.
    const { code, stdout, stderr } = await runCli(['mcp'], { cwd: createProject() });

    expect(code).toBe(3);
    expect(stdout).toBe('');
    expect(stderr).toContain('El MCP Olibia: Creador de Apps todavía no está instalado');
  });
});
