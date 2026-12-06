import { resolve } from 'node:path';
import { issueOf, hasErrors, type Issue } from '../issues';
import { loadConfig, type AppConfig } from './config';
import { KEBAB_CASE, discoverProject, type Discovery } from './discovery';
import { readProjectPackage, slugFromPackageName, type ProjectPackage } from './package-json';
import { CONFIG_FILE } from './paths';
import { resolveSdkInfo, type SdkInfo } from './sdk-info';
import { loadTypeScript, type TypeScript } from './typescript';

// ── El proyecto, leído entero ───────────────────────────────────────────────
//
// Junta `package.json`, `olibia.config.ts` y lo que se descubre en las
// carpetas. Es la entrada de todo lo demás: el manifiesto, el paquete, la
// validación y el servidor de desarrollo.

export interface Project {
  root: string;
  /** `null` si no se pudo determinar. */
  slug: string | null;
  version: string | null;
  pkg: ProjectPackage | null;
  config: AppConfig | null;
  discovery: Discovery;
  sdk: SdkInfo;
  typescript: TypeScript;
  issues: Issue[];
}

/** Un proyecto sin errores: tiene todo lo que hace falta para compilar. */
export interface ReadyProject extends Project {
  slug: string;
  version: string;
  pkg: ProjectPackage;
  config: AppConfig;
}

/** El slug de una app va de 3 a 40 caracteres. */
export const SLUG_MIN_LENGTH = 3;
export const SLUG_MAX_LENGTH = 40;

export const isValidSlug = (slug: string): boolean =>
  slug.length >= SLUG_MIN_LENGTH && slug.length <= SLUG_MAX_LENGTH && KEBAB_CASE.test(slug);

export const SLUG_RULE = `va en kebab-case (minúsculas, números y guiones, como \`cobranza\`) y tiene de ${SLUG_MIN_LENGTH} a ${SLUG_MAX_LENGTH} caracteres`;

export const loadProject = async (rootDir: string): Promise<Project> => {
  const root = resolve(rootDir);
  const typescript = loadTypeScript(root);
  const sdk = resolveSdkInfo(root);
  const issues: Issue[] = [];

  const { pkg, issues: packageIssues } = readProjectPackage(root);
  issues.push(...packageIssues);

  const { config, issues: configIssues } = await loadConfig(root, typescript, { icons: sdk.icons, iconColors: sdk.iconColors });
  issues.push(...configIssues);

  const discovery = discoverProject(typescript, root, {
    ...(sdk.icons ? { icons: sdk.icons } : {}),
    ...(config?.appToken ? { appToken: true } : {})
  });
  issues.push(...discovery.issues);

  let slug: string | null = null;
  if (config) {
    const candidate = config.slug ?? slugFromPackageName(pkg?.name ?? null);
    if (candidate && isValidSlug(candidate)) {
      slug = candidate;
    } else if (config.slug) {
      issues.push(issueOf('invalid_slug', `El \`slug\` \`${config.slug}\` no sirve: ${SLUG_RULE}.`, CONFIG_FILE, 1));
    } else {
      issues.push(
        issueOf(
          'invalid_slug',
          `La app necesita un slug y \`${candidate ?? ''}\` (el nombre de \`package.json\`) no sirve: ${SLUG_RULE}. Agrega \`slug\` en \`${CONFIG_FILE}\`.`,
          CONFIG_FILE,
          1
        )
      );
    }
  }

  return { root, slug, version: pkg?.version ?? null, pkg, config, discovery, sdk, typescript, issues };
};

export const isReady = (project: Project): project is ReadyProject =>
  !hasErrors(project.issues) &&
  project.slug !== null &&
  project.version !== null &&
  project.pkg !== null &&
  project.config !== null;
