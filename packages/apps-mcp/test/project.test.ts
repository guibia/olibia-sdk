import { existsSync, mkdirSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FEEDBACK_FILE, LOCAL_TOOLS, createSession } from '../src/index';
import { cleanup, connect, createProject, read, replaceIn, tempDir, write } from './helpers';

afterEach(cleanup);

const PAGE = 'src/app/pages/summary/page.tsx';
const START = 'src/app/extensions/start/extension.tsx';

/** A local server started in `cwd`, whose agent already called `learn_olibia_apps`. */
const local = (cwd: string) => connect(LOCAL_TOOLS, { cwd, session: createSession(true) });

interface IssueData {
  code: string;
  severity: string;
  file: string | null;
  line: number | null;
  message: string;
  fix: string | null;
}

describe('the local server', () => {
  it('offers the fifteen tools in the order of the development cycle', async () => {
    const { client } = await local(tempDir());

    const { tools } = await client.listTools();

    expect(tools.map(tool => tool.name)).toEqual([
      'learn_olibia_apps',
      'get_build_ways',
      'search_docs',
      'fetch_doc',
      'list_components',
      'get_component',
      'get_extension_schema',
      'search_api',
      'get_api_operation',
      'list_actions',
      'create_app',
      'add_extension',
      'validate_app',
      'build_app',
      'submit_feedback'
    ]);
    // Only the tools that change the project are not read-only.
    expect(tools.filter(tool => tool.annotations?.readOnlyHint !== true).map(tool => tool.name)).toEqual([
      'create_app',
      'add_extension',
      'build_app',
      'submit_feedback'
    ]);
    // Nothing is destructive and nothing reaches outside the machine.
    for (const tool of tools) {
      expect(tool.annotations?.destructiveHint, tool.name).toBe(false);
      expect(tool.annotations?.openWorldHint, tool.name).toBe(false);
      expect(tool.outputSchema, tool.name).toBeDefined();
    }
  });

  it('tells the agent to learn first, to validate in a loop and never to upload', async () => {
    const { client } = await local(tempDir());

    const instructions = client.getInstructions() ?? '';

    expect(instructions).toContain('Llama primero a `learn_olibia_apps`');
    expect(instructions).toContain('No respondas de memoria');
    expect(instructions).toContain('como mucho 3 intentos');
    expect(instructions).toContain('Nunca subas ni publiques');
  });
});

describe('create_app', () => {
  it('creates an app from the template in a folder named after the slug', async () => {
    const cwd = tempDir();
    const { call } = await local(cwd);

    const result = await call('create_app', { slug: 'cartera', name: 'Cartera' });

    expect(result.isError).toBe(false);
    expect(result.data).toMatchObject({ root: join(cwd, 'cartera'), slug: 'cartera', name: 'Cartera' });
    expect(result.data.files).toEqual(expect.arrayContaining(['olibia.config.ts', 'package.json', 'AGENTS.md', '.mcp.json']));
    expect(read(join(cwd, 'cartera'), 'olibia.config.ts')).toContain("slug: 'cartera'");
    expect(result.data.next).toContain('npm install');
  });

  it('refuses a folder that is not empty', async () => {
    const cwd = tempDir();
    write(cwd, 'cartera/notes.txt', 'something');
    const { call } = await local(cwd);

    const result = await call('create_app', { slug: 'cartera' });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Error `directory_not_empty`');
    expect(readdirSync(join(cwd, 'cartera'))).toEqual(['notes.txt']);
  });

  it('refuses a slug that is not kebab-case, with the reason', async () => {
    const { call } = await local(tempDir());

    const result = await call('create_app', { slug: 'Mi App' });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Error `invalid_slug`');
    expect(result.text).toContain('kebab-case');
  });

  it('does not nest an app inside the app the server was started in', async () => {
    const { call } = await local(createProject());

    const result = await call('create_app', { slug: 'otra-app' });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Error `already_an_app`');
    expect(result.text).toContain('add_extension');
  });
});

