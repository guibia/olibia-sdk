import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AppManifest } from '@olibia-internal/protocol';
import { hasErrors, type Issue } from '../issues';
import { isReady, loadProject, type Project } from '../project/load';
import { REGISTER_TYPES_FILE, WORK_DIR } from '../project/paths';
import { bundleClient, type BuildMode, type ClientBundle } from './bundle';
import { generateRegisterTypes } from './entry';
import { createManifest } from './manifest';
import { createPackage, writePackage } from './package';

// ── Compilar una app ────────────────────────────────────────────────────────
//
// Leer el proyecto, empaquetar el código del cliente y armar el manifiesto.
// `olibia build` además genera el `.olibia`; `olibia validate` y `olibia dev`
// se quedan en lo anterior.

export interface CompileOptions {
  mode?: BuildMode;
}

export interface Compilation {
  project: Project;
  /** `null` si falló o si la app no tiene interfaz (`manifest.bundle` es `null`). */
  client: ClientBundle | null;
  manifest: AppManifest | null;
  /** El texto de `manifest.json`. */
  manifestJson: string | null;
  issues: Issue[];
}

export interface BuildOptions extends CompileOptions {
  /** Escribir el paquete en `dist/`. Por defecto, sí. */
  write?: boolean;
}

export interface BuildResult extends Compilation {
  ok: boolean;
  /** Los bytes del `.olibia`. */
  packageBytes: Uint8Array | null;
  /** Dónde quedó el `.olibia`, si se escribió. */
  packagePath: string | null;
}

const writeIfChanged = (path: string, content: string): void => {
  if (existsSync(path) && readFileSync(path, 'utf8') === content) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};

/**
 * Escribe `.olibia/register.d.ts` con los slugs de las páginas y los ids de
 * las pestañas. La carpeta `.olibia` es del CLI y no va al repo.
 */
export const writeRegisterTypes = (project: Project): void => {
  try {
    writeIfChanged(join(project.root, WORK_DIR, '.gitignore'), '*\n');
    writeIfChanged(join(project.root, REGISTER_TYPES_FILE), generateRegisterTypes(project.discovery));
  } catch {
    // Sin permiso de escritura no hay tipos generados, pero se puede compilar igual.
  }
};

/** Si la app tiene algo que pintar: un lugar o su página de ajustes. */
export const hasClientCode = (project: Project): boolean =>
  project.discovery.extensions.length > 0 ||
  project.discovery.pages.length > 0 ||
  (project.discovery.settings?.pageFile ?? null) !== null;

export const compileProject = async (root: string, options: CompileOptions = {}): Promise<Compilation> => {
  const project = await loadProject(root);
  const issues = [...project.issues];
  if (!isReady(project)) return { project, client: null, manifest: null, manifestJson: null, issues };

  writeRegisterTypes(project);

  // Una app sin interfaz no tiene código del cliente: el paquete lleva solo el manifiesto.
  if (!hasClientCode(project)) {
    const { manifest, json, issues: manifestIssues } = createManifest(project, null);
    issues.push(...manifestIssues);
    return { project, client: null, manifest, manifestJson: manifest ? json : null, issues };
  }

  const { bundle, issues: bundleIssues } = await bundleClient({
    root: project.root,
    discovery: project.discovery,
    catalog: project.sdk.catalog,
    slug: project.slug,
    version: project.version,
    mode: options.mode ?? 'production'
  });
  issues.push(...bundleIssues);
  if (!bundle) return { project, client: null, manifest: null, manifestJson: null, issues };

  const { manifest, json, issues: manifestIssues } = createManifest(project, bundle);
  issues.push(...manifestIssues);
  return { project, client: bundle, manifest, manifestJson: manifest ? json : null, issues };
};

/** Arma el paquete de una compilación que salió bien y, si se pide, lo escribe en `dist/`. */
export const packageCompilation = (
  compilation: Compilation,
  options: { write?: boolean; issues?: readonly Issue[] } = {}
): BuildResult => {
  const { project, client, manifest, manifestJson } = compilation;
  const issues = [...(options.issues ?? compilation.issues)];
  if (hasErrors(issues) || !manifest || manifestJson === null || (manifest.bundle !== null && !client)) {
    return { ...compilation, issues, ok: false, packageBytes: null, packagePath: null };
  }
  const { bytes, issues: packageIssues } = createPackage(manifestJson, client?.code ?? null);
  issues.push(...packageIssues);
  if (!bytes) return { ...compilation, issues, ok: false, packageBytes: null, packagePath: null };
  const packagePath = options.write === false ? null : writePackage(project.root, manifest.slug, manifest.version, bytes);
  return { ...compilation, issues, ok: true, packageBytes: bytes, packagePath };
};

/**
 * Compila y genera el paquete `dist/<slug>-<versión>.olibia`. No revisa los
 * tipos: para eso está `buildApp`, que valida antes de empaquetar.
 */
export const buildProject = async (root: string, options: BuildOptions = {}): Promise<BuildResult> =>
  packageCompilation(await compileProject(root, options), options.write === undefined ? {} : { write: options.write });
