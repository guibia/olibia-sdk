import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Checks the package as it is published: what `scripts/build.mjs` leaves in
// `dist/`. Build it first: corepack pnpm --filter olibia build

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const dist = join(packageRoot, 'dist');
const require = createRequire(import.meta.url);

interface PackageManifest {
  version: string;
  bin: Record<string, string>;
  files: string[];
  exports: Record<string, string | { types?: string; default?: string }>;
  dependencies: Record<string, string>;
  peerDependencies: Record<string, string>;
  publishConfig: { access: string; provenance: boolean };
  license: string;
}

const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as PackageManifest;

const filesUnder = (directory: string): string[] =>
  readdirSync(directory).flatMap(name => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });

const node = (args: string[], cwd = packageRoot): string =>
  execFileSync(process.execPath, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** The relative modules a built file imports, followed through its chunks. */
const reachableFrom = (entry: string): string[] => {
  const seen = new Set<string>();
  const pending = [entry];
  while (pending.length > 0) {
    const file = pending.pop();
    if (!file || seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/from\s*["'](\.[^"']+)["']/g)) {
      if (match[1]) pending.push(resolve(dirname(file), match[1]));
    }
  }
  return [...seen];
};

describe('the built package', () => {
  it('has been built', () => {
    expect(existsSync(join(dist, 'index.js')), 'run: corepack pnpm --filter olibia build').toBe(true);
  });

  it('ships every file its manifest names', () => {
    const targets = Object.values(manifest.exports).flatMap(target =>
      typeof target === 'string' ? [target] : [target.types, target.default].filter((path): path is string => path !== undefined)
    );
    for (const target of [...targets, ...Object.values(manifest.bin)]) {
      expect(existsSync(join(packageRoot, target)), target).toBe(true);
    }
    for (const entry of manifest.files) expect(existsSync(join(packageRoot, entry)), entry).toBe(true);
    expect(Object.keys(manifest.exports)).toEqual([
      '.',
      './client',
      './server',
      './testing',
      './globals',
      './components.json',
      './package.json'
    ]);
    expect(manifest.publishConfig).toEqual({ access: 'public', provenance: true });
    expect(manifest.license).toBe('UNLICENSED');
  });

  it('does not name anything that is not published', () => {
    const own = filesUnder(dist).filter(file => !file.startsWith(join(dist, 'cli')));
    for (const file of own) {
      const source = readFileSync(file, 'utf8');
      expect(source.includes('@olibia-internal/'), file).toBe(false);
      expect(/from ["']zod["']/.test(source), file).toBe(false);
    }
  });

  it('declares what its code imports from outside', () => {
    const declared = new Set([...Object.keys(manifest.dependencies), ...Object.keys(manifest.peerDependencies)]);
    const imported = new Set<string>();
    for (const file of filesUnder(dist).filter(path => path.endsWith('.js') && !path.startsWith(join(dist, 'cli')))) {
      for (const match of readFileSync(file, 'utf8').matchAll(/from\s*["']([^."'][^"']*)["']/g)) {
        const [scopeOrName = '', name = ''] = (match[1] ?? '').split('/');
        imported.add(scopeOrName.startsWith('@') ? `${scopeOrName}/${name}` : scopeOrName);
      }
    }

    expect([...imported].sort()).toEqual(['react', 'react-reconciler']);
    for (const name of imported) expect(declared.has(name), name).toBe(true);
    // The command leaves these outside its bundle: the package has to bring them.
    const cli = readFileSync(join(dist, 'cli/cli.js'), 'utf8');
    for (const match of cli.matchAll(/from\s*["']([a-z@][^"']*)["']/g)) {
      const name = match[1] ?? '';
      if (name.startsWith('node:') || name === 'olibia' || name.startsWith('olibia/')) continue;
      expect(declared.has(name), `the command imports ${name}`).toBe(true);
    }
  });

  it('keeps React out of what the code of an app and of a server imports', () => {
    for (const entry of ['index.js', 'client.js', 'server.js']) {
      for (const file of reachableFrom(join(dist, entry))) {
        expect(/from\s*["'](react|react-reconciler|scheduler)(\/[^"']*)?["']/.test(readFileSync(file, 'utf8')), file).toBe(false);
      }
    }
  });

  it('keeps `Register` in a file of its own, re-exported with a star', () => {
    const index = readFileSync(join(dist, 'index.d.ts'), 'utf8');

    expect(index).toContain("export * from './register.js';");
    expect(readFileSync(join(dist, 'register.d.ts'), 'utf8')).toMatch(/export interface Register \{\s*\}/);
  });

  it('loads every public entry in plain Node, by its name, and renders an app', () => {
    const output = JSON.parse(node(['scripts/smoke-dist.mjs'])) as Record<string, unknown>;

    expect(output).toEqual({
      entries: {
        olibia: [
          'Extensions',
          'OlibiaError',
          'SDK_INFO',
          'SDK_VERSION',
          'ServerFunctionsUnavailableError',
          'Settings',
          'UnavailableError',
          'defineConfig',
          'isOlibiaError',
          'registerApp'
        ],
        client: expect.any(Number),
        server: [
          'Headers',
          'Request',
          'Response',
          'SERVER_GLOBAL',
          'Settings',
          'createWebhookHandler',
          'deleteWebhookHandler',
          'fetch',
          'getAppToken',
          'getCurrentUser',
          'getUserConnection',
          'getUserToken',
          'getWorkspaceConnection',
          'kv',
          'listWebhookHandlers',
          'process',
          'timingSafeEqual',
          'updateWebhookHandler'
        ],
        testing: ['createTestHost', 'render']
      },
      version: manifest.version,
      catalog: expect.stringMatching(/^[a-f0-9]{64}$/),
      surfaces: ['page:smoke'],
      tree: [
        {
          type: 'section',
          props: { title: 'Smoke' },
          children: [
            { type: 'text', props: { variant: 'body', content: 'Hello Acme' } },
            { type: 'button', props: { label: 'Click' }, events: ['onClick'] }
          ]
        }
      ],
      toasts: [{ title: 'Clicked' }],
      treeErrors: [],
      info: { version: manifest.version, runtime: 1, protocol: 1, catalog: expect.stringMatching(/^[a-f0-9]{64}$/) },
      // The errors of every entry are the same classes.
      serverError: { isOlibiaError: true, code: 'server_functions_unavailable', name: 'ServerFunctionsUnavailableError' },
      clientError: { sameClass: true, code: 'unavailable' },
      serverResponse: 200,
      serverHeader: 'application/json',
      query: { $query: 'records', spec: { object: 'invoice' } },
      destination: { kind: 'appPage', slug: 'smoke' }
    });
  });

  it('runs its command', () => {
    expect(node(['bin/olibia.js', '--version']).trim()).toBe(manifest.version);
  });

  it('type-checks an app written against the published types', () => {
    // The sample app resolves `olibia` the way a real project does: from its node_modules.
    const modules = join(packageRoot, 'type-tests/node_modules');
    mkdirSync(modules, { recursive: true });
    if (!existsSync(join(modules, 'olibia'))) symlinkSync(packageRoot, join(modules, 'olibia'), 'dir');

    // What the command writes for a project with one page and one record tab.
    mkdirSync(join(packageRoot, 'type-tests/.olibia'), { recursive: true });
    writeFileSync(
      join(packageRoot, 'type-tests/.olibia/register.d.ts'),
      [
        '// Generado por olibia. No se edita: sale de las carpetas de src/app.',
        "import 'olibia';",
        '',
        "declare module 'olibia' {",
        '  interface Register {',
        "    pageSlug: 'summary';",
        "    recordTabId: 'collections';",
        '  }',
        '}',
        ''
      ].join('\n')
    );

    let output = '';
    try {
      output = node([require.resolve('typescript/bin/tsc'), '-p', 'type-tests/tsconfig.json']);
    } catch (error) {
      const failed = error as { stdout?: string; stderr?: string };
      output = `${failed.stdout ?? ''}${failed.stderr ?? ''}` || 'tsc failed';
    }

    // Any line here is a type error in the sample app, or an expected error that did not happen.
    expect(output.trim()).toBe('');
  });
});
