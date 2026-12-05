import { existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseManifest } from '@olibia-internal/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import { compileProject } from '../src/build/build';
import { ADD_KINDS, addToProject, labelFromId, scaffoldFiles } from '../src/scaffold/add';
import { initProject } from '../src/scaffold/init';
import { TEMPLATE_FILES } from '../src/scaffold/template.generated';
import { validateProject } from '../src/validate/validate';
import { cleanupProjects, createProject, installStubs, read, runCli, tempDir } from './helpers';

afterEach(cleanupProjects);

const here = dirname(fileURLToPath(import.meta.url));

describe('add', () => {
  it('scaffolds every kind so that the project still validates', async () => {
    const root = createProject();

    addToProject(root, { kind: 'record-action', id: 'send-reminder', label: 'Enviar recordatorio', objects: ['company'] });
    addToProject(root, { kind: 'bulk-record-action', id: 'send-batch', objects: ['company', 'deal'] });
    addToProject(root, { kind: 'record-widget', id: 'risk' });
    addToProject(root, { kind: 'record-tab', id: 'payments' });
    addToProject(root, { kind: 'object-action', id: 'import-portfolio' });
    addToProject(root, { kind: 'command', id: 'find-invoice' });
    addToProject(root, { kind: 'page', id: 'monthly-report', label: 'Informe mensual' });

    const result = await validateProject(root);

    expect(result.issues).toEqual([]);
    const { discovery } = result.compilation.project;
    expect(discovery.extensions.map(extension => `${extension.type}:${extension.id}`)).toEqual(
      expect.arrayContaining([
        'record-action:send-reminder',
        'bulk-record-action:send-batch',
        'record-widget:risk',
        'record-tab:payments',
        'object-action:import-portfolio',
        'command:find-invoice'
      ])
    );
    expect(discovery.extensions.find(extension => extension.id === 'send-reminder')).toMatchObject({
      label: 'Enviar recordatorio',
      objects: ['company']
    });
    expect(discovery.extensions.find(extension => extension.id === 'send-batch')?.label).toBe('Send batch');
    expect(discovery.pages.map(page => [page.slug, page.name])).toContainEqual(['monthly-report', 'Informe mensual']);
    expect(read(root, '.olibia/register.d.ts')).toContain('"monthly-report"');
  });

  it('scaffolds the settings schema and its page', async () => {
    const root = createProject();
    execFileSync('rm', ['-rf', join(root, 'src/app/settings')]);

    const result = addToProject(root, { kind: 'settings' });

    expect(result.files).toEqual(['src/app/settings/schema.ts', 'src/app/settings/page.tsx']);
    const validation = await validateProject(root);
    expect(validation.issues).toEqual([]);
    expect(validation.compilation.manifest?.settings).toEqual({ fields: { notify_owner: 'boolean' }, hasPage: true });
  });

  it('refuses ids that are taken, invalid or reserved', () => {
    const root = createProject();

    expect(() => addToProject(root, { kind: 'record-widget', id: 'start-collection' })).toThrow(/ya lo usa/);
    expect(() => addToProject(root, { kind: 'command', id: 'Find Invoice' })).toThrow(/kebab-case/);
    expect(() => addToProject(root, { kind: 'record-tab', id: 'notes' })).toThrow(/ya usa ese id/);
    expect(() => addToProject(root, { kind: 'page', id: 'summary' })).toThrow(/ya existe/);
    expect(() => addToProject(root, { kind: 'command', id: 'find', objects: ['company'] })).toThrow(/--objects/);
    expect(() => addToProject(root, { kind: 'record-action' })).toThrow(/Falta el id/);
    expect(() => scaffoldFiles({ kind: 'record-panel' as never, id: 'x' })).toThrow(/no es un tipo/);
  });

  it('names a place after its id when no label is given', () => {
    expect(labelFromId('iniciar-cobranza')).toBe('Iniciar cobranza');
    expect(ADD_KINDS).toEqual([
      'record-action',
      'bulk-record-action',
      'record-widget',
      'record-tab',
      'object-action',
      'command',
      'page',
      'settings'
    ]);
  });

  it('is available as a command', async () => {
    const root = createProject();

    const { code, stdout } = await runCli(['add', 'page', 'aging', '--label', 'Cartera por edad', '--json'], { cwd: root });

    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toEqual({ ok: true, kind: 'page', id: 'aging', files: ['src/app/pages/aging/page.tsx'] });
    expect(read(root, 'src/app/pages/aging/page.tsx')).toContain("name: 'Cartera por edad'");

    const invalid = await runCli(['add', 'page', 'Aging'], { cwd: root });
    expect(invalid.code).toBe(2);
    expect(invalid.stderr).toContain('kebab-case');
  });
});