describe('add_extension', () => {
  it('adds a place with the generator of the command', async () => {
    const root = createProject();
    const { call } = await local(root);

    const result = await call('add_extension', { kind: 'record-tab', id: 'cobranza', label: 'Cobranza', objects: ['company'] });

    expect(result.isError).toBe(false);
    expect(result.data).toMatchObject({ kind: 'record-tab', id: 'cobranza', root, files: ['src/app/extensions/cobranza/extension.tsx'] });
    expect(read(root, 'src/app/extensions/cobranza/extension.tsx')).toContain("type: 'record-tab'");
    expect(result.data.next).toContain('validate_app');
  });

  it('does not overwrite what exists', async () => {
    const { call } = await local(createProject());

    const result = await call('add_extension', { kind: 'page', id: 'summary' });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Error `already_exists`');
  });

  it('refuses a folder that is not an app', async () => {
    const { call } = await local(tempDir());

    const result = await call('add_extension', { kind: 'command', id: 'abrir' });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Error `not_an_olibia_app`');
    expect(result.text).toContain('create_app');
  });
});

describe('validate_app', () => {
  it('passes an app that follows the conventions', async () => {
    const root = createProject();
    const { call } = await local(root);

    const result = await call('validate_app');

    expect(result.data).toMatchObject({
      ok: true,
      root,
      app: { slug: 'cobros', name: 'Cobros', version: '1.2.0' },
      counts: { errors: 0, warnings: 0 },
      issues: [],
      failed_attempts: 0,
      max_attempts: 3,
      stop: false
    });
    expect(result.data.next).toContain('build_app');
    // Validating never packages.
    expect(existsSync(join(root, 'dist'))).toBe(false);
  });

  it('returns the expected issue codes for a broken app, each with its file, its line and a fix', async () => {
    const root = createProject();
    // HTML, a browser global and a network call in client code.
    write(
      root,
      PAGE,
      [
        "import { Extensions } from 'olibia';",
        '',
        'const Page = () => {',
        "  void fetch('https://example.com');",
        "  void localStorage.getItem('token');",
        '  return <div>Hola</div>;',
        '};',
        '',
        "export default Extensions.definePage({ name: 'Resumen', Page });",
        ''
      ].join('\n')
    );
    // An id that does not come from a literal.
    replaceIn(root, START, "id: 'start-collection'", 'id: ID');
    replaceIn(root, START, "import { showToast } from 'olibia/client';", "import { showToast } from 'olibia/client';\n\nconst ID = 'start-collection';");
    const { call } = await local(root);

    const result = await call('validate_app');
    const issues = result.data.issues as IssueData[];
    const found = issues.filter(issue => issue.code !== 'type_error').map(issue => [issue.code, issue.severity, issue.file, issue.line]);

    expect(result.data.ok).toBe(false);
    expect(found).toEqual([
      ['non_literal_value', 'error', START, 8],
      ['client_network', 'error', PAGE, 4],
      ['browser_storage', 'error', PAGE, 5],
      ['html_element', 'error', PAGE, 6]
    ]);
    for (const issue of issues) expect(issue.fix, issue.code).toBeTruthy();
    expect(issues.find(issue => issue.code === 'html_element')?.fix).toContain('list_components');
    expect(issues.find(issue => issue.code === 'non_literal_value')?.fix).toContain('literal');
    expect(result.data).toMatchObject({ failed_attempts: 1, stop: false });
    expect(result.data.next).toContain('Corrige los 6 errores');
    expect(result.data.next).toContain('Intento 1 de 3');
    expect(result.text).toContain('Arreglo:');
  });

  it('reports a type error on a component prop and points to `get_component`', async () => {
    const root = createProject();
    replaceIn(root, PAGE, '<Section title="Resumen">', '<Section title={42}>');
    const { call } = await local(root);

    const result = await call('validate_app');
    const issues = result.data.issues as IssueData[];

    expect(issues).toMatchObject([{ code: 'type_error', severity: 'error', file: PAGE, line: 5 }]);
    expect(issues[0]?.fix).toContain('get_component');
    // Without the types, the same app passes: that is why they are on by default.
    expect((await call('validate_app', { typecheck: false })).data.ok).toBe(true);
  });

  it('tells a server file to import its platform from `olibia/server`', async () => {
    const root = createProject();
    replaceIn(root, 'src/lib/balance.server.ts', 'const user = await getCurrentUser();', "const user = await getCurrentUser();\n  void process.env.ERP_HOST;");
    const { call } = await local(root);

    const issues = (await call('validate_app')).data.issues as IssueData[];

    expect(issues[0]).toMatchObject({ code: 'type_error', file: 'src/lib/balance.server.ts' });
    expect(issues[0]?.fix).toContain("import { process } from 'olibia/server'");
  });

  it('warns about the design rules without failing', async () => {
    const root = createProject();
    replaceIn(root, START, "label: 'Iniciar cobranza'", "label: 'Enviar'");
    const { call } = await local(root);

    const result = await call('validate_app');

    expect(result.data.ok).toBe(true);
    expect(result.data.issues).toMatchObject([{ code: 'vague_action_label', severity: 'warning', file: START }]);
    expect(result.data.next).toContain('1 aviso');
  });

  it('asks to stop and report after three failed attempts in a row, and starts over once it is clean', async () => {
    const root = createProject();
    replaceIn(root, PAGE, '<Section title="Resumen">', '<Section title={42}>');
    const { call } = await local(root);

    const first = await call('validate_app');
    const second = await call('validate_app');
    const third = await call('validate_app');

    expect([first, second, third].map(result => result.data.failed_attempts)).toEqual([1, 2, 3]);
    expect([first, second, third].map(result => result.data.stop)).toEqual([false, false, true]);
    expect(third.data.next).toContain('Detente');
    expect(third.data.next).toContain('cuéntale a la persona');

    replaceIn(root, PAGE, '<Section title={42}>', '<Section title="Resumen">');
    expect((await call('validate_app')).data).toMatchObject({ ok: true, failed_attempts: 0, stop: false });
  });

  it('validates the app of an absolute path outside the folder of the server', async () => {
    const root = createProject();
    const { call } = await local(tempDir());

    const result = await call('validate_app', { path: root });

    expect(result.data).toMatchObject({ ok: true, root });
  });

  it('finds the root of the app from a folder inside it', async () => {
    const root = createProject();
    const { call } = await local(root);

    const result = await call('validate_app', { path: 'src/app/pages' });

    expect(result.data).toMatchObject({ ok: true, root });
  });

  it('says what is missing when the folder is not an app', async () => {
    const { call } = await local(tempDir());

    const result = await call('validate_app');
    const codes = (result.data.issues as IssueData[]).map(issue => issue.code);

    expect(result.data.ok).toBe(false);
    expect(codes).toEqual(expect.arrayContaining(['package_json_missing', 'config_missing']));
    expect((result.data.issues as IssueData[]).find(issue => issue.code === 'config_missing')?.fix).toContain('olibia.config.ts');
  });
});

