import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isPermittedHost } from '@olibia-internal/protocol';
import * as esbuild from 'esbuild';
import type ts from 'typescript';
import { failureIssues } from '../build/messages';
import { issueOf, type Issue, type IssueCode } from '../issues';
import { KEBAB_CASE } from './discovery';
import { CONFIG_FILE, isFile } from './paths';
import { createStaticReader } from './static';
import type { TypeScript } from './typescript';

// ── `olibia.config.ts` ──────────────────────────────────────────────────────
//
// Lleva lo que otros SDK guardan en una consola: nombre, ícono, alcances,
// hosts permitidos y conexiones. El CLI lo evalúa (es un módulo sin efectos)
// y copia sus valores al manifiesto.

export interface ConfigConnection {
  key: string;
  label: string;
  kind: 'secret' | 'oauth2';
  scope: 'workspace' | 'user';
}

export interface AppConfig {
  /** `null`: no lo trae; sale del nombre del paquete. */
  slug: string | null;
  name: string;
  description: string | null;
  icon: { name: string; color?: string } | null;
  scopes: string[];
  permittedHosts: { fetch: string[]; images: string[]; links: string[] };
  connections: ConfigConnection[];
  /** La app usa la API sin una persona, desde su propio servidor. */
  appToken: boolean;
}

export interface ConfigOptions {
  icons?: ReadonlySet<string> | null;
  iconColors?: ReadonlySet<string> | null;
}

const KNOWN_KEYS = ['slug', 'name', 'description', 'icon', 'scopes', 'permittedHosts', 'connections', 'appToken'];
const HOST_LISTS = ['fetch', 'images', 'links'] as const;
const SCOPE = /^[a-z_]+:[a-z_]+$/;
const MAX_NAME = 60;
const MAX_DESCRIPTION = 140;
const MAX_SCOPES = 40;
const MAX_SCOPE_LENGTH = 60;
const MAX_HOSTS = 20;
const MAX_CONNECTIONS = 10;
const MAX_ICON_NAME = 40;
const MAX_ICON_COLOR = 20;
const MAX_SLUG = 64;

type Path = readonly (string | number)[];

/** Dónde está escrita cada parte de la configuración, para señalar la línea. */
type LineLookup = (path: Path) => number | null;

