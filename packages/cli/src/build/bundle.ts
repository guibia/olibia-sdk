import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { LIMITS } from '@olibia-internal/protocol';
import * as esbuild from 'esbuild';
import { issueOf, type Issue } from '../issues';
import type { Discovery } from '../project/discovery';
import { SOURCE_DIR, serverFunctionName } from '../project/paths';
import { CLIENT_ENTRY_NAME, SERVER_ENTRY_NAME, generateClientEntry, generateServerEntry, generateServerStub } from './entry';
import { failureIssues } from './messages';

// ── Empaquetar con esbuild ──────────────────────────────────────────────────
//
// El código del cliente sale en un solo archivo que el Worker carga con
// `importScripts`. No trae `react` ni el SDK: esos imports apuntan al global
// `__OLIBIA_SDK__`, que el runtime deja listo antes de evaluar la app.

export type BuildMode = 'production' | 'development';

export const SDK_GLOBAL = '__OLIBIA_SDK__';

/** Qué parte del global reemplaza a cada import. */
export const SDK_EXTERNALS: Readonly<Record<string, string>> = {
  react: 'React',
  'react/jsx-runtime': 'jsxRuntime',
  olibia: 'shared',
  'olibia/client': 'client'
};

const EXTERNAL_NAMESPACE = 'olibia-sdk-global';
const STUB_NAMESPACE = 'olibia-server-stub';

