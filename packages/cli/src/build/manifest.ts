import {
  LIMITS,
  MANIFEST_VERSION,
  PACKAGE_FILES,
  PROTOCOL_VERSION,
  RUNTIME_MAJOR,
  manifestIssueCodeOf,
  parseManifest,
  type AppManifest
} from '@olibia-internal/protocol';
import { issueOf, type Issue } from '../issues';
import type { ReadyProject } from '../project/load';
import { CONFIG_FILE } from '../project/paths';
import { formatBytes } from './bundle';

// ── El manifiesto ───────────────────────────────────────────────────────────
//
// Nadie lo escribe a mano. Sale de `olibia.config.ts`, de `package.json` y de
// lo descubierto en las carpetas, y viaja dentro del `.olibia`. Con él, Olibia
// lista la app (nombre, ícono, lugares, permisos) sin arrancar su código.

export interface BundleFingerprint {
  sha256: string;
  bytes: number;
}

/** El manifiesto como objeto, en el orden de su esquema. Todavía sin validar. */
/** `bundle` es `null` en una app sin interfaz: no tiene código del cliente. */
export const assembleManifest = (project: ReadyProject, bundle: BundleFingerprint | null): AppManifest => {
  const { config, discovery, sdk } = project;
  return {
    manifestVersion: MANIFEST_VERSION,
    slug: project.slug,
    name: config.name,
    ...(config.description ? { description: config.description } : {}),
    ...(config.icon ? { icon: config.icon } : {}),
    version: project.version,
    sdk: {
      version: sdk.version,
      runtime: RUNTIME_MAJOR,
      protocol: PROTOCOL_VERSION,
      catalog: sdk.catalog
    },
    scopes: [...config.scopes],
    ...(config.appToken ? { appToken: true } : {}),
    permittedHosts: {
      fetch: [...config.permittedHosts.fetch],
      images: [...config.permittedHosts.images],
      links: [...config.permittedHosts.links]
    },
    connections: config.connections.map(connection => ({ ...connection })),
    extensions: discovery.extensions.map(extension => ({
      type: extension.type,
      id: extension.id,
      label: extension.label,
      ...(extension.icon ? { icon: extension.icon } : {}),
      ...(extension.objects ? { objects: [...extension.objects] } : {}),
      ...(extension.group ? { group: extension.group } : {})
    })),
    pages: discovery.pages.map(page => ({
      slug: page.slug,
      name: page.name,
      ...(page.icon ? { icon: page.icon } : {}),
      ...(page.variant ? { variant: page.variant } : {})
    })),
    settings: discovery.settings
      ? { fields: { ...discovery.settings.fields }, hasPage: discovery.settings.pageFile !== null }
      : null,
    server:
      discovery.serverFunctions.length > 0 ? { functions: discovery.serverFunctions.map(fn => fn.name) } : null,
    bundle: bundle ? { file: PACKAGE_FILES.client, sha256: bundle.sha256, bytes: bundle.bytes } : null
  };
};

/** El texto de `manifest.json`, tal como va dentro del paquete. */
export const serializeManifest = (manifest: AppManifest): string => `${JSON.stringify(manifest, null, 2)}\n`;

/** De qué archivo sale cada parte del manifiesto, para señalar dónde arreglar. */
const sourceOf = (project: ReadyProject, path: string): { file: string | null; line: number | null } => {
  const [head, index] = path.split('.');
  const at = Number(index);
  if (head === 'extensions' && Number.isInteger(at)) {
    const extension = project.discovery.extensions[at];
    if (extension) return { file: extension.file, line: extension.line };
  }
  if (head === 'pages' && Number.isInteger(at)) {
    const page = project.discovery.pages[at];
    if (page) return { file: page.file, line: page.line };
  }
  if (head === 'version') return { file: 'package.json', line: null };
  if (head === 'settings') return { file: project.discovery.settings?.schemaFile ?? null, line: null };
  if (head === 'bundle' || head === 'sdk' || head === 'server' || head === 'manifestVersion') return { file: null, line: null };
  return { file: CONFIG_FILE, line: null };
};

/**
 * El manifiesto validado con el esquema del protocolo: el mismo con el que
 * Olibia lo revisa al subir.
 */
export const createManifest = (
  project: ReadyProject,
  bundle: BundleFingerprint | null
): { manifest: AppManifest | null; json: string; issues: Issue[] } => {
  const assembled = assembleManifest(project, bundle);
  const result = parseManifest(assembled);
  if (!result.ok) {
    return {
      manifest: null,
      json: serializeManifest(assembled),
      issues: result.issues.map(issue => {
        const source = sourceOf(project, issue.path);
        // Lo propio del manifiesto conserva su código; lo demás es «no pasa su esquema».
        return issueOf(
          manifestIssueCodeOf(issue.code),
          `El manifiesto no pasa su esquema en \`${issue.path === '' ? 'raíz' : issue.path}\` (${issue.code}).`,
          source.file,
          source.line
        );
      })
    };
  }
  // Se escribe lo que devolvió el esquema: es exactamente lo que Olibia va a leer.
  const json = serializeManifest(result.manifest);
  const bytes = Buffer.byteLength(json);
  if (bytes > LIMITS.manifestBytes) {
    return {
      manifest: null,
      json,
      issues: [
        issueOf(
          'manifest_too_large',
          `El manifiesto pesa ${formatBytes(bytes)} y el tope es ${formatBytes(LIMITS.manifestBytes)}.`
        )
      ]
    };
  }
  return { manifest: result.manifest, json, issues: [] };
};