describe('path validation', () => {
  it('refuses a relative path that leaves the folder the server was started in', async () => {
    const outside = createProject();
    const cwd = tempDir();
    const { call } = await local(cwd);

    for (const path of ['..', '../', `../${outside.split('/').pop() ?? ''}`, 'src/../../elsewhere']) {
      for (const tool of ['validate_app', 'build_app']) {
        const result = await call(tool, { path });
        expect(result.isError, `${tool} ${path}`).toBe(true);
        expect(result.text, `${tool} ${path}`).toContain('Error `path_outside_root`');
      }
    }
    const add = await call('add_extension', { kind: 'command', id: 'abrir', path: '../' });
    expect(add.text).toContain('Error `path_outside_root`');
    const feedback = await call('submit_feedback', { message: 'Una nota de prueba', path: '../..' });
    expect(feedback.text).toContain('Error `path_outside_root`');
    const create = await call('create_app', { slug: 'cartera', directory: '../cartera' });
    expect(create.text).toContain('Error `path_outside_root`');
    // Nothing was written next to the folder of the server.
    expect(existsSync(join(cwd, '..', 'cartera'))).toBe(false);
  });

  it('refuses a link inside the folder that points outside', async () => {
    const outside = createProject();
    const cwd = tempDir();
    symlinkSync(outside, join(cwd, 'linked'), 'dir');
    const { call } = await local(cwd);

    const result = await call('validate_app', { path: 'linked' });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Error `path_outside_root`');
  });

  it('accepts a relative path inside the folder', async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, 'apps'));
    const { call } = await local(cwd);

    const created = await call('create_app', { slug: 'cartera', directory: 'apps/cartera' });
    const validated = await call('validate_app', { path: 'apps/cartera', typecheck: false });

    expect(created.data.root).toBe(join(cwd, 'apps', 'cartera'));
    expect(validated.data).toMatchObject({ ok: true, root: join(cwd, 'apps', 'cartera') });
  });

  it('refuses a path that does not exist or is not a folder', async () => {
    const root = createProject();
    const { call } = await local(root);

    expect((await call('validate_app', { path: 'nowhere' })).text).toContain('Error `path_not_found`');
    expect((await call('validate_app', { path: 'package.json' })).text).toContain('Error `not_a_directory`');
  });
});