describe('init', () => {
  it('creates a project from the template with its slug, name and SDK version', () => {
    const cwd = tempDir();

    const result = initProject(cwd, { slug: 'cartera', name: "Cartera d'Or", sdkSpec: '^1.2.3' });

    expect(result.root).toBe(join(cwd, 'cartera'));
    expect(result.files).toEqual(
      expect.arrayContaining([
        '.claude/skills/olibia-apps/SKILL.md',
        '.github/workflows/olibia.yml',
        '.gitignore',
        '.mcp.json',
        'AGENTS.md',
        'CLAUDE.md',
        'README.md',
        'olibia.config.ts',
        'package.json',
        'tsconfig.json'
      ])
    );
    const pkg = JSON.parse(read(result.root, 'package.json')) as { name: string; devDependencies: Record<string, string>; scripts: Record<string, string> };
    expect(pkg.name).toBe('cartera');
    expect(pkg.devDependencies.olibia).toBe('^1.2.3');
    expect(Object.keys(pkg.scripts)).toEqual(['dev', 'build', 'validate', 'typecheck']);
    expect(read(result.root, 'olibia.config.ts')).toContain("slug: 'cartera'");
    expect(read(result.root, 'olibia.config.ts')).toContain("name: 'Cartera d\\'Or'");
    expect(read(result.root, 'README.md')).toContain("# Cartera d'Or");
    expect(read(result.root, 'CLAUDE.md')).toBe('@AGENTS.md\n');
    expect(JSON.parse(read(result.root, '.mcp.json'))).toEqual({
      mcpServers: { 'olibia-apps': { command: 'npx', args: ['olibia', 'mcp'] } }
    });
    for (const file of result.files) expect(read(result.root, file)).not.toMatch(/__APP_|__OLIBIA_/);
  });

  it('creates an app that compiles to a valid manifest', async () => {
    const { root } = initProject(tempDir(), { slug: 'cartera' });
    installStubs(root);

    const { issues, manifest, manifestJson } = await compileProject(root);

    expect(issues).toEqual([]);
    expect(parseManifest(JSON.parse(manifestJson ?? '{}'))).toMatchObject({ ok: true });
    expect(manifest).toMatchObject({
      slug: 'cartera',
      name: 'Cartera',
      version: '0.1.0',
      scopes: ['records:read', 'records:write'],
      extensions: [{ type: 'record-action', id: 'corregir-nombre', label: 'Corregir nombre', icon: 'pencil', objects: ['company'] }],
      pages: [{ slug: 'inicio', name: 'Cartera', icon: 'building' }]
    });
  });

  it('refuses a slug that is not valid and a folder that is not empty', () => {
    const cwd = tempDir();

    expect(() => initProject(cwd, { slug: 'Mi App' })).toThrow(/kebab-case/);
    initProject(cwd, { slug: 'cartera' });
    expect(() => initProject(cwd, { slug: 'cartera' })).toThrow(/no está vacía/);
  });

  it('is available as a command, without the banner when the output is not a terminal', async () => {
    const cwd = tempDir();

    const { code, stdout } = await runCli(['init', 'cartera', '--name', 'Cartera'], { cwd });

    expect(code).toBe(0);
    expect(stdout).toContain('La app «Cartera» quedó en cartera.');
    expect(stdout).toContain('npm install');
    expect(stdout).toContain('Configuración > Developers > SDK > Modo desarrollador');
    expect(stdout).not.toContain('◆');
    expect(existsSync(join(cwd, 'cartera', 'src/app/pages/inicio/page.tsx'))).toBe(true);

    const json = await runCli(['init', 'cobros', '--json'], { cwd });
    expect(JSON.parse(json.stdout)).toMatchObject({ ok: true, slug: 'cobros', name: 'Cobros' });

    const missing = await runCli(['init'], { cwd });
    expect(missing.code).toBe(2);
  });

  it('greets with a banner on a terminal', async () => {
    const { run } = await import('../src/index');
    let stdout = '';

    await run(['init', 'cartera'], {
      cwd: tempDir(),
      env: { NO_COLOR: '1' },
      stdout: { write: (text: string) => void (stdout += text), isTTY: true },
      stderr: { write: () => undefined }
    });

    expect(stdout).toContain('◆');
    expect(stdout).toContain('olibia');
  });
});

describe('embedded template', () => {
  it('is in sync with templates/default', () => {
    // The script exits with 1 when the generated module is out of date.
    execFileSync(process.execPath, [join(here, '..', 'scripts', 'embed-template.mjs'), '--check'], { stdio: 'pipe' });

    const templateRoot = join(here, '..', '..', '..', 'templates', 'default');
    expect(Object.keys(TEMPLATE_FILES)).toContain('olibia.config.ts');
    expect(readdirSync(templateRoot)).toContain('AGENTS.md');
  });

  it('never ships a long dash', () => {
    for (const [file, content] of Object.entries(TEMPLATE_FILES)) {
      expect(content, file).not.toMatch(/[\u2014\u2013]/);
    }
  });
});
