import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { createTestHost, type TestHost } from 'olibia/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Builds the example with the real command and boots the resulting package
// in the same runtime that runs inside Olibia.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

interface Manifest {
  slug: string;
  extensions: { type: string; id: string }[];
  pages: { slug: string }[];
  settings: { fields: Record<string, string>; hasPage: boolean } | null;
  server: { functions: string[] } | null;
  permittedHosts: { fetch: string[] };
  connections: { key: string }[];
}

let manifest: Manifest;
let host: TestHost;

const text = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

beforeAll(async () => {
  const sdk = dirname(require.resolve('olibia/package.json'));
  const output = execFileSync(process.execPath, [join(sdk, 'bin', 'olibia.js'), 'build', '--json'], { cwd: root, encoding: 'utf8' });
  const report = JSON.parse(output) as { ok: boolean; package: { path: string } };
  expect(report.ok).toBe(true);
  const files = unzipSync(readFileSync(report.package.path));
  manifest = JSON.parse(text(files['manifest.json'])) as Manifest;
  host = await createTestHost({
    bundle: text(files['client.js']),
    // Generous: the whole repo is tested in parallel, and a wait that is cut short says nothing about the app.
    waitTimeoutMs: 20_000,
    handlers: {
      'data.aggregate': () => ({ points: [], total: 1_250_000 })
    }
  });
});

afterAll(async () => {
  await host?.dispose();
});

describe('cobranza', () => {
  it('declares every place an app can have', () => {
    expect(manifest.pages.map(page => page.slug)).toEqual(['resumen']);
    expect(manifest.extensions.map(extension => extension.type).sort()).toEqual([
      'bulk-record-action',
      'command',
      'object-action',
      'record-action',
      'record-tab',
      'record-widget'
    ]);
    expect(manifest.settings).toEqual({
      fields: { default_installments: 'number', notify_owner: 'boolean', erp_account: 'string' },
      hasPage: true
    });
    expect(manifest.server).toEqual({ functions: ['lib/payment-plan'] });
    expect(manifest.permittedHosts.fetch).toEqual(['https://erp.example.com/api/']);
    expect(manifest.connections.map(connection => connection.key)).toEqual(['erp']);
  });

  it('boots in the runtime and registers exactly the places of its manifest', () => {
    const declared = [
      ...manifest.pages.map(page => `page:${page.slug}`),
      ...manifest.extensions.map(extension => `${extension.type}:${extension.id}`)
    ];

    expect(host.errors).toEqual([]);
    expect([...host.ready.surfaces].sort()).toEqual([...declared].sort());
  });

  it('paints its page with the figures, the chart and a table that Olibia fills', async () => {
    const page = await host.openPage('resumen');
    await page.waitFor(current => current.byType('table') !== undefined);

    expect(page.byText('Cartera total')).toBeDefined();
    expect(page.byType('chart')?.props.query).toMatchObject({ $query: 'aggregate', spec: { object: 'deal' } });
    expect(page.byType('table')?.props.query).toMatchObject({ $query: 'records', spec: { object: 'deal', limit: 15 } });
    expect(page.treeErrors).toEqual([]);
  });

  it('asks the ERP for the balance through a signed call to a declared host', async () => {
    const widget = await host.openExtension('saldo', { record: { object: 'company', recordId: 'rec_1' } });
    await widget.waitFor(current => current.byType('alert') !== undefined);

    const [request] = host.requestsOf('fetch.signed');
    expect(request).toMatchObject({ url: 'https://erp.example.com/api/saldos/rec_1', connection: 'erp' });
    // Without a backend the call answers «not yet»: the widget says so instead of failing.
    expect(widget.byText('Saldo del ERP')).toBeDefined();
  });
});
