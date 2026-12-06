import { z } from 'zod';
import { LIMITS } from './limits';
import { MANIFEST_VERSION } from './version';

// ── El manifiesto de una app ────────────────────────────────────────────────
//
// Nadie lo escribe a mano: lo arma el CLI con lo que descubre en las carpetas
// del proyecto y con `olibia.config.ts`. Viaja dentro del paquete `.olibia` y
// le permite a Olibia listar la app (nombre, ícono, lugares, permisos) sin
// arrancar su código. Por eso todos sus valores son fijos.

export const EXTENSION_TYPES = [
  'record-action',
  'bulk-record-action',
  'record-widget',
  'record-tab',
  'object-action',
  'command'
] as const;

export type ExtensionType = (typeof EXTENSION_TYPES)[number];

/** Los tipos que pintan interfaz en un lugar fijo (los demás corren al hacer clic). */
export const RENDERED_EXTENSION_TYPES: readonly ExtensionType[] = ['record-widget', 'record-tab'];

/** Los tipos que viven sobre un registro o un objeto y pueden acotarse a algunos. */
export const OBJECT_SCOPED_EXTENSION_TYPES: readonly ExtensionType[] = [
  'record-action',
  'bulk-record-action',
  'record-widget',
  'record-tab',
  'object-action'
];

const SLUG = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const OBJECT_KEY = /^[a-z][a-z0-9_]*$/;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?$/;
const SCOPE = /^[a-z_]+:[a-z_]+$/;
const SHA256 = /^[a-f0-9]{64}$/;

const slugSchema = z.string().max(64).regex(SLUG);

/**
 * Un destino permitido: `https://host` o `https://host/prefijo`. Sin comodines,
 * sin credenciales y sin `localhost`: el anfitrión compara por prefijo.
 */
export const isPermittedHost = (value: string): boolean => {
  if (value.length > 200 || value.includes('*')) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') return false;
  if (url.search !== '' || url.hash !== '') return false;
  return url.hostname !== 'localhost' && url.hostname.includes('.');
};

const hostListSchema = z
  .array(z.string().refine(isPermittedHost, { message: 'invalid_host' }))
  .max(20);

const iconSchema = z.strictObject({
  /** Clave del catálogo de íconos de Olibia. */
  name: z.string().min(1).max(40),
  color: z.string().min(1).max(20).optional()
});

const extensionSchema = z.strictObject({
  type: z.enum(EXTENSION_TYPES),
  id: slugSchema,
  label: z.string().trim().min(1).max(60),
  icon: z.string().min(1).max(40).optional(),
  /** Los objetos donde aparece. Sin esto, en todos. No aplica a `command`. */
  objects: z.array(z.string().max(64).regex(OBJECT_KEY)).min(1).max(30).optional(),
  /**
   * El grupo bajo el que sale la acción en las acciones de la ficha. Las que
   * comparten grupo salen juntas. Sin esto, va sin grupo. Solo en `record-action`.
   */
  group: z.string().trim().min(1).max(40).optional()
});

const pageSchema = z.strictObject({
  /** El nombre de la carpeta: es la última parte de la URL. */
  slug: slugSchema,
  name: z.string().trim().min(1).max(60),
  icon: z.string().min(1).max(40).optional(),
  variant: z.enum(['full', 'centered']).optional()
});

const connectionSchema = z.strictObject({
  key: slugSchema,
  label: z.string().trim().min(1).max(60),
  kind: z.enum(['secret', 'oauth2']),
  /** Una sola para el espacio, o una por persona. */
  scope: z.enum(['workspace', 'user'])
});

const settingsSchema = z.strictObject({
  fields: z.record(z.string().max(64).regex(OBJECT_KEY), z.enum(['string', 'number', 'boolean'])),
  hasPage: z.boolean()
});

interface SurfaceCounts {
  extensions: readonly unknown[];
  pages: readonly unknown[];
  settings: { hasPage: boolean } | null;
}

/** Si la app aparece en algún lugar de Olibia: una página o una extensión. */
const hasSurfaces = (manifest: SurfaceCounts): boolean =>
  manifest.extensions.length > 0 || manifest.pages.length > 0;

/** Si la app tiene algo que pintar: un lugar o su página de ajustes. */
const hasClientCode = (manifest: SurfaceCounts): boolean =>
  hasSurfaces(manifest) || manifest.settings?.hasPage === true;

