#!/usr/bin/env node
// Prueba de instalación: usa los paquetes como los va a usar quien programa.
//
//   1. Empaqueta `olibia` y `create-olibia` (lo mismo que se publicaría).
//   2. En una carpeta temporal fuera del repo, crea una app con `create-olibia`.
//   3. Instala sus dependencias con npm, con `olibia` desde el archivo empaquetado.
//   4. Corre `olibia doctor`, `olibia validate`, agrega una pieza de cada tipo
//      con `olibia add`, vuelve a validar y corre `olibia build`.
//   5. Revisa que el `.olibia` exista, que su manifiesto pase el esquema del
//      protocolo y que la huella del código coincida.
//   6. Arranca `olibia mcp` en la app, hace el saludo del protocolo, lista las
//      herramientas y llama a `learn_olibia_apps` y a `validate_app`: el Apps
//      MCP tiene que funcionar con solo instalar `olibia`.
//   7. Borra todo.
//
// Antes hay que compilar: `pnpm build`. Uso: node scripts/smoke-install.mjs [--keep]
// Con `--keep` deja la carpeta temporal para mirarla.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startMcpClient } from './lib/mcp-stdio-client.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const keep = process.argv.includes('--keep');
const SLUG = 'app-de-prueba';

const say = message => process.stdout.write(`smoke-install: ${message}\n`);

const fail = message => {
  throw new Error(message);
};

/** Corre un comando y devuelve lo que escribió. Si falla, muestra su salida. */
const run = (command, args, options = {}) => {
  try {
    return execFileSync(command, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 64 * 1024 * 1024,
      ...options,
      env: { ...process.env, NO_COLOR: '1', npm_config_fund: 'false', npm_config_audit: 'false', ...options.env }
    });
  } catch (error) {
    const output = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim();
    fail(`falló \`${command} ${args.join(' ')}\`${output ? `:\n${output}` : ''}`);
  }
};

/** `pnpm` directo si está en el PATH (CI); si no, por corepack. */
const pnpm = (() => {
  try {
    execFileSync('pnpm', ['--version'], { stdio: 'ignore' });
    return { command: 'pnpm', prefix: [] };
  } catch {
    return { command: 'corepack', prefix: ['pnpm'] };
  }
})();

const pack = (packageDir, destination) => {
  const before = new Set(readdirSync(destination));
  run(pnpm.command, [...pnpm.prefix, 'pack', '--pack-destination', destination], { cwd: join(repo, packageDir) });
  const created = readdirSync(destination).find(name => !before.has(name) && name.endsWith('.tgz'));
  if (!created) fail(`\`pnpm pack\` no dejó un archivo para ${packageDir}`);
  return join(destination, created);
};

/** El esquema del manifiesto, compilado al vuelo desde `packages/protocol`. */
const loadProtocol = async workDir => {
  const cliRequire = createRequire(join(repo, 'packages', 'cli', 'package.json'));
  const esbuild = cliRequire('esbuild');
  const outfile = join(workDir, 'protocol.mjs');
  await esbuild.build({
    entryPoints: [join(repo, 'packages', 'protocol', 'src', 'index.ts')],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent'
  });
  const protocol = await import(pathToFileURL(outfile).href);
  return { protocol, unzipSync: cliRequire('fflate').unzipSync };
};

const olibia = (appDir, args) => {
  const binary = join(appDir, 'node_modules', '.bin', process.platform === 'win32' ? 'olibia.cmd' : 'olibia');
  return run(binary, args, { cwd: appDir, shell: process.platform === 'win32' });
};

/** Las herramientas del MCP Olibia: Creador de Apps local, en el orden en que se usan. */
const MCP_TOOLS = [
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
];

/**
 * El Creador de Apps desde el paquete instalado: lo arranca como lo arranca un
 * editor (`olibia mcp`, por stdio) y lo usa como lo usa un agente.
 */
