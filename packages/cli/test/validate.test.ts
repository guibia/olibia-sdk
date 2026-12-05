import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp, validateProject } from '../src/validate/validate';
import { cleanupProjects, createProject, remove, replaceIn, runCli, write } from './helpers';

afterEach(cleanupProjects);

const PAGE = 'src/app/pages/summary/page.tsx';
const START = 'src/app/extensions/start/extension.tsx';

describe('validateProject', () => {
  it('passes a project that follows the conventions', async () => {
    const root = createProject();

    const result = await validateProject(root);

    expect(result).toMatchObject({ ok: true, issues: [] });
    // Validating never packages.
    expect(existsSync(join(root, 'dist'))).toBe(false);
  });

  it('reports type errors with their file and line', async () => {
    const root = createProject();
    replaceIn(root, PAGE, '<Section title="Resumen">', '<Section title={42}>');

    const result = await validateProject(root);

    expect(result.ok).toBe(false);
    expect(result.issues).toMatchObject([{ code: 'type_error', severity: 'error', file: PAGE, line: 5 }]);
    expect(result.issues[0]?.message).toMatch(/^TS2322: /);
  });

  it('skips the types when asked to', async () => {
    const root = createProject();
    replaceIn(root, PAGE, '<Section title="Resumen">', '<Section title={42}>');

    expect(await validateProject(root, { typecheck: false })).toMatchObject({ ok: true, issues: [] });
  });

  it('reports HTML elements and browser globals in client code', async () => {
    const root = createProject();
    write(
      root,
      PAGE,
      [
        "import { Extensions } from 'olibia';",
        "import { confirm, fetch as signedFetch } from 'olibia/client';",
        '',
        'const Page = () => {',
        "  void signedFetch('https://erp.example.com/api/saldos');",
        "  void confirm({ title: 'Eliminar factura' });",
        "  void fetch('https://example.com');",
        "  void localStorage.getItem('token');",
        '  return <div>Hola</div>;',
        '};',
        '',
        "export default Extensions.definePage({ name: 'Resumen', Page });",
        ''
      ].join('\n')
    );

    const result = await validateProject(root);
    const found = result.issues.filter(issue => issue.code !== 'type_error').map(issue => [issue.code, issue.file, issue.line]);

    expect(found).toEqual([
      ['client_network', PAGE, 7],
      ['browser_storage', PAGE, 8],
      ['html_element', PAGE, 9]
    ]);
  });

  it('lets a server function use what client code cannot', async () => {
    const root = createProject();
    replaceIn(root, 'src/lib/balance.server.ts', 'const user = await getCurrentUser();', "const user = await getCurrentUser();\n  void fetch;");

    // The fixture compiles without the DOM types, so only the type checker has something to say.
    const issues = (await validateProject(root)).issues.filter(issue => issue.code !== 'type_error');
    expect(issues).toEqual([]);
  });

  it('warns about labels that break the design rules without failing', async () => {
    const root = createProject();
    replaceIn(root, START, "label: 'Iniciar cobranza'", "label: 'Enviar'");
    replaceIn(root, PAGE, "name: 'Resumen de cobros'", "name: 'Resumen por stage_id'");
    replaceIn(root, 'src/app/extensions/history/extension.tsx', "label: 'Cobranza'", "label: 'HISTORIAL DE COBRO'");

    const result = await validateProject(root);

    expect(result.ok).toBe(true);
    expect(result.issues.map(issue => [issue.code, issue.severity, issue.file])).toEqual([
      ['all_caps_label', 'warning', 'src/app/extensions/history/extension.tsx'],
      ['vague_action_label', 'warning', START],
      ['internal_name_visible', 'warning', PAGE]
    ]);
  });

  it('reports a missing tsconfig', async () => {
    const root = createProject();
    remove(root, 'tsconfig.json');

    expect((await validateProject(root)).issues).toMatchObject([{ code: 'tsconfig_missing', severity: 'error' }]);
  });
});

describe('buildApp', () => {
  it('does not package when the types fail', async () => {
    const root = createProject();
    replaceIn(root, PAGE, '<Section title="Resumen">', '<Section title={42}>');

    const result = await buildApp(root);

    expect(result).toMatchObject({ ok: false, packagePath: null });
    expect(existsSync(join(root, 'dist'))).toBe(false);
  });
});

describe('olibia validate', () => {
  it('prints a stable JSON shape and exits with 1 when there are errors', async () => {
    const root = createProject();
    replaceIn(root, START, "id: 'start-collection'", "id: 'Start Collection'");

    const { code, stdout } = await runCli(['validate', '--json'], { cwd: root });

    expect(code).toBe(1);
    const report = JSON.parse(stdout) as { ok: boolean; issues: Record<string, unknown>[] };
    expect(report.ok).toBe(false);
    expect(report.issues).toHaveLength(1);
    expect(Object.keys(report.issues[0] ?? {})).toEqual(['code', 'severity', 'file', 'line', 'message']);
    expect(report.issues[0]).toMatchObject({ code: 'invalid_extension_id', severity: 'error', file: START, line: 6 });
  });

  it('prints the problems grouped by file for a person', async () => {
    const root = createProject();
    replaceIn(root, START, "id: 'start-collection'", "id: 'Start Collection'");

    const { code, stdout } = await runCli(['validate'], { cwd: join(root, 'src') });

    expect(code).toBe(1);
    expect(stdout).toContain(`${START}:6`);
    expect(stdout).toContain('(invalid_extension_id)');
    expect(stdout).toContain('La app no pasa la validación: 1 error.');
  });

  it('exits with 0 and says so when everything is in order', async () => {
    const { code, stdout } = await runCli(['validate', '--json'], { cwd: createProject() });

    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toEqual({ ok: true, issues: [] });
  });
});

describe('olibia build', () => {
  it('writes the package and reports it as JSON', async () => {
    const root = createProject();

    const { code, stdout } = await runCli(['build', '--json'], { cwd: root });

    expect(code).toBe(0);
    const report = JSON.parse(stdout) as { ok: boolean; package: { path: string; bytes: number }; manifest: { slug: string } };
    expect(report.ok).toBe(true);
    expect(report.package.path).toBe(join(root, 'dist', 'cobros-1.2.0.olibia'));
    expect(report.manifest.slug).toBe('cobros');
    expect(existsSync(report.package.path)).toBe(true);
  });
});
