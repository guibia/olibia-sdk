#!/usr/bin/env node
// Prueba el MCP Olibia: Creador de Apps de punta a punta, como lo usa un
// agente. Arranca el servidor local (`olibia mcp`) en la app de ejemplo, hace
// el saludo del protocolo y llama una vez a cada herramienta. Escribe una
// línea por herramienta: si pasó o si falló.
//
// Además revisa dos cosas que solo se ven con el SDK de verdad:
//   - que la muestra de cada componente compile contra los tipos de `olibia`;
//   - que una copia rota del ejemplo devuelva los códigos de problema esperados.
//
// Nada se escribe en el repo: las copias del ejemplo van a una carpeta
// temporal y se borran al terminar.
//
// Antes hay que compilar: `corepack pnpm build`. Uso: node scripts/try-apps-mcp.mjs [--keep]

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMcpClient } from './lib/mcp-stdio-client.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const example = join(repo, 'examples', 'cobranza');
const binary = join(repo, 'packages', 'sdk', 'bin', 'olibia.js');
const keep = process.argv.includes('--keep');

const EXPECTED_TOOLS = [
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

const say = message => process.stdout.write(`${message}\n`);

let failures = 0;

/** Corre un paso y escribe su línea. `run` devuelve el detalle que se muestra, o lanza. */
const step = async (name, run) => {
  try {
    const detail = await run();
    say(`  pasa   ${name.padEnd(22)} ${detail}`);
  } catch (error) {
    failures += 1;
    say(`  FALLA  ${name.padEnd(22)} ${error instanceof Error ? error.message : String(error)}`);
  }
};

const check = (condition, message) => {
  if (!condition) throw new Error(message);
};

/**
 * Copia el ejemplo a una carpeta fuera del repo, con sus dependencias
 * enlazadas: así `olibia`, React y TypeScript se resuelven igual que en el
 * ejemplo, y nada de la copia toca el repo.
 */
const copyExample = (workDir, name) => {
  const target = join(workDir, name);
  cpSync(example, target, {
    recursive: true,
    filter: source => !['node_modules', 'dist', '.olibia', '.turbo'].includes(source.split('/').pop() ?? '')
  });
  const modules = join(target, 'node_modules');
  mkdirSync(join(modules, '@types'), { recursive: true });
  for (const dependency of ['olibia', 'react', 'typescript', '@types/react']) {
    symlinkSync(realpathSync(join(example, 'node_modules', dependency)), join(modules, dependency), 'dir');
  }
  return target;
};

const replaceIn = (root, file, search, replacement) => {
  const path = join(root, file);
  const content = readFileSync(path, 'utf8');
  if (!content.includes(search)) throw new Error(`"${search}" no está en ${file}`);
  writeFileSync(path, content.replace(search, replacement));
};

/** Rompe la copia de cinco formas distintas. Devuelve los códigos que tiene que encontrar la validación. */
const breakExample = root => {
  // 1. HTML en el código del cliente.
  replaceIn(root, 'src/app/extensions/saldo/extension.tsx', '<Stack gap="small">', '<div>');
  replaceIn(root, 'src/app/extensions/saldo/extension.tsx', '</Stack>', '</div>');
  // 2. La red del navegador en el código del cliente.
  replaceIn(root, 'src/app/extensions/abrir-cobranza/extension.tsx', 'onTrigger: async () => {', "onTrigger: async () => {\n    await fetch('https://example.com/aviso');");
  // 3. Un id que no es un texto literal.
  replaceIn(root, 'src/app/extensions/cartera-por-etapa/extension.tsx', "id: 'cartera-por-etapa'", 'id: ACTION_ID');
  replaceIn(root, 'src/app/extensions/cartera-por-etapa/extension.tsx', 'export default', "const ACTION_ID = 'cartera-por-etapa';\n\nexport default");
  // 4. Una propiedad con un valor que el componente no acepta.
  replaceIn(root, 'src/app/pages/resumen/page.tsx', 'kind="bar"', 'kind="barras"');
  // 5. Un archivo de servidor que usa `process` sin importarlo de `olibia/server`.
  replaceIn(root, 'src/lib/payment-plan.server.ts', 'const MAX_INSTALLMENTS = 24;', 'const MAX_INSTALLMENTS = Number(process.env.MAX_INSTALLMENTS ?? 24);');
  return ['html_element', 'client_network', 'non_literal_value', 'type_error'];
};

const main = async () => {
  if (!existsSync(join(repo, 'packages', 'sdk', 'dist', 'cli', 'apps-mcp', 'server.js'))) {
    throw new Error('el paquete `olibia` no trae el MCP Olibia: Creador de Apps compilado. Corre `corepack pnpm build` antes.');
  }

  // Fuera del repo: una ruta absoluta es la única forma de que el servidor trabaje ahí.
  const workDir = realpathSync(mkdtempSync(join(tmpdir(), 'olibia-apps-mcp-')));
  say(`try-apps-mcp: servidor en ${example}`);
  say(`try-apps-mcp: carpeta de trabajo en ${workDir}`);
  let client = null;
  try {
    client = await startMcpClient(process.execPath, [binary, 'mcp'], { cwd: example });
    const { call } = { call: client.callTool };

    await step('saludo', async () => {
      const { serverInfo, instructions } = client.server;
      check(serverInfo?.name === 'olibia-apps', `el servidor se llama ${serverInfo?.name}`);
      check(typeof instructions === 'string' && instructions.includes('learn_olibia_apps'), 'las instrucciones no piden aprender primero');
      return `${serverInfo.name} ${serverInfo.version}`;
    });

    await step('lista de herramientas', async () => {
      const names = (await client.listTools()).map(tool => tool.name);
      check(JSON.stringify(names) === JSON.stringify(EXPECTED_TOOLS), `trae ${names.join(', ')}`);
      return `${names.length} herramientas`;
    });

    await step('recordatorio', async () => {
      const result = await call('list_actions');
      check(typeof result.data.reminder === 'string' && result.data.reminder.includes('learn_olibia_apps'), 'una herramienta no recordó llamar a `learn_olibia_apps`');
      return 'antes de aprender, las demás lo recuerdan';
    });

    await step('learn_olibia_apps', async () => {
      const result = await call('learn_olibia_apps');
      check(!result.isError && result.data.instructions.includes('## El ciclo de trabajo'), 'no trae el ciclo de trabajo');
      const after = await call('list_actions');
      check(after.data.reminder === undefined, 'el recordatorio sigue después de aprender');
      return `${result.data.instructions.length} caracteres, ${result.data.tools.length} herramientas en orden`;
    });

    await step('get_build_ways', async () => {
      const result = await call('get_build_ways');
      check(!result.isError && result.data.ways.length === 5, 'no trae las cinco formas');
      return result.data.ways.map(way => way.key).join(', ');
    });

    let docPath = '';
    await step('search_docs', async () => {
      const result = await call('search_docs', { query: 'acción personalizada formulario' });
      check(!result.isError && result.data.results.length > 0, 'la búsqueda no encontró nada');
      docPath = result.data.results[0].path;
      return `${result.data.results.length} páginas; la primera es ${docPath}`;
    });

    await step('fetch_doc', async () => {
      const result = await call('fetch_doc', { path: docPath || 'start-guide/ways-to-build' });
      check(!result.isError && result.data.markdown.startsWith('# '), 'la página no vino como Markdown');
      return `${result.data.path}: ${result.data.markdown.length} caracteres`;
    });

    let components = [];
    await step('list_components', async () => {
      const result = await call('list_components', { include_icons: true });
      check(!result.isError && result.data.components.length > 25 && result.data.icons.length > 100, 'el catálogo vino incompleto');
      components = result.data.components;
      return `${components.length} componentes, ${result.data.form_controls.length} controles de formulario, ${result.data.icons.length} íconos`;
    });

    const samples = [];
    await step('get_component', async () => {
      for (const component of components) {
        const result = await call('get_component', { name: component.name });
        check(!result.isError && result.data.sample.includes("from 'olibia/client'"), `${component.name} no trae su muestra`);
        samples.push({ type: result.data.node_type, sample: result.data.sample });
      }
      return `${samples.length} componentes, cada uno con sus propiedades y su muestra`;
    });

    await step('get_extension_schema', async () => {
      const kinds = ['record-action', 'bulk-record-action', 'record-widget', 'record-tab', 'object-action', 'command', 'page', 'settings'];
      for (const type of kinds) {
        const result = await call('get_extension_schema', { type, sample: 'both' });
        check(!result.isError && result.data.example.length > 0 && result.data.starter.length > 0, `${type} no trae sus muestras`);
      }
      return `${kinds.length} lugares, cada uno con sus campos y sus dos muestras`;
    });

    let operationId = '';
    await step('search_api', async () => {
      const result = await call('search_api', { query: 'crear un registro' });
      check(!result.isError && result.data.results.length > 0, 'la búsqueda no encontró operaciones');
      operationId = result.data.results[0].operation_id;
      return `${result.data.results.length} de ${result.data.total_operations} operaciones; la primera es ${operationId}`;
    });

    await step('get_api_operation', async () => {
      const result = await call('get_api_operation', { operation_id: operationId || 'createRecord' });
      check(!result.isError && result.data.example.startsWith('curl'), 'la operación no trae su ejemplo');
      return `${result.data.method} ${result.data.path}, alcances ${result.data.access.scopes.flat().join(', ') || 'ninguno'}`;
    });

    await step('list_actions', async () => {
      const result = await call('list_actions');
      check(!result.isError && result.data.actions.some(action => action.key === 'crm.note.create'), 'no trae las acciones de Olibia');
      return `${result.data.actions.length} acciones`;
    });

    const newApp = join(workDir, 'app-nueva');
    await step('create_app', async () => {
      const result = await call('create_app', { slug: 'app-nueva', name: 'App nueva', directory: newApp });
      check(!result.isError, result.text);
      check(existsSync(join(newApp, 'olibia.config.ts')) && existsSync(join(newApp, 'AGENTS.md')), 'la app creada no trae sus archivos');
      return `${result.data.files.length} archivos en ${newApp}`;
    });

    await step('add_extension', async () => {
      const result = await call('add_extension', { kind: 'record-tab', id: 'seguimiento', label: 'Seguimiento', objects: ['company'], path: newApp });
      check(!result.isError, result.text);
      check(existsSync(join(newApp, result.data.files[0])), 'no creó el archivo');
      return result.data.files.join(', ');
    });

    await step('validate_app', async () => {
      const result = await call('validate_app');
      check(!result.isError, result.text);
      check(result.data.ok && result.data.issues.length === 0, `el ejemplo no pasa: ${JSON.stringify(result.data.issues)}`);
      return `el ejemplo pasa: ${result.data.counts.extensions} extensiones y ${result.data.counts.pages} página`;
    });

    await step('validate_app (rota)', async () => {
      const broken = copyExample(workDir, 'cobranza-rota');
      const expected = breakExample(broken);
      const result = await call('validate_app', { path: broken });
      check(!result.isError, result.text);
      check(!result.data.ok, 'la copia rota pasó la validación');
      const codes = [...new Set(result.data.issues.map(issue => issue.code))];
      const missing = expected.filter(code => !codes.includes(code));
      check(missing.length === 0, `no encontró ${missing.join(', ')}; encontró ${codes.join(', ')}`);
      const withoutPlace = result.data.issues.filter(issue => !issue.file || !issue.line);
      check(withoutPlace.length === 0, `hay problemas sin archivo o sin línea: ${withoutPlace.map(issue => issue.code).join(', ')}`);
      const withoutFix = result.data.issues.filter(issue => !issue.fix);
      check(withoutFix.length === 0, `hay problemas sin arreglo sugerido: ${withoutFix.map(issue => issue.code).join(', ')}`);
      const serverFix = result.data.issues.find(issue => issue.file === 'src/lib/payment-plan.server.ts')?.fix ?? '';
      check(serverFix.includes("from 'olibia/server'"), 'el arreglo del archivo de servidor no pide importar de `olibia/server`');
      check(result.data.failed_attempts === 1 && result.data.next.includes('Intento 1 de 3'), 'no cuenta los intentos');
      return `${result.data.counts.errors} errores: ${codes.join(', ')}`;
    });

    const clean = copyExample(workDir, 'cobranza-limpia');
    await step('muestras', async () => {
      // La muestra de cada componente, como un archivo más de la app: los tipos del SDK la revisan.
      for (const { type, sample } of samples) {
        mkdirSync(join(clean, 'src', 'mcp-samples'), { recursive: true });
        writeFileSync(join(clean, 'src', 'mcp-samples', `${type}.tsx`), sample);
      }
      const result = await call('validate_app', { path: clean });
      check(!result.isError, result.text);
      const problems = result.data.issues.filter(issue => issue.file?.startsWith('src/mcp-samples/'));
      check(problems.length === 0, problems.map(issue => `${issue.file}:${issue.line} ${issue.message}`).join('\n         '));
      rmSync(join(clean, 'src', 'mcp-samples'), { recursive: true });
      return `las ${samples.length} muestras compilan contra los tipos de \`olibia\``;
    });

    await step('build_app', async () => {
      const result = await call('build_app', { path: clean });
      check(!result.isError, result.text);
      check(result.data.ok && existsSync(result.data.package.path), `no generó el paquete: ${JSON.stringify(result.data.issues)}`);
      check(result.data.upload.includes('no sube nada'), 'no dice que no sube nada');
      const { manifest } = result.data;
      return `${result.data.package.path.split('/').pop()} (${result.data.package.size}): ${manifest.places.length} lugares, permisos ${manifest.permissions.join(', ')}, hosts ${manifest.hosts.fetch.join(', ')}`;
    });

    await step('submit_feedback', async () => {
      const result = await call('submit_feedback', { message: 'Nota de prueba de try-apps-mcp', category: 'tool', tool: 'validate_app', path: clean });
      check(!result.isError, result.text);
      check(result.data.saved && result.data.sent === false && existsSync(result.data.file), 'la nota no quedó en un archivo local');
      return `${result.data.file.replace(`${clean}/`, '')}, sin enviar`;
    });

    await step('rutas', async () => {
      const result = await call('validate_app', { path: '../../..' });
      check(result.isError && result.text.includes('path_outside_root'), 'aceptó una ruta relativa que sale de la carpeta del servidor');
      return 'una ruta relativa que sale de la carpeta del servidor se rechaza';
    });

    await step('cierre', async () => {
      const code = await client.close();
      client = null;
      check(code === 0, `el servidor terminó con código ${code}`);
      return 'el servidor termina cuando el cliente cierra';
    });
  } finally {
    if (client) await client.close().catch(() => undefined);
    if (keep) say(`try-apps-mcp: la carpeta de trabajo queda en ${workDir}`);
    else rmSync(workDir, { recursive: true, force: true });
  }

  say(failures === 0 ? 'try-apps-mcp: todo pasa' : `try-apps-mcp: ${failures} ${failures === 1 ? 'paso falló' : 'pasos fallaron'}`);
  if (failures > 0) process.exit(1);
};

main().catch(error => {
  process.stderr.write(`try-apps-mcp: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