const createLineLookup = (tsApi: TypeScript | null, file: string, text: string): LineLookup => {
  if (!tsApi) return () => null;
  const reader = createStaticReader(tsApi, file, text);
  const exported = reader.defaultExport();
  if (!exported) return () => null;
  const call = reader.callOf(exported, 'defineConfig');
  const start: ts.Expression | undefined = call ? call.arguments[0] : exported;
  if (!start) return () => null;
  return path => {
    let current: ts.Expression = reader.unwrap(start);
    for (const segment of path) {
      let next: ts.Expression | undefined;
      if (typeof segment === 'string') {
        const object = reader.objectOf(current);
        next = object ? reader.propertiesOf(object).get(segment) : undefined;
      } else {
        next = reader.arrayOf(current)?.elements[segment];
      }
      // Si una parte no está escrita como literal, se señala lo más cercano.
      if (!next) break;
      current = reader.unwrap(next);
    }
    return reader.lineOf(current);
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// `olibia.config.ts` importa `defineConfig` de `olibia`. Para leerlo no hace
// falta el paquete: alcanza con una función que devuelve lo que recibe.
const CONFIG_SHIM = 'export const defineConfig = config => config;\n';

const shimPlugin: esbuild.Plugin = {
  name: 'olibia-config-shim',
  setup(build) {
    build.onResolve({ filter: /^olibia$/ }, () => ({ path: 'olibia', namespace: 'olibia-config-shim' }));
    build.onLoad({ filter: /.*/, namespace: 'olibia-config-shim' }, () => ({ contents: CONFIG_SHIM, loader: 'js' }));
  }
};

const evaluateConfig = async (root: string): Promise<{ value: unknown; issues: Issue[] }> => {
  let code: string;
  try {
    const result = await esbuild.build({
      absWorkingDir: root,
      entryPoints: [join(root, CONFIG_FILE)],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      logLevel: 'silent',
      plugins: [shimPlugin]
    });
    code = result.outputFiles[0]?.text ?? '';
  } catch (error) {
    return { value: undefined, issues: failureIssues(error, 'config_load_failed') };
  }
  try {
    const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
    const module = (await import(url)) as { default?: unknown };
    return { value: module.default, issues: [] };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      value: undefined,
      issues: [issueOf('config_load_failed', `\`${CONFIG_FILE}\` falló al evaluarse: ${reason}`, CONFIG_FILE, 1)]
    };
  }
};

const validateConfig = (value: unknown, lineOf: LineLookup, options: ConfigOptions): { config: AppConfig | null; issues: Issue[] } => {
  const issues: Issue[] = [];
  const fail = (code: IssueCode, message: string, path: Path): void => {
    issues.push(issueOf(code, message, CONFIG_FILE, lineOf(path) ?? 1));
  };
  if (!isRecord(value)) {
    return {
      config: null,
      issues: [
        issueOf(
          'config_invalid_export',
          `\`${CONFIG_FILE}\` tiene que exportar por defecto \`defineConfig({ name, ... })\`.`,
          CONFIG_FILE,
          1
        )
      ]
    };
  }

  for (const key of Object.keys(value)) {
    if (!KNOWN_KEYS.includes(key)) {
      issues.push(
        issueOf(
          'config_unknown_key',
          `\`${key}\` no es una opción de la configuración y se ignora. Las opciones son: ${KNOWN_KEYS.join(', ')}.`,
          CONFIG_FILE,
          lineOf([key])
        )
      );
    }
  }

  let slug: string | null = null;
  if (value.slug !== undefined) {
    if (typeof value.slug !== 'string' || value.slug.length > MAX_SLUG || !KEBAB_CASE.test(value.slug)) {
      fail('invalid_slug', '`slug` identifica la app y va en kebab-case: minúsculas, números y guiones, como `cobranza`.', ['slug']);
    } else {
      slug = value.slug;
    }
  }

  let name = '';
  if (typeof value.name !== 'string' || value.name.trim() === '' || value.name.trim().length > MAX_NAME) {
    fail('invalid_name', `\`name\` es el nombre que ve la persona: un texto de 1 a ${MAX_NAME} caracteres.`, ['name']);
  } else {
    name = value.name.trim();
  }

  let description: string | null = null;
  if (value.description !== undefined) {
    if (typeof value.description !== 'string' || value.description.trim().length > MAX_DESCRIPTION) {
      fail('invalid_description', `\`description\` es un texto de hasta ${MAX_DESCRIPTION} caracteres.`, ['description']);
    } else if (value.description.trim() !== '') {
      description = value.description.trim();
    }
  }

  let icon: AppConfig['icon'] = null;
  if (value.icon !== undefined) {
    const candidate = value.icon;
    if (
      !isRecord(candidate) ||
      typeof candidate.name !== 'string' ||
      candidate.name === '' ||
      candidate.name.length > MAX_ICON_NAME ||
      (candidate.color !== undefined &&
        (typeof candidate.color !== 'string' || candidate.color === '' || candidate.color.length > MAX_ICON_COLOR))
    ) {
      fail('invalid_icon', "`icon` es `{ name, color }` con un ícono y un color del catálogo, como `{ name: 'wallet', color: 'green' }`.", ['icon']);
    } else if (options.icons && !options.icons.has(candidate.name)) {
      fail('unknown_icon', `El ícono \`${candidate.name}\` no existe en el catálogo de Olibia.`, ['icon', 'name']);
    } else if (typeof candidate.color === 'string' && options.iconColors && !options.iconColors.has(candidate.color)) {
      fail(
        'unknown_icon_color',
        `El color \`${candidate.color}\` no existe. Los colores son: ${[...options.iconColors].join(', ')}.`,
        ['icon', 'color']
      );
    } else {
      icon = { name: candidate.name, ...(typeof candidate.color === 'string' ? { color: candidate.color } : {}) };
    }
  }

  const scopes: string[] = [];
  if (value.scopes !== undefined) {
    if (!Array.isArray(value.scopes) || value.scopes.length > MAX_SCOPES) {
      fail('invalid_scopes', `\`scopes\` es una lista de hasta ${MAX_SCOPES} alcances, como \`records:read\`.`, ['scopes']);
    } else {
      value.scopes.forEach((scope: unknown, index) => {
        if (typeof scope !== 'string' || scope.length > MAX_SCOPE_LENGTH || !SCOPE.test(scope)) {
          fail('invalid_scope', `El alcance \`${String(scope)}\` no tiene la forma \`recurso:permiso\`, como \`records:read\`.`, ['scopes', index]);
        } else if (!scopes.includes(scope)) {
          scopes.push(scope);
        }
      });
    }
  }

  const permittedHosts: AppConfig['permittedHosts'] = { fetch: [], images: [], links: [] };
  if (value.permittedHosts !== undefined) {
    const hosts = value.permittedHosts;
    if (!isRecord(hosts)) {
      fail('invalid_permitted_hosts', '`permittedHosts` es `{ fetch, images, links }`, cada uno una lista de direcciones https.', ['permittedHosts']);
    } else {
      for (const key of Object.keys(hosts)) {
        if (!(HOST_LISTS as readonly string[]).includes(key)) {
          issues.push(
            issueOf(
              'config_unknown_key',
              `\`permittedHosts.${key}\` no existe y se ignora. Las listas son: ${HOST_LISTS.join(', ')}.`,
              CONFIG_FILE,
              lineOf(['permittedHosts', key])
            )
          );
        }
      }
      for (const list of HOST_LISTS) {
        const entries = hosts[list];
        if (entries === undefined) continue;
        if (!Array.isArray(entries) || entries.length > MAX_HOSTS) {
          fail('invalid_permitted_hosts', `\`permittedHosts.${list}\` es una lista de hasta ${MAX_HOSTS} direcciones.`, ['permittedHosts', list]);
          continue;
        }
        entries.forEach((host: unknown, index) => {
          if (typeof host !== 'string' || !isPermittedHost(host)) {
            fail(
              'invalid_host',
              `\`${String(host)}\` no es un destino válido. Va como \`https://host\` o \`https://host/prefijo\`: solo https, sin comodines, sin usuario ni contraseña y sin \`localhost\`.`,
              ['permittedHosts', list, index]
            );
          } else if (!permittedHosts[list].includes(host)) {
            permittedHosts[list].push(host);
          }
        });
      }
    }
  }

  const connections: ConfigConnection[] = [];
  if (value.connections !== undefined) {
    if (!Array.isArray(value.connections) || value.connections.length > MAX_CONNECTIONS) {
      fail('invalid_connections', `\`connections\` es una lista de hasta ${MAX_CONNECTIONS} conexiones.`, ['connections']);
    } else {
      value.connections.forEach((connection: unknown, index) => {
        const path: Path = ['connections', index];
        if (!isRecord(connection)) {
          fail('invalid_connection', 'Una conexión es `{ key, label, kind, scope }`.', path);
          return;
        }
        const { key, label, kind, scope } = connection;
        if (typeof key !== 'string' || key.length > MAX_SLUG || !KEBAB_CASE.test(key)) {
          fail('invalid_connection', 'La `key` de una conexión va en kebab-case, como `erp`.', [...path, 'key']);
          return;
        }
        if (typeof label !== 'string' || label.trim() === '' || label.trim().length > MAX_NAME) {
          fail('invalid_connection', `La conexión \`${key}\` necesita un \`label\` de 1 a ${MAX_NAME} caracteres.`, [...path, 'label']);
          return;
        }
        if (kind !== 'secret' && kind !== 'oauth2') {
          fail('invalid_connection', `La conexión \`${key}\`: \`kind\` es \`secret\` u \`oauth2\`.`, [...path, 'kind']);
          return;
        }
        if (scope !== 'workspace' && scope !== 'user') {
          fail('invalid_connection', `La conexión \`${key}\`: \`scope\` es \`workspace\` o \`user\`.`, [...path, 'scope']);
          return;
        }
        if (connections.some(existing => existing.key === key)) {
          fail('duplicate_connection_key', `Hay dos conexiones con la key \`${key}\`.`, [...path, 'key']);
          return;
        }
        connections.push({ key, label: label.trim(), kind, scope });
      });
    }
  }

  let appToken = false;
  if (value.appToken !== undefined) {
    if (typeof value.appToken !== 'boolean') {
      fail('invalid_app_token', '`appToken` es `true` o `false`: dice si la app usa la API sin que una persona la esté usando.', ['appToken']);
    } else {
      appToken = value.appToken;
    }
  }
  if (appToken && scopes.length === 0 && !issues.some(issue => issue.code === 'invalid_scopes' || issue.code === 'invalid_scope')) {
    fail('app_token_without_scopes', 'La app declara `appToken` pero no pide ningún alcance en `scopes`: sin alcances no puede usar la API.', ['scopes']);
  }

  const failed = issues.some(issue => issue.severity === 'error');
  return {
    config: failed ? null : { slug, name, description, icon, scopes, permittedHosts, connections, appToken },
    issues
  };
};

export const loadConfig = async (
  root: string,
  tsApi: TypeScript | null,
  options: ConfigOptions = {}
): Promise<{ config: AppConfig | null; issues: Issue[] }> => {
  const path = join(root, CONFIG_FILE);
  if (!isFile(path)) {
    return {
      config: null,
      issues: [
        issueOf(
          'config_missing',
          `No se encontró \`${CONFIG_FILE}\` en la raíz del proyecto. Lleva el nombre de la app, sus alcances y sus hosts permitidos.`
        )
      ]
    };
  }
  const evaluated = await evaluateConfig(root);
  if (evaluated.issues.length > 0) return { config: null, issues: evaluated.issues };
  const lineOf = createLineLookup(tsApi, path, readFileSync(path, 'utf8'));
  return validateConfig(evaluated.value, lineOf, options);
};
