import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { LIMITS, parseManifest } from '@olibia-internal/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import { buildProject, compileProject } from '../src/build/build';
import { bundleServer } from '../src/build/bundle';
import { generateClientEntry, generateRegisterTypes, generateServerEntry } from '../src/build/entry';
import { readPackage } from '../src/build/package';
import { cleanupProjects, createProject, read, remove, replaceIn, write } from './helpers';

afterEach(cleanupProjects);

const CATALOG = 'c0ffee00'.repeat(8);

const text = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

interface Registered {
  extensions: { id: string; type: string; Widget?: () => unknown }[];
  pages: Record<string, { name: string }>;
  settings: { schema: unknown; page?: unknown } | null;
  catalog: string;
}

/** Evaluates a client bundle the way the Worker does: with the SDK global in place. */
const evaluate = (code: string) => {
  const registered: Registered[] = [];
  const serverCalls: [string, unknown[]][] = [];
  const identity = <T>(value: T): T => value;
  const sandbox = {
    __OLIBIA_SDK__: {
      React: { useState: <T>(value: T): [T, () => void] => [value, () => undefined] },
      jsxRuntime: { jsx: (type: unknown, props: unknown) => ({ type, props }), jsxs: (type: unknown, props: unknown) => ({ type, props }) },
      shared: {
        Extensions: { defineExtension: identity, definePage: identity },
        Settings: {
          string: () => ({ kind: 'string' }),
          number: () => ({ kind: 'number' }),
          boolean: () => ({ kind: 'boolean' }),
          defineWorkspaceSchema: (fields: unknown) => ({ fields }),
          defineWorkspacePage: (schema: unknown, Page: unknown) => ({ schema, Page })
        },
        registerApp: (app: Registered) => void registered.push(app)
      },
      client: {
        Section: 'Section',
        Typography: { Body: 'Typography.Body' },
        showToast: () => Promise.resolve(),
        callServerFunction: (fn: string, args: unknown[]) => {
          serverCalls.push([fn, args]);
          return Promise.resolve(null);
        }
      }
    }
  };
  runInNewContext(code, { ...sandbox, globalThis: sandbox });
  return { registered, serverCalls };
};

describe('generated entries', () => {
  it('imports every discovered file and registers it once', async () => {
    const { project } = await compileProject(createProject());

    expect(generateClientEntry(project.discovery, CATALOG)).toBe(
      [
        '// Generado por olibia. No se edita: sale de las carpetas de src/app.',
        "import { registerApp } from 'olibia';",
        'import extension0 from "./src/app/extensions/history/extension.tsx";',
        'import extension1 from "./src/app/extensions/panel/balance/extension.tsx";',
        'import extension2 from "./src/app/extensions/start/extension.tsx";',
        'import page0 from "./src/app/pages/summary/page.tsx";',
        'import settingsSchema from "./src/app/settings/schema.ts";',
        'import settingsPage from "./src/app/settings/page.tsx";',
        '',
        'registerApp({',
        '  extensions: [extension0, extension1, extension2],',
        '  pages: { "summary": page0 },',
        '  settings: { schema: settingsSchema, page: settingsPage },',
        `  catalog: "${CATALOG}"`,
        '});',
        ''
      ].join('\n')
    );
    expect(generateServerEntry(project.discovery)).toContain('"lib/balance": fn0');
  });

  it('writes the page slugs and the record tab ids as types', async () => {
    const root = createProject();
    const { project } = await compileProject(root);

    expect(generateRegisterTypes(project.discovery)).toContain("pageSlug: \"summary\";");
    expect(read(root, '.olibia/register.d.ts')).toContain('recordTabId: "collection-history";');
    expect(read(root, '.olibia/.gitignore')).toBe('*\n');
  });
});

