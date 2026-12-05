import { afterEach, describe, expect, it } from 'vitest';
import { runDoctor } from '../src/doctor';
import { COMMAND_NAMES } from '../src/index';
import { cliVersion } from '../src/project/sdk-info';
import { cleanupProjects, createProject, remove, replaceIn, runCli, tempDir, write } from './helpers';

/** Marks TypeScript as installed in the project: the doctor only reads its version. */
const installTypeScript = (root: string): void => write(root, 'node_modules/typescript/package.json', '{ "name": "typescript", "version": "5.9.3" }\n');

afterEach(cleanupProjects);

describe('olibia', () => {
  it('prints its version', async () => {
    expect(await runCli(['--version'])).toEqual({ code: 0, stdout: `${cliVersion()}\n`, stderr: '' });
    expect((await runCli(['-v'])).stdout).toBe(`${cliVersion()}\n`);
  });

  it('lists every command in its help', async () => {
    const { code, stdout } = await runCli(['--help']);

    expect(code).toBe(0);
    for (const name of COMMAND_NAMES) expect(stdout).toMatch(new RegExp(`^\\s+${name}\\s`, 'm'));
    expect((await runCli([])).stdout).toBe(stdout);
  });

  it('explains a command with --help and with help <command>', async () => {
    const dev = await runCli(['dev', '--help']);

    expect(dev.code).toBe(0);
    expect(dev.stdout).toContain('olibia dev [--port <n>] [--origin <url>] [--public-url <https url>]');
    expect(dev.stdout).toContain('--public-url');
    expect((await runCli(['help', 'dev'])).stdout).toBe(dev.stdout);
  });

  it('documents every option a command takes', async () => {
    const help = async (...argv: string[]): Promise<string> => (await runCli([...argv, '--help'])).stdout;

    const version = await help('version');
    expect(version).toContain('--no-typecheck');
    expect(version).toContain('--timeout <segundos>');
    expect(version).toContain('con 4 si no terminan a tiempo');
    expect(version).toContain('La `version` de `package.json` es tu propia etiqueta de la app. Olibia numera cada subida por su cuenta');

    expect(await help('build')).toContain('La `version` de `package.json` es tu propia etiqueta de la app. Olibia numera cada subida por su cuenta.');
    expect(await help('logs')).toContain('--token <token>');
    expect(await help('whoami')).toContain('--token <token>');
    expect(await help('mcp')).toContain('.cursor/mcp.json');

    const secrets = await help('secrets');
    expect(secrets).toContain('olibia secrets set <NOMBRE>');
    expect(secrets).toContain('El valor nunca va como argumento');
    // Uploading by hand is only mentioned where there is something to upload.
    for (const command of ['logs', 'whoami', 'login', 'secrets']) expect(await help(command), command).not.toContain('súbelo');
  });

  it('counts the server functions in the summaries of validate and build', async () => {
    const root = createProject();

    const validated = await runCli(['validate'], { cwd: root });
    const built = await runCli(['build'], { cwd: root });

    expect(validated.stdout).toContain('Todo en orden: 3 extensiones, 1 página y 1 función de servidor.');
    expect(built.stdout).toContain('Cobros 1.2.0 · 3 extensiones · 1 página · 1 función de servidor · código');
    expect(built.stdout).toContain('Para subirlo: en Olibia, Configuración > Developers > SDK.');

    // An app without server code does not mention it.
    remove(root, 'src/lib/balance.server.ts');
    write(
      root,
      'src/app/extensions/panel/balance/extension.tsx',
      "import { Extensions } from 'olibia';\nimport { Typography } from 'olibia/client';\nconst Widget = () => <Typography.Body>Saldo</Typography.Body>;\nexport default Extensions.defineExtension({ type: 'record-widget', id: 'balance', label: 'Saldo', Widget });\n"
    );
    expect((await runCli(['validate'], { cwd: root })).stdout).toContain('Todo en orden: 3 extensiones y 1 página.');
  });

  it('answers in Spanish to a command or an option that does not exist', async () => {
    const unknown = await runCli(['deploy']);
    expect(unknown.code).toBe(2);
    expect(unknown.stderr).toContain('`deploy` no es un comando de olibia');

    const option = await runCli(['build', '--fast']);
    expect(option.code).toBe(2);
    expect(option.stderr).toContain('`--fast` no es una opción de `olibia build`');
  });

  it('finds the project from a folder inside it, or from --cwd', async () => {
    const root = createProject();

    const inside = await runCli(['validate', '--json', '--no-typecheck'], { cwd: `${root}/src/app/pages` });
    const pointed = await runCli(['validate', '--json', '--no-typecheck', '--cwd', root]);

    expect(JSON.parse(inside.stdout)).toEqual({ ok: true, issues: [] });
    expect(JSON.parse(pointed.stdout)).toEqual({ ok: true, issues: [] });
  });

  it('rejects a public URL that is not https', async () => {
    const { code, stderr } = await runCli(['dev', '--public-url', 'http://tunnel.example.dev'], { cwd: createProject() });

    expect(code).toBe(2);
    expect(stderr).toContain('--public-url');
  });

  it('serves until it is stopped and prints the address and the pairing code', async () => {
    const root = createProject();
    const controller = new AbortController();

    const { code, stdout } = await runCli(['dev', '--port', '0', '--public-url', 'https://tunnel.example.dev'], {
      cwd: root,
      signal: controller.signal,
      // Stops the server once it says it is up, instead of after a fixed delay.
      onStdout: printed => {
        if (printed.includes('esperando cambios')) controller.abort();
      }
    });

    expect(code).toBe(0);
    expect(stdout).toMatch(/Dirección\s+https:\/\/tunnel\.example\.dev\/[a-z2-9-]{19}/);
    expect(stdout).toMatch(/Código\s+[a-z2-9]{4}(-[a-z2-9]{4}){3}/);
    // The exact place of the developer mode inside the product.
    expect(stdout).toContain('En Olibia: Configuración > Developers > SDK > Modo desarrollador.');
    expect(stdout).toContain('Servidor de desarrollo detenido.');
  });
});

