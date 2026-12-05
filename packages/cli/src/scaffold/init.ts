import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { CliError, EXIT } from '../issues';
import { SLUG_RULE, isValidSlug } from '../project/load';
import { SDK_PACKAGE, ownPackage } from '../project/sdk-info';
import { labelFromId } from './add';
import { TEMPLATE_FILES } from './template.generated';

// ── `olibia init`: una app nueva a partir de la plantilla ───────────────────
//
// Es lo que corre `npm create olibia@latest <slug>`. Copia la plantilla, que
// viaja dentro del CLI, y le pone el slug, el nombre y la versión del SDK.

export interface InitOptions {
  slug: string;
  /** La carpeta donde queda. Por defecto, una con el nombre del slug. */
  dir?: string | undefined;
  /** El nombre que ve la persona. Por defecto sale del slug. */
  name?: string | undefined;
  /** Con qué versión de `olibia` nace el proyecto. Por defecto, la de este CLI. */
  sdkSpec?: string | undefined;
}

export interface InitResult {
  root: string;
  slug: string;
  name: string;
  /** Los archivos creados, relativos a la raíz de la app. */
  files: string[];
}

/** Para instalar el SDK desde otro lado (un archivo, una etiqueta). Lo usa la prueba de instalación. */
export const SDK_SPEC_ENV = 'OLIBIA_SDK_SPEC';

const MAX_NAME_LENGTH = 60;

const PLACEHOLDERS = {
  slug: '__APP_SLUG__',
  name: '__APP_NAME__',
  sdk: '__OLIBIA_SDK_SPEC__'
} as const;

/** La versión de `olibia` que pide una app nueva: la de este CLI y sus compatibles. */
export const defaultSdkSpec = (): string => {
  const own = ownPackage();
  return own.name === SDK_PACKAGE || own.version !== '0.0.0' ? `^${own.version}` : 'latest';
};

const fill = (content: string, values: { slug: string; name: string; sdk: string }): string =>
  content
    .replaceAll(PLACEHOLDERS.slug, values.slug)
    .replaceAll(PLACEHOLDERS.name, values.name)
    .replaceAll(PLACEHOLDERS.sdk, values.sdk);

export const initProject = (cwd: string, options: InitOptions, env: Readonly<Record<string, string | undefined>> = process.env): InitResult => {
  const { slug } = options;
  if (!isValidSlug(slug)) {
    throw new CliError('invalid_slug', `El slug \`${slug}\` no sirve: ${SLUG_RULE}.`, EXIT.usage);
  }
  const name = (options.name ?? labelFromId(slug)).trim();
  if (name === '' || name.length > MAX_NAME_LENGTH) {
    throw new CliError('invalid_name', `El nombre de la app tiene de 1 a ${MAX_NAME_LENGTH} caracteres.`, EXIT.usage);
  }
  const root = resolve(cwd, options.dir ?? slug);
  if (existsSync(root) && readdirSync(root).length > 0) {
    throw new CliError('directory_not_empty', `La carpeta \`${root}\` ya existe y no está vacía. Elige otro slug o usa \`--dir\`.`);
  }
  const sdk = options.sdkSpec ?? env[SDK_SPEC_ENV] ?? defaultSdkSpec();
  // El nombre va dentro de comillas en los JSON y en el código: se escapa según el archivo.
  const nameFor = (file: string): string => {
    if (file.endsWith('.json')) return JSON.stringify(name).slice(1, -1);
    if (/\.tsx?$/.test(file)) return name.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
    return name;
  };

  const files = Object.keys(TEMPLATE_FILES).sort();
  if (files.length === 0) {
    throw new CliError('template_missing', 'Este CLI no trae la plantilla de una app. Vuelve a instalar `olibia`.');
  }
  for (const file of files) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, fill(TEMPLATE_FILES[file] ?? '', { slug, name: nameFor(file), sdk }));
  }
  return { root, slug, name, files };
};