describe('client bundle', () => {
  it('is a script that takes react and the SDK from the runtime global', async () => {
    const { client, issues } = await compileProject(createProject());
    const code = text(client?.code);

    expect(issues).toEqual([]);
    expect(code).toContain('globalThis.__OLIBIA_SDK__.React');
    expect(code).toContain('globalThis.__OLIBIA_SDK__.jsxRuntime');
    expect(code).toContain('globalThis.__OLIBIA_SDK__.shared');
    expect(code).toContain('globalThis.__OLIBIA_SDK__.client');
    // A classic script: `importScripts` cannot load a module.
    expect(code).not.toMatch(/^\s*(import|export)\s/m);
    expect(code).not.toContain('node_modules');
    expect(client?.inputs).toContain('src/app/pages/summary/page.tsx');
  });

  it('registers the app when it is evaluated', async () => {
    const { client } = await compileProject(createProject());

    const { registered } = evaluate(text(client?.code));

    expect(registered).toHaveLength(1);
    expect(registered[0]?.extensions.map(extension => `${extension.type}:${extension.id}`)).toEqual([
      'record-tab:collection-history',
      'record-widget:balance',
      'record-action:start-collection'
    ]);
    expect(Object.keys(registered[0]?.pages ?? {})).toEqual(['summary']);
    expect(registered[0]?.settings).toMatchObject({ schema: { fields: { grace_days: { kind: 'number' } } } });
    expect(registered[0]?.catalog).toBe(CATALOG);
  });

  it('replaces a server function with a call through the bridge', async () => {
    const { client } = await compileProject(createProject());
    const code = text(client?.code);

    expect(code).not.toContain('only-on-the-server');
    expect(code).not.toContain('ERP unavailable');

    const { registered, serverCalls } = evaluate(code);
    registered[0]?.extensions.find(extension => extension.id === 'balance')?.Widget?.();
    expect(serverCalls).toEqual([['lib/balance', ['900123456']]]);
  });

  it('keeps the server functions in a separate Node bundle', async () => {
    const root = createProject();
    const { project } = await compileProject(root);

    const { code, issues } = await bundleServer({ root, discovery: project.discovery, mode: 'development' });

    expect(issues).toEqual([]);
    expect(text(code ?? undefined)).toContain('only-on-the-server');
    expect(text(code ?? undefined)).toContain('from "olibia/server"');
    expect(text(code ?? undefined)).toContain('export {');
  });

  it('fails when a copy of React ends up inside', async () => {
    const root = createProject();
    write(root, 'node_modules/react/cjs/react.production.js', 'exports.internals = "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE";\n');
    write(root, 'node_modules/fancy-ui/package.json', '{ "name": "fancy-ui", "main": "index.js" }\n');
    write(root, 'node_modules/fancy-ui/index.js', "module.exports = require('react/cjs/react.production.js');\n");
    replaceIn(root, 'src/app/pages/summary/page.tsx', "import { Extensions } from 'olibia';", "import { Extensions } from 'olibia';\nimport 'fancy-ui';");

    const { client, issues } = await compileProject(root);

    expect(client).toBeNull();
    expect(issues).toMatchObject([{ code: 'react_in_bundle', severity: 'error' }]);
    expect(issues[0]?.message).toContain('fancy-ui');
  });

  it('fails for react-dom, for olibia/server on the client and for eval', async () => {
    const dom = createProject();
    replaceIn(dom, 'src/app/pages/summary/page.tsx', "import { Extensions } from 'olibia';", "import { Extensions } from 'olibia';\nimport 'react-dom';");
    expect((await compileProject(dom)).issues).toMatchObject([
      { code: 'bundle_failed', file: 'src/app/pages/summary/page.tsx', line: 2 }
    ]);

    const server = createProject();
    replaceIn(server, 'src/app/pages/summary/page.tsx', "import { Extensions } from 'olibia';", "import { Extensions } from 'olibia';\nimport { getCurrentUser } from 'olibia/server';\nvoid getCurrentUser;");
    const [issue] = (await compileProject(server)).issues;
    expect(issue).toMatchObject({ code: 'bundle_failed', file: 'src/app/pages/summary/page.tsx', line: 2 });
    expect(issue?.message).toContain('*.server.ts');

    const evil = createProject();
    replaceIn(evil, 'src/app/pages/summary/page.tsx', 'const Page = () => (', "const sum = (0, eval)('1 + 1');\nvoid sum;\nconst Page = () => (");
    expect((await compileProject(evil)).issues).toMatchObject([{ code: 'eval_used' }]);
  });

  it('fails when the client code passes the size cap', async () => {
    const root = createProject();
    const filler = 'x'.repeat(LIMITS.clientBundleBytes + 1024);
    write(root, 'src/lib/big.ts', `export const big = ${JSON.stringify(filler)};\n`);
    replaceIn(root, 'src/app/pages/summary/page.tsx', "import { Extensions } from 'olibia';", "import { Extensions } from 'olibia';\nimport { big } from '../../../lib/big';\nvoid big.length;");

    const { issues } = await compileProject(root);

    expect(issues).toMatchObject([{ code: 'bundle_too_large', severity: 'error' }]);
  });

  it('minifies dependencies and leaves the code of the app readable', async () => {
    const root = createProject();
    write(root, 'node_modules/tiny-math/package.json', '{ "name": "tiny-math", "main": "index.js" }\n');
    write(
      root,
      'node_modules/tiny-math/index.js',
      'exports.addAllTheNumbers = function (firstNumber, secondNumber) {\n  // A comment that minification removes.\n  const resultOfTheSum = firstNumber + secondNumber;\n  return resultOfTheSum;\n};\n'
    );
    replaceIn(
      root,
      'src/app/pages/summary/page.tsx',
      "import { Extensions } from 'olibia';",
      "import { Extensions } from 'olibia';\nimport { addAllTheNumbers } from 'tiny-math';\nconst readableTotalOfTheApp = addAllTheNumbers(1, 2);\nvoid readableTotalOfTheApp;"
    );

    const production = text((await compileProject(root, { mode: 'production' })).client?.code);
    const development = text((await compileProject(root, { mode: 'development' })).client?.code);

    expect(production).toContain('readableTotalOfTheApp');
    expect(production).not.toContain('resultOfTheSum');
    expect(development).toContain('resultOfTheSum');
  });
});