describe('build_app', () => {
  it('builds the package and summarizes what the app asks for, without uploading', async () => {
    const root = createProject();
    const { call } = await local(root);

    const result = await call('build_app');
    const pkg = result.data.package as { path: string; bytes: number; size: string };
    const manifest = result.data.manifest as {
      slug: string;
      places: { kind: string; id: string }[];
      permissions: string[];
      hosts: { fetch: string[]; images: string[]; links: string[] };
      connections: { key: string }[];
      server_functions: string[];
    };

    expect(result.data.ok).toBe(true);
    expect(pkg.path).toBe(join(root, 'dist', 'cobros-1.2.0.olibia'));
    expect(existsSync(pkg.path)).toBe(true);
    expect(pkg.bytes).toBeGreaterThan(0);
    expect(manifest.slug).toBe('cobros');
    expect(manifest.places.map(place => place.kind)).toEqual(expect.arrayContaining(['page', 'record-action', 'record-tab', 'record-widget', 'settings']));
    expect(manifest.permissions).toEqual(['records:read', 'records:write']);
    expect(manifest.hosts).toEqual({ fetch: ['https://erp.example.com/api/'], images: ['https://cdn.example.com'], links: ['https://erp.example.com'] });
    expect(manifest.connections.map(connection => connection.key)).toEqual(['erp']);
    expect(manifest.server_functions).toEqual(['lib/balance']);
    expect(result.data.upload).toContain('no sube nada');
    expect(result.data.upload).toContain('Configuración › Developers › SDK');
    expect(result.data.next).toContain('salvo que la persona lo pida');
  });

  it('does not build an app with errors', async () => {
    const root = createProject();
    replaceIn(root, PAGE, '<Section title="Resumen">', '<Section title={42}>');
    const { call } = await local(root);

    const result = await call('build_app');

    expect(result.data).toMatchObject({ ok: false, package: null, manifest: null });
    expect((result.data.issues as IssueData[])[0]).toMatchObject({ code: 'type_error', file: PAGE });
    expect(existsSync(join(root, 'dist'))).toBe(false);
    expect(result.data.next).toContain('validate_app');
  });
});

describe('submit_feedback', () => {
  it('stores the note in a local file of the app and says it was not sent', async () => {
    const root = createProject();
    const { call } = await local(root);

    const first = await call('submit_feedback', { message: 'get_component no trae la muestra de Chart', category: 'tool', tool: 'get_component' });
    const second = await call('submit_feedback', { message: 'Falta un componente de calendario' });

    expect(first.data).toMatchObject({ saved: true, file: join(root, FEEDBACK_FILE), notes: 1, sent: false });
    expect(second.data.notes).toBe(2);
    const notes = read(root, FEEDBACK_FILE)
      .trim()
      .split('\n')
      .map(line => JSON.parse(line) as Record<string, unknown>);
    expect(notes[0]).toMatchObject({ category: 'tool', tool: 'get_component', message: 'get_component no trae la muestra de Chart' });
    expect(notes[1]).toMatchObject({ category: 'idea', message: 'Falta un componente de calendario' });
    // The work folder of the command is never committed.
    expect(read(root, '.olibia/.gitignore')).toBe('*\n');
    expect(first.text).toContain('No se envió a ningún lado');
  });
});