const checkAppsMcp = async appDir => {
  // El archivo del comando, con Node: es lo que corre `npx olibia mcp`, sin pasar por un shell.
  const client = await startMcpClient(process.execPath, [join(appDir, 'node_modules', 'olibia', 'bin', 'olibia.js'), 'mcp'], { cwd: appDir });
  try {
    const { serverInfo, instructions } = client.server;
    if (serverInfo?.name !== 'olibia-apps') fail(`el MCP Olibia: Creador de Apps se presenta como ${serverInfo?.name}`);
    if (!String(instructions ?? '').includes('learn_olibia_apps')) fail('las instrucciones del MCP Olibia: Creador de Apps no piden llamar primero a `learn_olibia_apps`');

    const names = (await client.listTools()).map(tool => tool.name);
    if (names.join(',') !== MCP_TOOLS.join(',')) fail(`el MCP Olibia: Creador de Apps trae estas herramientas: ${names.join(', ')}`);

    const learn = await client.callTool('learn_olibia_apps');
    if (learn.isError || !String(learn.data.instructions ?? '').includes('## El ciclo de trabajo')) {
      fail(`\`learn_olibia_apps\` no devolvió el paquete de instrucciones:\n${learn.text}`);
    }
    if (learn.data.version !== serverInfo.version) fail(`\`learn_olibia_apps\` dice la versión ${learn.data.version} y el servidor, ${serverInfo.version}`);

    const validation = await client.callTool('validate_app');
    if (validation.isError) fail(`\`validate_app\` falló:\n${validation.text}`);
    if (!validation.data.ok || validation.data.issues.length > 0) {
      fail(`\`validate_app\` encontró problemas en la app:\n${JSON.stringify(validation.data.issues, null, 2)}`);
    }
    if (validation.data.root !== appDir) fail(`\`validate_app\` revisó ${validation.data.root} y la app está en ${appDir}`);
    return { version: serverInfo.version, tools: names.length, extensions: validation.data.counts.extensions, pages: validation.data.counts.pages };
  } finally {
    const code = await client.close();
    if (code !== 0) fail(`\`olibia mcp\` terminó con código ${code}:\n${client.stderr()}`);
  }
};

const validate = (appDir, what) => {
  const report = JSON.parse(olibia(appDir, ['validate', '--json']));
  if (!report.ok || report.issues.length > 0) {
    fail(`\`olibia validate\` encontró problemas en ${what}:\n${JSON.stringify(report.issues, null, 2)}`);
  }
};