/** Lo que solo una copia de React trae: sus internos compartidos con el reconciliador. */
const REACT_MARKERS = [
  '__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE',
  '__SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE',
  '__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED'
];
const REACT_PACKAGE = /(^|\/)node_modules\/(react|react-dom|react-reconciler|scheduler)\//;
/** `eval(...)` directo o indirecto. El marco de Olibia lo bloquea: la app fallaría al abrir. */
const EVAL_CALL = /\beval\s*\(|\(\s*0\s*,\s*eval\s*\)/;
const FUNCTION_CONSTRUCTOR = /\bnew\s+Function\s*\(/;

export interface ClientBundle {
  code: Uint8Array;
  sha256: string;
  bytes: number;
  /** Los archivos del proyecto que entraron, relativos a la raíz. */
  inputs: string[];
}

export interface BundleInput {
  root: string;
  discovery: Discovery;
  catalog: string;
  slug: string;
  version: string;
  mode: BuildMode;
}

export const sha256Hex = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const posix = (path: string): string => path.split('\\').join('/');

/** Los imports de `react` y del SDK salen del global que pone el runtime. */
const sdkGlobalPlugin = (): esbuild.Plugin => ({
  name: 'olibia-sdk-global',
  setup(build) {
    build.onResolve({ filter: /^(react|react\/jsx-runtime|olibia|olibia\/client)$/ }, args => ({
      path: args.path,
      namespace: EXTERNAL_NAMESPACE
    }));
    build.onLoad({ filter: /.*/, namespace: EXTERNAL_NAMESPACE }, args => ({
      contents: `module.exports = globalThis.${SDK_GLOBAL}.${SDK_EXTERNALS[args.path] ?? 'shared'};\n`,
      loader: 'js'
    }));
    build.onResolve({ filter: /^olibia\/(server|testing)$/ }, args => ({
      errors: [
        {
          text:
            args.path === 'olibia/server'
              ? '`olibia/server` solo se importa desde un archivo `*.server.ts`: ese código corre en el servidor, no en el navegador.'
              : '`olibia/testing` es para las pruebas: no se importa desde el código de la app.'
        }
      ]
    }));
    build.onResolve({ filter: /^react-dom($|\/)/ }, () => ({
      errors: [
        {
          text: '`react-dom` no existe dentro de Olibia: la app no tiene DOM. La interfaz se describe con los componentes de `olibia/client`.'
        }
      ]
    }));
    build.onResolve({ filter: /^react\/jsx-dev-runtime$/ }, () => ({
      errors: [{ text: 'Usa `react/jsx-runtime`: el runtime de Olibia no trae `react/jsx-dev-runtime`.' }]
    }));
  }
});

/** En el cliente, un `*.server.ts` se reemplaza por una llamada al puente. */
const serverStubPlugin = (root: string): esbuild.Plugin => ({
  name: 'olibia-server-stub',
  setup(build) {
    build.onResolve({ filter: /\.server(\.(ts|js))?$/ }, async args => {
      const data = args.pluginData as { skipServerStub?: boolean } | undefined;
      if (data?.skipServerStub) return undefined;
      const resolved = await build.resolve(args.path, {
        kind: args.kind,
        resolveDir: args.resolveDir,
        importer: args.importer,
        pluginData: { skipServerStub: true }
      });
      if (resolved.errors.length > 0) return { errors: resolved.errors };
      return { path: resolved.path, namespace: STUB_NAMESPACE };
    });
    build.onLoad({ filter: /.*/, namespace: STUB_NAMESPACE }, args => {
      const name = serverFunctionName(root, args.path);
      if (!name) {
        return {
          errors: [{ text: `Las funciones de servidor van bajo \`${SOURCE_DIR}/\`: mueve \`${posix(args.path)}\` ahí.` }]
        };
      }
      return { contents: generateServerStub(name), loader: 'js', resolveDir: root };
    });
  }
});

/** Lo de `node_modules` va minificado; el código propio queda legible para quien lo revisa. */
const minifyDependenciesPlugin = (): esbuild.Plugin => ({
  name: 'olibia-minify-dependencies',
  setup(build) {
    build.onLoad({ filter: /[\\/]node_modules[\\/].+\.(js|mjs|cjs)$/ }, async args => {
      const source = await readFile(args.path, 'utf8');
      const result = await esbuild.transform(source, {
        loader: 'js',
        minify: true,
        target: 'es2022',
        sourcefile: args.path,
        legalComments: 'none'
      });
      return { contents: result.code, loader: 'js' };
    });
  }
});

/** Quién trajo una copia de React, para decirlo en el error. */
const importerOf = (metafile: esbuild.Metafile, target: string): string | null => {
  for (const [input, info] of Object.entries(metafile.inputs)) {
    if (REACT_PACKAGE.test(input)) continue;
    if (info.imports.some(item => item.path === target)) return input;
  }
  return null;
};

const contentIssues = (code: Uint8Array, metafile: esbuild.Metafile): Issue[] => {
  const issues: Issue[] = [];
  const text = new TextDecoder().decode(code);
  const reactInput = Object.keys(metafile.inputs).find(input => REACT_PACKAGE.test(input));
  if (reactInput || REACT_MARKERS.some(marker => text.includes(marker))) {
    const importer = reactInput ? importerOf(metafile, reactInput) : null;
    const who = importer ? ` Lo trae \`${importer}\`.` : '';
    issues.push(
      issueOf(
        'react_in_bundle',
        `Una copia de React quedó dentro del paquete.${who} Olibia pone su propio React: quita la dependencia que lo incluye o usa una que no dependa de \`react-dom\`.`,
        importer && !importer.includes('node_modules') ? importer : null
      )
    );
  }
  if (EVAL_CALL.test(text)) {
    issues.push(issueOf('eval_used', 'El código usa `eval`, que Olibia bloquea. Quítalo, o cambia la dependencia que lo usa.'));
  }
  if (FUNCTION_CONSTRUCTOR.test(text)) {
    issues.push(
      issueOf('function_constructor_used', 'El código usa `new Function(...)`, que Olibia bloquea. Quítalo, o cambia la dependencia que lo usa.')
    );
  }
  if (code.byteLength > LIMITS.clientBundleBytes) {
    issues.push(
      issueOf(
        'bundle_too_large',
        `El código del cliente pesa ${formatBytes(code.byteLength)} y el tope es ${formatBytes(LIMITS.clientBundleBytes)}. Revisa las dependencias que suma la app.`
      )
    );
  }
  return issues;
};

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

/** El código del cliente: un archivo que el Worker carga con `importScripts`. */
export const bundleClient = async (input: BundleInput): Promise<{ bundle: ClientBundle | null; issues: Issue[] }> => {
  const production = input.mode === 'production';
  let result: esbuild.BuildResult<{ write: false; metafile: true }>;
  try {
    result = await esbuild.build({
      absWorkingDir: input.root,
      stdin: {
        contents: generateClientEntry(input.discovery, input.catalog),
        resolveDir: input.root,
        sourcefile: CLIENT_ENTRY_NAME,
        loader: 'ts'
      },
      bundle: true,
      write: false,
      metafile: true,
      format: 'iife',
      platform: 'browser',
      target: 'es2022',
      jsx: 'automatic',
      jsxDev: false,
      charset: 'utf8',
      legalComments: 'none',
      logLevel: 'silent',
      treeShaking: true,
      define: { 'process.env.NODE_ENV': JSON.stringify(input.mode) },
      banner: { js: `/* ${input.slug} ${input.version} · app de Olibia */` },
      plugins: [sdkGlobalPlugin(), serverStubPlugin(input.root), ...(production ? [minifyDependenciesPlugin()] : [])]
    });
  } catch (error) {
    return { bundle: null, issues: failureIssues(error, 'bundle_failed') };
  }
  const output = result.outputFiles[0];
  if (!output) return { bundle: null, issues: [issueOf('bundle_failed', 'esbuild no generó el código del cliente.')] };
  const code = output.contents;
  const issues = contentIssues(code, result.metafile);
  const inputs = Object.keys(result.metafile.inputs)
    .map(posix)
    .filter(file => !file.includes(':') && !file.includes('node_modules/') && file !== CLIENT_ENTRY_NAME);
  return {
    bundle: issues.length > 0 ? null : { code, sha256: sha256Hex(code), bytes: code.byteLength, inputs },
    issues
  };
};

/**
 * Las funciones de servidor en un módulo de Node. Solo lo usa `olibia dev`,
 * que las corre en la máquina de quien programa.
 */
export const bundleServer = async (
  input: Pick<BundleInput, 'root' | 'discovery' | 'mode'>
): Promise<{ code: Uint8Array | null; issues: Issue[] }> => {
  try {
    const result = await esbuild.build({
      absWorkingDir: input.root,
      stdin: {
        contents: generateServerEntry(input.discovery),
        resolveDir: input.root,
        sourcefile: SERVER_ENTRY_NAME,
        loader: 'ts'
      },
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      // Las dependencias se cargan del `node_modules` del proyecto, como en cualquier programa de Node.
      packages: 'external',
      charset: 'utf8',
      logLevel: 'silent',
      define: { 'process.env.NODE_ENV': JSON.stringify(input.mode) }
    });
    const output = result.outputFiles[0];
    if (!output) return { code: null, issues: [issueOf('server_bundle_failed', 'esbuild no generó las funciones de servidor.')] };
    return { code: output.contents, issues: [] };
  } catch (error) {
    return { code: null, issues: failureIssues(error, 'server_bundle_failed') };
  }
};