export const manifestSchema = z
  .strictObject({
    manifestVersion: z.literal(MANIFEST_VERSION),
    slug: slugSchema,
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(140).optional(),
    icon: iconSchema.optional(),
    version: z.string().max(40).regex(SEMVER),
    sdk: z.strictObject({
      /** La versión del paquete `olibia` con la que se compiló. */
      version: z.string().max(40),
      /** El mayor del runtime que necesita. */
      runtime: z.number().int().min(1),
      protocol: z.number().int().min(1),
      /** La huella del catálogo de componentes contra el que se validó. */
      catalog: z.string().max(80)
    }),
    /** Los permisos que pide. Recortan lo que la persona puede; nunca lo amplían. */
    scopes: z.array(z.string().max(60).regex(SCOPE)).max(40),
    /**
     * La app usa la API sin que una persona la esté usando: desde su propio
     * servidor, con sus credenciales y los alcances de `scopes`. Quien
     * administra lo acepta al instalar. Con esto una app puede no tener
     * ningún lugar dentro de Olibia.
     */
    appToken: z.boolean().optional(),
    /** A dónde puede salir la app. Olibia lo hace cumplir. */
    permittedHosts: z.strictObject({
      fetch: hostListSchema,
      images: hostListSchema,
      links: hostListSchema
    }),
    connections: z.array(connectionSchema).max(10),
    extensions: z.array(extensionSchema).max(50),
    pages: z.array(pageSchema).max(20),
    settings: settingsSchema.nullable(),
    server: z.strictObject({ functions: z.array(z.string().max(200)).max(100) }).nullable(),
    /** El código del cliente. `null` en una app sin interfaz: no tiene qué pintar. */
    bundle: z
      .strictObject({
        file: z.literal('client.js'),
        sha256: z.string().regex(SHA256),
        bytes: z.number().int().positive().max(LIMITS.clientBundleBytes)
      })
      .nullable()
  })
  .superRefine((manifest, context) => {
    const seen = new Set<string>();
    manifest.extensions.forEach((extension, index) => {
      if (seen.has(extension.id)) {
        context.addIssue({
          code: 'custom',
          message: 'duplicate_extension_id',
          path: ['extensions', index, 'id']
        });
      }
      seen.add(extension.id);
      if (extension.type === 'command' && extension.objects) {
        context.addIssue({
          code: 'custom',
          message: 'command_has_no_objects',
          path: ['extensions', index, 'objects']
        });
      }
      if (extension.type !== 'record-action' && extension.group !== undefined) {
        context.addIssue({
          code: 'custom',
          message: 'invalid_group',
          path: ['extensions', index, 'group']
        });
      }
    });
    const pages = new Set<string>();
    manifest.pages.forEach((page, index) => {
      if (pages.has(page.slug)) {
        context.addIssue({
          code: 'custom',
          message: 'duplicate_page_slug',
          path: ['pages', index, 'slug']
        });
      }
      pages.add(page.slug);
    });
    // Una app sin lugares solo vale si usa la API por su cuenta (`appToken`).
    if (!hasSurfaces(manifest) && manifest.appToken !== true) {
      context.addIssue({ code: 'custom', message: 'app_has_no_surfaces', path: ['extensions'] });
    }
    if (manifest.appToken === true && manifest.scopes.length === 0) {
      context.addIssue({ code: 'custom', message: 'app_token_without_scopes', path: ['scopes'] });
    }
    if (hasClientCode(manifest) && manifest.bundle === null) {
      context.addIssue({ code: 'custom', message: 'bundle_missing', path: ['bundle'] });
    }
  });

export type AppManifest = z.infer<typeof manifestSchema>;
export type ManifestExtension = AppManifest['extensions'][number];
export type ManifestPage = AppManifest['pages'][number];
export type ManifestConnection = AppManifest['connections'][number];

export interface ManifestIssue {
  path: string;
  code: string;
}

export type ManifestResult =
  | { ok: true; manifest: AppManifest }
  | { ok: false; issues: ManifestIssue[] };

/** El manifiesto validado, o la lista de lo que está mal (con su ruta). */
export const parseManifest = (value: unknown): ManifestResult => {
  const result = manifestSchema.safeParse(value);
  if (result.success) return { ok: true, manifest: result.data };
  return {
    ok: false,
    issues: result.error.issues.map(issue => ({
      path: issue.path.join('.'),
      code: issue.code === 'custom' ? issue.message : issue.code
    }))
  };
};

/** Los nombres de los archivos dentro de un paquete `.olibia`. */
export const PACKAGE_FILES = {
  manifest: 'manifest.json',
  client: 'client.js',
  server: 'server.js'
} as const;

/** Si la app aparece en la ficha o en las acciones de ese objeto. */
export const extensionAppliesTo = (extension: ManifestExtension, objectKey: string): boolean =>
  extension.type !== 'command' && (!extension.objects || extension.objects.includes(objectKey));

/**
 * Lo que cambia entre dos versiones y pide una mirada de quien administra:
 * permisos, destinos y objetos nuevos. Quitar no pide aprobación.
 */
export interface ManifestDiff {
  addedScopes: string[];
  addedHosts: string[];
  addedObjects: string[];
  addedSurfaces: string[];
  removedSurfaces: string[];
  /** La versión empieza a usar la API sin una persona. */
  addedAppToken: boolean;
}

const added = (before: readonly string[], after: readonly string[]): string[] =>
  after.filter(item => !before.includes(item));

const hostsOf = (manifest: AppManifest): string[] => [
  ...manifest.permittedHosts.fetch,
  ...manifest.permittedHosts.images,
  ...manifest.permittedHosts.links
];

const objectsOf = (manifest: AppManifest): string[] => [
  ...new Set(manifest.extensions.flatMap(extension => extension.objects ?? []))
];

const surfacesOf = (manifest: AppManifest): string[] => [
  ...manifest.pages.map(page => `page:${page.slug}`),
  ...manifest.extensions.map(extension => `${extension.type}:${extension.id}`)
];

export const diffManifests = (before: AppManifest | null, after: AppManifest): ManifestDiff => ({
  addedScopes: added(before?.scopes ?? [], after.scopes),
  addedHosts: added(before ? hostsOf(before) : [], hostsOf(after)),
  addedObjects: added(before ? objectsOf(before) : [], objectsOf(after)),
  addedSurfaces: added(before ? surfacesOf(before) : [], surfacesOf(after)),
  removedSurfaces: before ? added(surfacesOf(after), surfacesOf(before)) : [],
  addedAppToken: after.appToken === true && before?.appToken !== true
});

/** Si una versión nueva necesita que quien administra la apruebe de nuevo. */
export const needsApproval = (diff: ManifestDiff): boolean =>
  diff.addedScopes.length > 0 ||
  diff.addedHosts.length > 0 ||
  diff.addedObjects.length > 0 ||
  diff.addedAppToken;

/** Una app sin interfaz: no aparece en Olibia y solo usa la API. */
export const isHeadlessApp = (manifest: AppManifest): boolean =>
  manifest.extensions.length === 0 && manifest.pages.length === 0;