describe('manifest', () => {
  it('passes the schema of the protocol and describes the app', async () => {
    const { manifest, manifestJson, client } = await compileProject(createProject());

    expect(parseManifest(JSON.parse(manifestJson ?? '{}'))).toMatchObject({ ok: true });
    expect(manifest).toEqual({
      manifestVersion: 1,
      slug: 'cobros',
      name: 'Cobros',
      description: 'Saldo y gestión de cobro de cada empresa',
      icon: { name: 'wallet', color: 'green' },
      version: '1.2.0',
      sdk: { version: '9.9.9', runtime: 1, protocol: 1, catalog: CATALOG },
      scopes: ['records:read', 'records:write'],
      permittedHosts: {
        fetch: ['https://erp.example.com/api/'],
        images: ['https://cdn.example.com'],
        links: ['https://erp.example.com']
      },
      connections: [{ key: 'erp', label: 'ERP', kind: 'secret', scope: 'workspace' }],
      extensions: [
        { type: 'record-tab', id: 'collection-history', label: 'Cobranza', objects: ['company', 'deal'] },
        { type: 'record-widget', id: 'balance', label: 'Saldo', objects: ['company'] },
        { type: 'record-action', id: 'start-collection', label: 'Iniciar cobranza', icon: 'play', objects: ['company'] }
      ],
      pages: [{ slug: 'summary', name: 'Resumen de cobros', icon: 'chart', variant: 'full' }],
      settings: { fields: { grace_days: 'number', notify_by_email: 'boolean', sender: 'string' }, hasPage: true },
      server: { functions: ['lib/balance'] },
      bundle: { file: 'client.js', sha256: client?.sha256, bytes: client?.bytes }
    });
  });

  it('leaves settings and server empty when the app has none', async () => {
    const root = createProject();
    remove(root, 'src/app/settings');
    remove(root, 'src/lib/balance.server.ts');
    write(
      root,
      'src/app/extensions/panel/balance/extension.tsx',
      "import { Extensions } from 'olibia';\nimport { Typography } from 'olibia/client';\nconst Widget = () => <Typography.Body>Saldo</Typography.Body>;\nexport default Extensions.defineExtension({ type: 'record-widget', id: 'balance', label: 'Saldo', Widget });\n"
    );

    const { manifest, issues } = await compileProject(root);

    expect(issues).toEqual([]);
    expect(manifest).toMatchObject({ settings: null, server: null });
    expect(manifest?.extensions.find(extension => extension.id === 'balance')).toEqual({
      type: 'record-widget',
      id: 'balance',
      label: 'Saldo'
    });
  });
});