const main = async () => {
  if (!existsSync(join(repo, 'packages', 'sdk', 'dist', 'cli', 'cli.js'))) {
    fail('el paquete `olibia` no está compilado. Corre `pnpm build` antes.');
  }
  if (!existsSync(join(repo, 'packages', 'sdk', 'dist', 'cli', 'apps-mcp', 'server.js'))) {
    fail('el paquete `olibia` no trae el MCP Olibia: Creador de Apps. Corre `pnpm build` antes.');
  }

  // Fuera del repo: así nada se resuelve por accidente contra el workspace.
  const workDir = realpathSync(mkdtempSync(join(tmpdir(), 'olibia-smoke-')));
  say(`carpeta de trabajo: ${workDir}`);
  try {
    const tarballs = join(workDir, 'tarballs');
    mkdirSync(tarballs);
    const sdkTarball = pack('packages/sdk', tarballs);
    const createTarball = pack('packages/create-olibia', tarballs);
    say(`empaquetados ${sdkTarball.split('/').pop()} y ${createTarball.split('/').pop()}`);

    // `create-olibia` depende de `olibia`: se instalan los dos desde sus archivos.
    const launcher = join(workDir, 'launcher');
    mkdirSync(launcher);
    writeFileSync(join(launcher, 'package.json'), `${JSON.stringify({ name: 'launcher', private: true }, null, 2)}\n`);
    run('npm', ['install', '--no-package-lock', createTarball, sdkTarball], { cwd: launcher });

    const create = join(launcher, 'node_modules', '.bin', process.platform === 'win32' ? 'create-olibia.cmd' : 'create-olibia');
    run(create, [SLUG, '--name', 'App de prueba'], {
      cwd: workDir,
      env: { OLIBIA_SDK_SPEC: `file:${sdkTarball}` },
      shell: process.platform === 'win32'
    });
    const appDir = join(workDir, SLUG);
    for (const file of ['package.json', 'olibia.config.ts', 'tsconfig.json', 'AGENTS.md', 'CLAUDE.md', '.mcp.json', '.cursor/mcp.json', '.gitignore']) {
      if (!existsSync(join(appDir, file))) fail(`la app creada no trae ${file}`);
    }
    say('app creada con create-olibia');

    run('npm', ['install', '--no-package-lock'], { cwd: appDir });
    say('dependencias instaladas con npm');

    const doctor = JSON.parse(olibia(appDir, ['doctor', '--json']));
    const broken = doctor.checks.filter(check => check.status !== 'ok');
    if (broken.length > 0) fail(`\`olibia doctor\` no quedó limpio:\n${JSON.stringify(broken, null, 2)}`);

    validate(appDir, 'la plantilla');
    say('la plantilla pasa `olibia validate`');

    // Una pieza de cada tipo: lo que genera `olibia add` tiene que compilar contra el SDK de verdad.
    for (const args of [
      ['add', 'record-action', 'accion-de-prueba', '--objects', 'company'],
      ['add', 'bulk-record-action', 'masiva-de-prueba'],
      ['add', 'record-widget', 'widget-de-prueba', '--objects', 'company,deal'],
      ['add', 'record-tab', 'pestana-de-prueba'],
      ['add', 'object-action', 'objeto-de-prueba'],
      ['add', 'command', 'comando-de-prueba'],
      ['add', 'page', 'pagina-de-prueba', '--label', 'Página de prueba'],
      ['add', 'settings']
    ]) {
      olibia(appDir, args);
    }
    validate(appDir, 'lo que genera `olibia add`');
    say('lo que genera `olibia add` pasa `olibia validate`');

    const build = JSON.parse(olibia(appDir, ['build', '--json']));
    if (!build.ok || !build.package) fail(`\`olibia build\` no generó el paquete:\n${JSON.stringify(build.issues, null, 2)}`);
    if (!existsSync(build.package.path)) fail(`no existe ${build.package.path}`);

    const { protocol, unzipSync } = await loadProtocol(workDir);
    const files = unzipSync(readFileSync(build.package.path));
    const names = Object.keys(files).sort();
    if (names.join(',') !== 'client.js,manifest.json') fail(`el paquete trae ${names.join(', ')} y tendría que traer client.js y manifest.json`);
    const parsed = protocol.parseManifest(JSON.parse(new TextDecoder().decode(files['manifest.json'])));
    if (!parsed.ok) fail(`el manifiesto no pasa el esquema del protocolo:\n${JSON.stringify(parsed.issues, null, 2)}`);
    const { manifest } = parsed;
    const client = files['client.js'];
    if (manifest.bundle.bytes !== client.byteLength) fail('el tamaño del código no coincide con el del manifiesto');
    if (manifest.bundle.sha256 !== createHash('sha256').update(client).digest('hex')) fail('la huella del código no coincide con la del manifiesto');
    if (manifest.slug !== SLUG) fail(`el slug del manifiesto es ${manifest.slug}`);
    if (manifest.extensions.length !== 7 || manifest.pages.length !== 2 || !manifest.settings) {
      fail(`el manifiesto no trae todos los lugares: ${manifest.extensions.length} extensiones, ${manifest.pages.length} páginas`);
    }
    if (new TextDecoder().decode(client).includes('__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE')) {
      fail('React quedó dentro del código de la app');
    }
    say(
      `paquete listo: ${build.package.path.split('/').pop()} (${build.package.bytes} bytes), ${manifest.extensions.length} extensiones y ${manifest.pages.length} páginas, olibia ${manifest.sdk.version}`
    );

    const mcp = await checkAppsMcp(appDir);
    say(
      `\`olibia mcp\` responde: MCP Olibia: Creador de Apps ${mcp.version}, ${mcp.tools} herramientas, \`learn_olibia_apps\` y \`validate_app\` (${mcp.extensions} extensiones y ${mcp.pages} páginas, sin problemas)`
    );
    say('todo en orden');
  } finally {
    if (keep) say(`la carpeta de trabajo queda en ${workDir}`);
    else rmSync(workDir, { recursive: true, force: true });
  }
};

main().catch(error => {
  process.stderr.write(`smoke-install: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
