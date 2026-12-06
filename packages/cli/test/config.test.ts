import { afterEach, describe, expect, it } from 'vitest';
import { loadProject, isReady } from '../src/project/load';
import { cleanupProjects, createProject, remove, replaceIn, write } from './helpers';

afterEach(cleanupProjects);

const CONFIG = 'olibia.config.ts';

describe('loadProject', () => {
  it('reads the configuration, the version and the slug of the package', async () => {
    const project = await loadProject(createProject());

    expect(project.issues).toEqual([]);
    expect(isReady(project)).toBe(true);
    expect(project.slug).toBe('cobros');
    expect(project.version).toBe('1.2.0');
    expect(project.config).toEqual({
      slug: null,
      name: 'Cobros',
      description: 'Saldo y gestión de cobro de cada empresa',
      icon: { name: 'wallet', color: 'green' },
      scopes: ['records:read', 'records:write'],
      permittedHosts: {
        fetch: ['https://erp.example.com/api/'],
        images: ['https://cdn.example.com'],
        links: ['https://erp.example.com']
      },
      connections: [{ key: 'erp', label: 'ERP', kind: 'secret', scope: 'workspace' }],
      appToken: false
    });
    expect(project.sdk).toMatchObject({ version: '9.9.9', catalog: 'c0ffee00'.repeat(8), installed: true });
  });

  it('prefers the slug of the configuration over the package name', async () => {
    const root = createProject();
    replaceIn(root, CONFIG, "name: 'Cobros',", "slug: 'cartera',\n  name: 'Cobros',");

    expect((await loadProject(root)).slug).toBe('cartera');
  });

  it('reports invalid hosts, scopes and connections with their line', async () => {
    const root = createProject();
    replaceIn(root, CONFIG, "'https://erp.example.com/api/'", "'http://localhost:3000'");
    replaceIn(root, CONFIG, "'records:write'", "'Records.Write'");
    replaceIn(root, CONFIG, "kind: 'secret'", "kind: 'password'");

    const project = await loadProject(root);

    expect(isReady(project)).toBe(false);
    expect(project.issues.map(issue => [issue.code, issue.file, issue.line])).toEqual([
      ['invalid_scope', CONFIG, 7],
      ['invalid_host', CONFIG, 9],
      ['invalid_connection', CONFIG, 13]
    ]);
  });

  it('warns about an option that does not exist', async () => {
    const root = createProject();
    replaceIn(root, CONFIG, 'permittedHosts:', 'permitedHosts:');

    const project = await loadProject(root);

    expect(project.issues).toMatchObject([{ code: 'config_unknown_key', severity: 'warning', file: CONFIG, line: 8 }]);
    expect(project.config?.permittedHosts.fetch).toEqual([]);
  });

  it('reports an unknown icon of the app', async () => {
    const root = createProject();
    replaceIn(root, CONFIG, "name: 'wallet'", "name: 'unicorn'");

    expect((await loadProject(root)).issues).toMatchObject([{ code: 'unknown_icon', file: CONFIG, line: 6 }]);
  });

  it('reports a missing configuration and one that fails to load', async () => {
    const missing = createProject();
    remove(missing, CONFIG);
    expect((await loadProject(missing)).issues).toMatchObject([{ code: 'config_missing', severity: 'error' }]);

    const broken = createProject();
    write(broken, CONFIG, "import { defineConfig } from 'olibia';\nexport default defineConfig({ name: 'Cobros' ;\n");
    expect((await loadProject(broken)).issues).toMatchObject([{ code: 'config_load_failed', file: CONFIG, line: 2 }]);

    const throwing = createProject();
    write(throwing, CONFIG, "throw new Error('no config today');\nexport default {};\n");
    const [issue] = (await loadProject(throwing)).issues;
    expect(issue).toMatchObject({ code: 'config_load_failed', file: CONFIG });
    expect(issue?.message).toContain('no config today');
  });

  it('reports a version that is not semver and a package name that cannot be a slug', async () => {
    const root = createProject();
    write(root, 'package.json', '{\n  "name": "My App",\n  "version": "1.2"\n}\n');

    const project = await loadProject(root);

    expect(project.issues.map(issue => [issue.code, issue.file, issue.line])).toEqual([
      ['invalid_version', 'package.json', 3],
      ['invalid_slug', CONFIG, 1]
    ]);
  });

  it('reports a slug shorter than three characters', async () => {
    const root = createProject();
    replaceIn(root, CONFIG, "name: 'Cobros',", "slug: 'ab',\n  name: 'Cobros',");

    expect((await loadProject(root)).issues).toMatchObject([{ code: 'invalid_slug', file: CONFIG }]);
  });

  it('lets an app with no interface declare that it uses the API on its own', async () => {
    const root = createProject();
    remove(root, 'src/app');
    replaceIn(root, CONFIG, 'connections:', 'appToken: true,\n  connections:');

    const project = await loadProject(root);

    expect(project.issues).toEqual([]);
    expect(isReady(project)).toBe(true);
    expect(project.config?.appToken).toBe(true);
  });

  it('reports an app token that is not a boolean and one without scopes', async () => {
    const root = createProject();
    replaceIn(root, CONFIG, 'connections:', "appToken: 'yes',\n  connections:");
    expect((await loadProject(root)).issues).toMatchObject([{ code: 'invalid_app_token', file: CONFIG }]);

    const empty = createProject();
    replaceIn(empty, CONFIG, "scopes: ['records:read', 'records:write'],", 'scopes: [],\n  appToken: true,');
    expect((await loadProject(empty)).issues).toMatchObject([{ code: 'app_token_without_scopes', file: CONFIG }]);
  });
});