describe('manifest groups', () => {
  it('carries the group of a record action, and only where one is declared', async () => {
    const root = createProject();
    replaceIn(root, 'src/app/extensions/start/extension.tsx', "objects: ['company'],", "objects: ['company'],\n  group: 'Cobranza',");

    const { manifest, manifestJson, issues } = await compileProject(root);

    expect(issues).toEqual([]);
    expect(parseManifest(JSON.parse(manifestJson ?? '{}'))).toMatchObject({ ok: true });
    expect(manifest?.extensions.find(extension => extension.id === 'start-collection')).toEqual({
      type: 'record-action',
      id: 'start-collection',
      label: 'Iniciar cobranza',
      icon: 'play',
      objects: ['company'],
      group: 'Cobranza'
    });
    expect(manifest?.extensions.filter(extension => extension.group !== undefined)).toHaveLength(1);
  });
});

describe('package', () => {
  it('is a zip with the manifest and the client code, and the manifest carries the hash', async () => {
    const root = createProject();

    const result = await buildProject(root);

    expect(result.ok).toBe(true);
    expect(result.packagePath).toBe(join(root, 'dist', 'cobros-1.2.0.olibia'));
    const files = readPackage(readFileSync(result.packagePath ?? ''));
    expect(Object.keys(files).sort()).toEqual(['client.js', 'manifest.json']);

    const parsed = parseManifest(JSON.parse(text(files['manifest.json'])));
    if (!parsed.ok) throw new Error('The packaged manifest does not parse.');
    const client = files['client.js'] ?? new Uint8Array();
    expect(parsed.manifest.bundle?.bytes).toBe(client.byteLength);
    expect(parsed.manifest.bundle?.sha256).toBe(createHash('sha256').update(client).digest('hex'));
  });

  it('packages an app with no interface as the manifest alone', async () => {
    const root = createProject();
    remove(root, 'src/app');
    replaceIn(root, 'olibia.config.ts', 'connections:', 'appToken: true,\n  connections:');

    const result = await buildProject(root);

    expect(result.issues.filter(issue => issue.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.client).toBeNull();
    const files = readPackage(readFileSync(result.packagePath ?? ''));
    expect(Object.keys(files)).toEqual(['manifest.json']);
    const parsed = parseManifest(JSON.parse(text(files['manifest.json'])));
    if (!parsed.ok) throw new Error('The packaged manifest does not parse.');
    expect(parsed.manifest).toMatchObject({ appToken: true, bundle: null, extensions: [], pages: [] });
  });

  it('does not package an app with no interface that does not use the API on its own', async () => {
    const root = createProject();
    remove(root, 'src/app');

    const result = await buildProject(root);

    expect(result.ok).toBe(false);
    expect(result.issues).toMatchObject([{ code: 'app_has_no_surfaces' }]);
  });

  it('gives the same bytes for the same code', async () => {
    const root = createProject();

    const first = await buildProject(root, { write: false });
    const second = await buildProject(root, { write: false });

    expect(first.packageBytes).toEqual(second.packageBytes);
    expect(existsSync(join(root, 'dist'))).toBe(false);
  });

  it('does not package a project with errors', async () => {
    const root = createProject();
    replaceIn(root, 'src/app/extensions/start/extension.tsx', "id: 'start-collection'", "id: 'Start'");

    const result = await buildProject(root);

    expect(result).toMatchObject({ ok: false, packagePath: null, packageBytes: null });
    expect(existsSync(join(root, 'dist'))).toBe(false);
  });
});