describe('olibia doctor', () => {
  it('passes a healthy project', async () => {
    const root = createProject();
    installTypeScript(root);

    const report = await runDoctor(root);

    expect(report.checks.filter(check => check.status === 'error')).toEqual([]);
    expect(report.checks.map(check => check.key)).toEqual(
      expect.arrayContaining(['node', 'project', 'sdk', 'typescript', 'tsconfig', 'gitignore', 'conventions'])
    );
  });

  it('points at the common mistakes', async () => {
    const root = createProject();
    installTypeScript(root);
    write(root, 'package.json', JSON.stringify({ name: 'cobros', version: '1.0.0', dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' } }));
    replaceIn(root, 'tsconfig.json', '"jsx": "react-jsx",', '');
    replaceIn(root, 'src/app/extensions/start/extension.tsx', "id: 'start-collection'", "id: 'Start'");

    const report = await runDoctor(root, '18.19.0');
    const statusOf = (key: string): string | undefined => report.checks.find(check => check.key === key)?.status;

    expect(report.ok).toBe(false);
    expect(statusOf('node')).toBe('error');
    expect(statusOf('react_dependency')).toBe('warning');
    expect(statusOf('types_react')).toBe('warning');
    expect(statusOf('tsconfig')).toBe('warning');
    expect(statusOf('gitignore')).toBe('warning');
    expect(statusOf('conventions')).toBe('error');
  });

  it('says so when the folder is not an app', async () => {
    const { code, stdout } = await runCli(['doctor'], { cwd: tempDir() });

    expect(code).toBe(1);
    expect(stdout).toContain('Esta carpeta no parece una app de Olibia');
    expect(stdout).toContain('npm create olibia@latest');
  });

  it('prints its report as JSON', async () => {
    const root = createProject();
    installTypeScript(root);
    remove(root, 'tsconfig.json');

    const { code, stdout } = await runCli(['doctor', '--json'], { cwd: root });

    expect(code).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({ ok: false, checks: expect.arrayContaining([expect.objectContaining({ key: 'tsconfig', status: 'error' })]) });
  });
});
