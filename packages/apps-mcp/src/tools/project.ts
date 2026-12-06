import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CliError, addToProject, buildApp, initProject, validateProject, type Issue } from '@olibia-internal/cli';
import { z } from 'zod';
import { suggestFix } from '../content/fixes';
import { PLACE_KINDS } from '../content/places';
import { MAX_VALIDATION_ATTEMPTS, UPLOAD_PLACE } from '../content/tool-guide';
import { requireProjectRoot, resolveInside, resolveProjectRoot } from '../lib/paths';
import { defineTool, ToolError, type ToolContext } from './types';

// ── Crear, validar y empaquetar ─────────────────────────────────────────────
//
// Estas herramientas corren el mismo código que el comando `olibia`: lo que
// valida `validate_app` es lo que valida `olibia validate`. Tocan el disco, así
// que solo existen en el servidor local.

const CONFIG_FILE = 'olibia.config.ts';

const PATH_INPUT = z
  .string()
  .max(1000)
  .optional()
  .describe('La raíz de la app. Sin esto, la carpeta donde arrancó el servidor. Una ruta relativa no puede salir de esa carpeta; para otra, pasa su ruta absoluta.');

const cwdOf = (context: ToolContext): string => {
  if (context.cwd === null) {
    throw new ToolError('unavailable', 'Este servidor no tiene acceso al disco.', 'Usa el MCP Olibia: Creador de Apps local del proyecto, con `npx olibia mcp`.');
  }
  return context.cwd;
};

const EMPTY_FOLDER_NEXT = 'Elige otra carpeta con `directory`, o un slug distinto. La carpeta tiene que estar vacía o no existir.';

/** Qué hacer después de un error del comando, cuando se sabe. */
const CLI_NEXT: Readonly<Record<string, string>> = {
  invalid_slug: 'Elige un slug en kebab-case (minúsculas, números y guiones), de 3 a 40 caracteres, y vuelve a llamar.',
  invalid_name: 'Pasa un `name` de 1 a 60 caracteres, o no lo pases: sale del slug.',
  directory_not_empty: EMPTY_FOLDER_NEXT,
  template_missing: 'Vuelve a instalar el paquete `olibia`.',
  already_exists: 'Elige otro `id`, o edita el archivo que ya existe.',
  duplicate_extension_id: 'Elige otro `id`: cada extensión tiene el suyo.',
  invalid_arguments: 'Corrige el argumento que dice el mensaje y vuelve a llamar. Los campos de cada lugar salen con `get_extension_schema`.',
  typescript_missing: 'Instala las dependencias de la app (`npm install` en su carpeta) y vuelve a llamar.'
};

const fromCli = (error: unknown): never => {
  if (error instanceof CliError) {
    throw new ToolError(error.code, error.message, CLI_NEXT[error.code] ?? 'Corrige lo que dice el mensaje y vuelve a llamar.');
  }
  throw error;
};

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

// ── create_app ──────────────────────────────────────────────────────────────

export const createApp = defineTool({
  name: 'create_app',
  title: 'Crear una app',
  description:
    'Crea una app de Olibia nueva a partir de la plantilla: es lo mismo que `npm create olibia@latest <slug>`. Deja la configuración, una página, una acción de muestra y los archivos para agentes (`AGENTS.md`, `.mcp.json`). La carpeta de destino no tiene que existir, o tiene que estar vacía. No instala dependencias ni sube nada. Úsala solo para empezar una app; para sumar un lugar a una que ya existe, `add_extension`.',
  group: 'scaffold',
  fileSystem: true,
  readOnly: false,
  input: {
    slug: z.string().min(1).max(64).describe('Identifica la app y no cambia nunca. En kebab-case, de 3 a 40 caracteres, como `cobranza`.'),
    name: z.string().min(1).max(60).optional().describe('El nombre que ve la persona. Por defecto sale del slug.'),
    directory: z
      .string()
      .max(1000)
      .optional()
      .describe('Dónde crearla. Por defecto, una carpeta con el slug dentro de donde arrancó el servidor. Una ruta relativa no puede salir de ahí; para otra, pasa su ruta absoluta.')
  },
  output: {
    root: z.string().describe('La carpeta de la app, como ruta absoluta.'),
    slug: z.string(),
    name: z.string(),
    files: z.array(z.string()).describe('Los archivos creados, relativos a la raíz de la app.'),
    next: z.string()
  },
  run: ({ slug, name, directory }, context) => {
    const cwd = cwdOf(context);
    if (directory === undefined && existsSync(join(cwd, CONFIG_FILE))) {
      throw new ToolError(
        'already_an_app',
        `La carpeta donde arrancó el servidor (\`${cwd}\`) ya es una app de Olibia.`,
        'Para sumarle un lugar usa `add_extension`. Para crear otra app, pasa en `directory` una ruta absoluta fuera de esta.'
      );
    }
    const target = directory === undefined ? resolve(cwd, slug) : resolveInside(cwd, directory, '`directory`').path;
    if (existsSync(target)) {
      if (!statSync(target).isDirectory()) {
        throw new ToolError('not_a_directory', `\`${target}\` existe y no es una carpeta.`, EMPTY_FOLDER_NEXT);
      }
      if (readdirSync(target).length > 0) {
        throw new ToolError('directory_not_empty', `La carpeta \`${target}\` ya existe y no está vacía.`, EMPTY_FOLDER_NEXT);
      }
    }
    try {
      const result = initProject(cwd, { slug, name, dir: target });
      const next = `Instala las dependencias: \`npm install\` en \`${result.root}\`. Después suma los lugares que hagan falta con \`add_extension\` (con \`path: "${result.root}"\`) y valida con \`validate_app\`.`;
      return {
        data: { root: result.root, slug: result.slug, name: result.name, files: result.files, next },
        text: [`La app «${result.name}» quedó en \`${result.root}\`.`, `Archivos:\n${result.files.map(file => `- ${file}`).join('\n')}`].join('\n\n')
      };
    } catch (error) {
      return fromCli(error);
    }
  }
});

// ── add_extension ───────────────────────────────────────────────────────────

export const addExtension = defineTool({
  name: 'add_extension',
  title: 'Agregar un lugar a la app',
  description:
    'Agrega un lugar a una app que ya existe: una extensión (`record-action`, `bulk-record-action`, `record-widget`, `record-tab`, `object-action`, `command`), una página (`page`) o los ajustes (`settings`). Crea la carpeta y el archivo con la forma que el comando descubre: es lo mismo que `olibia add`. No pisa nada: si el archivo o el id ya existen, falla. Después hay que editar el archivo creado.',
  group: 'scaffold',
  fileSystem: true,
  readOnly: false,
  input: {
    kind: z.enum(PLACE_KINDS).describe('Qué agregar.'),
    id: z.string().max(64).optional().describe('El id de la extensión o el slug de la página, en kebab-case, como `iniciar-cobranza`. Los ajustes no llevan.'),
    label: z.string().max(60).optional().describe('El nombre que ve la persona. Por defecto sale del id.'),
    objects: z.array(z.string().max(64)).max(30).optional().describe('Los objetos donde aparece una extensión, por su slug (`company`, `deal`). Sin esto, en todos. No aplica a `command`, `page` ni `settings`.'),
    path: PATH_INPUT
  },
  output: {
    kind: z.string(),
    id: z.string().nullable(),
    root: z.string().describe('La raíz de la app.'),
    files: z.array(z.string()).describe('Los archivos creados, relativos a la raíz de la app.'),
    next: z.string()
  },
  run: ({ kind, id, label, objects, path }, context) => {
    const root = requireProjectRoot(cwdOf(context), path);
    try {
      const result = addToProject(root, { kind, id, label, objects });
      const next = `Edita ${result.files.map(file => `\`${file}\``).join(' y ')} con lo que la app tiene que hacer. La forma completa de un \`${kind}\` sale con \`get_extension_schema\`, y las propiedades de cada componente, con \`get_component\`. Cuando termines, corre \`validate_app\`.`;
      return {
        data: { kind: result.kind, id: result.id, root, files: result.files, next },
        text: `Creado en \`${root}\`:\n${result.files.map(file => `- ${file}`).join('\n')}`
      };
    } catch (error) {
      return fromCli(error);
    }
  }
});

// ── validate_app ────────────────────────────────────────────────────────────

const issueShape = z.object({
  code: z.string().describe('Identifica la clase de problema. Estable entre versiones.'),
  severity: z.enum(['error', 'warning']),
  file: z.string().nullable().describe('Relativo a la raíz de la app.'),
  line: z.number().int().nullable(),
  message: z.string().describe('Qué pasa.'),
  fix: z.string().nullable().describe('Qué hacer, cuando se sabe.')
});

/** Más problemas que esto no ayudan: se corrigen los primeros y se vuelve a validar. */
const MAX_ISSUES = 60;

const describeIssues = (issues: readonly Issue[]): z.output<typeof issueShape>[] =>
  issues.slice(0, MAX_ISSUES).map(issue => ({
    code: issue.code,
    severity: issue.severity,
    file: issue.file,
    line: issue.line,
    message: issue.message,
    fix: suggestFix(issue) ?? null
  }));

const renderIssues = (issues: readonly z.output<typeof issueShape>[]): string =>
  issues
    .map(issue => {
      const where = issue.file ? `${issue.file}${issue.line ? `:${issue.line}` : ''}` : 'proyecto';
      return [`- ${issue.severity === 'error' ? 'Error' : 'Aviso'} \`${issue.code}\` en ${where}: ${issue.message}`, ...(issue.fix ? [`  Arreglo: ${issue.fix}`] : [])].join('\n');
    })
    .join('\n');

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export const validateApp = defineTool({
  name: 'validate_app',
  title: 'Validar la app',
  description:
    `Revisa una app de Olibia con los mismos chequeos de \`olibia validate\`: carpetas, configuración, manifiesto, tipos de TypeScript (una propiedad que no existe en un componente es un error), lo que el código del cliente no puede usar (HTML, DOM, red, almacenamiento) y las reglas de diseño de los textos. Devuelve cada problema con su código, su archivo, su línea, qué pasa y un arreglo sugerido. Córrela después de cada tanda de cambios y repite hasta que \`ok\` sea \`true\`: como mucho ${MAX_VALIDATION_ATTEMPTS} intentos seguidos; si sigue con errores, detente y cuéntale a la persona. No cambia el código: solo refresca los tipos que el comando genera en \`.olibia/\`.`,
  group: 'validate',
  fileSystem: true,
  readOnly: true,
  input: {
    path: PATH_INPUT,
    typecheck: z.boolean().default(true).describe('Revisar los tipos con TypeScript. Por defecto, sí. Sin esto se pierden los errores de propiedades.')
  },
  output: {
    ok: z.boolean().describe('`true` si no hay errores. Los avisos no hacen fallar.'),
    root: z.string().describe('La raíz de la app que se revisó.'),
    app: z.object({ slug: z.string().nullable(), name: z.string().nullable(), version: z.string().nullable() }),
    counts: z.object({
      errors: z.number().int(),
      warnings: z.number().int(),
      extensions: z.number().int(),
      pages: z.number().int(),
      server_functions: z.number().int()
    }),
    issues: z.array(issueShape),
    issues_omitted: z.number().int().describe('Problemas que no se listan porque son demasiados.'),
    failed_attempts: z.number().int().describe('Validaciones seguidas con errores de esta app en la sesión, contando esta.'),
    max_attempts: z.number().int(),
    stop: z.boolean().describe('`true`: ya van demasiados intentos. No sigas corrigiendo: cuéntale a la persona qué queda.'),
    next: z.string()
  },
  run: async ({ path, typecheck }, context) => {
    const root = resolveProjectRoot(cwdOf(context), path);
    const result = await validateProject(root, { typecheck }).catch(fromCli);
    const { project } = result.compilation;
    const errors = result.issues.filter(issue => issue.severity === 'error').length;
    const warnings = result.issues.length - errors;

    const attempts = context.session.failedValidations;
    if (result.ok) attempts.delete(root);
    else attempts.set(root, (attempts.get(root) ?? 0) + 1);
    const failedAttempts = attempts.get(root) ?? 0;
    const stop = failedAttempts >= MAX_VALIDATION_ATTEMPTS;

    const issues = describeIssues(result.issues);
    const omitted = result.issues.length - issues.length;
    const next = result.ok
      ? warnings > 0
        ? `La app pasa la validación, con ${plural(warnings, 'aviso', 'avisos')}. Corrígelos también: son las reglas de diseño que Olibia revisa al subir. Después genera el paquete con \`build_app\`.`
        : 'La app pasa la validación. Cuando termines los cambios, genera el paquete con `build_app`.'
      : stop
        ? `Van ${failedAttempts} validaciones seguidas con errores. Detente: cuéntale a la persona qué problemas quedan y qué probaste, y espera su indicación antes de seguir.`
        : `Corrige ${errors === 1 ? 'el error' : `los ${errors} errores`} (cada uno trae su archivo, su línea y un arreglo sugerido) y vuelve a llamar a \`validate_app\`. Intento ${failedAttempts} de ${MAX_VALIDATION_ATTEMPTS}.`;

    const text = [
      result.ok
        ? `La app pasa la validación: ${plural(project.discovery.extensions.length, 'extensión', 'extensiones')} y ${plural(project.discovery.pages.length, 'página', 'páginas')}${warnings > 0 ? `, con ${plural(warnings, 'aviso', 'avisos')}` : ''}.`
        : `La app no pasa la validación: ${plural(errors, 'error', 'errores')}${warnings > 0 ? ` y ${plural(warnings, 'aviso', 'avisos')}` : ''}.`,
      ...(issues.length > 0 ? [renderIssues(issues)] : []),
      ...(omitted > 0 ? [`Hay ${omitted} más que no se listan: corrige estos y vuelve a validar.`] : [])
    ].join('\n\n');

    return {
      data: {
        ok: result.ok,
        root,
        app: { slug: project.slug, name: project.config?.name ?? null, version: project.version },
        counts: {
          errors,
          warnings,
          extensions: project.discovery.extensions.length,
          pages: project.discovery.pages.length,
          server_functions: project.discovery.serverFunctions.length
        },
        issues,
        issues_omitted: omitted,
        failed_attempts: failedAttempts,
        max_attempts: MAX_VALIDATION_ATTEMPTS,
        stop,
        next
      },
      text
    };
  }
});

// ── build_app ───────────────────────────────────────────────────────────────

const UPLOAD_NOTE = `Este servidor no sube nada. El archivo lo sube la persona en Olibia, en ${UPLOAD_PLACE}, o su CI con \`olibia version create\`. No lo subas tú, salvo que la persona lo pida de forma explícita.`;

export const buildAppTool = defineTool({
  name: 'build_app',
  title: 'Empaquetar la app',
  description:
    `Valida la app y, si no hay errores, genera su paquete: el archivo \`dist/<slug>-<versión>.olibia\` (un zip con el manifiesto y el código). Es lo mismo que \`olibia build\`. Devuelve la ruta y el tamaño del archivo y el resumen del manifiesto: los lugares donde aparece la app, los permisos que pide y los hosts a los que puede salir, que es lo que ve quien la instala. Nunca sube el paquete: eso lo hace la persona en Olibia (${UPLOAD_PLACE}) o su CI. Córrela cuando \`validate_app\` ya dé \`ok\`.`,
  group: 'package',
  fileSystem: true,
  readOnly: false,
  idempotent: true,
  input: {
    path: PATH_INPUT,
    typecheck: z.boolean().default(true).describe('Revisar los tipos antes de empaquetar. Por defecto, sí.')
  },
  output: {
    ok: z.boolean().describe('`true` si se generó el paquete.'),
    root: z.string(),
    package: z
      .object({
        path: z.string().describe('La ruta absoluta del archivo `.olibia`.'),
        bytes: z.number().int(),
        size: z.string()
      })
      .nullable(),
    manifest: z
      .object({
        slug: z.string(),
        name: z.string(),
        version: z.string(),
        description: z.string().nullable(),
        sdk_version: z.string(),
        places: z.array(
          z.object({
            kind: z.string().describe('El tipo de extensión, `page` o `settings`.'),
            id: z.string(),
            label: z.string(),
            objects: z.array(z.string()).nullable().describe('Los objetos donde aparece. `null`: en todos, o no aplica.')
          })
        ),
        permissions: z.array(z.string()).describe('Los alcances que pide la app.'),
        hosts: z.object({ fetch: z.array(z.string()), images: z.array(z.string()), links: z.array(z.string()) }),
        connections: z.array(z.object({ key: z.string(), label: z.string(), kind: z.string(), scope: z.string() })),
        server_functions: z.array(z.string()),
        app_token: z.boolean(),
        code_bytes: z.number().int(),
        code_sha256: z.string().nullable()
      })
      .nullable(),
    issues: z.array(issueShape),
    issues_omitted: z.number().int(),
    upload: z.string().describe('Cómo se sube el paquete, y quién lo hace.'),
    next: z.string()
  },
  run: async ({ path, typecheck }, context) => {
    const root = requireProjectRoot(cwdOf(context), path);
    const result = await buildApp(root, { typecheck }).catch(fromCli);
    const issues = describeIssues(result.issues);
    const omitted = result.issues.length - issues.length;

    if (!result.ok || !result.manifest || !result.packagePath || !result.packageBytes) {
      const errors = result.issues.filter(issue => issue.severity === 'error').length;
      return {
        data: {
          ok: false,
          root,
          package: null,
          manifest: null,
          issues,
          issues_omitted: omitted,
          upload: UPLOAD_NOTE,
          next: 'No se generó el paquete. Corrige los errores con `validate_app` hasta que quede limpia y vuelve a llamar a `build_app`.'
        },
        text: [`No se generó el paquete: ${plural(errors, 'error', 'errores')}.`, renderIssues(issues)].join('\n\n')
      };
    }

    const { manifest } = result;
    const places = [
      ...manifest.pages.map(page => ({ kind: 'page', id: page.slug, label: page.name, objects: null })),
      ...manifest.extensions.map(extension => ({ kind: extension.type, id: extension.id, label: extension.label, objects: extension.objects ?? null })),
      ...(manifest.settings ? [{ kind: 'settings', id: 'settings', label: 'Ajustes', objects: null }] : [])
    ];
    const bytes = result.packageBytes.byteLength;
    const summary = {
      slug: manifest.slug,
      name: manifest.name,
      version: manifest.version,
      description: manifest.description ?? null,
      sdk_version: manifest.sdk.version,
      places,
      permissions: manifest.scopes,
      hosts: manifest.permittedHosts,
      connections: manifest.connections,
      server_functions: manifest.server?.functions ?? [],
      // Una app sin interfaz usa la API por su cuenta y no trae código del cliente.
      app_token: manifest.appToken === true,
      code_bytes: manifest.bundle?.bytes ?? 0,
      code_sha256: manifest.bundle?.sha256 ?? null
    };
    const allHosts = [...manifest.permittedHosts.fetch, ...manifest.permittedHosts.images, ...manifest.permittedHosts.links];
    const next = `Cuéntale a la persona que el paquete está en \`${result.packagePath}\` y qué pide la app (lugares, permisos y hosts). ${UPLOAD_NOTE}`;

    const text = [
      `Paquete listo: \`${result.packagePath}\` (${formatBytes(bytes)}).`,
      `${manifest.name} ${manifest.version}, con olibia ${manifest.sdk.version}.`,
      places.length > 0
        ? `**Lugares**\n${places.map(place => `- ${place.kind} \`${place.id}\`: ${place.label}${place.objects ? ` (en ${place.objects.join(', ')})` : ''}`).join('\n')}`
        : '**Lugares:** ninguno. La app no aparece dentro de Olibia.',
      ...(manifest.appToken === true ? ['**Sin una persona:** la app usa la API desde su propio servidor, con sus credenciales.'] : []),
      `**Permisos:** ${manifest.scopes.length > 0 ? manifest.scopes.map(scope => `\`${scope}\``).join(', ') : 'ninguno'}.`,
      `**Hosts:** ${allHosts.length > 0 ? allHosts.map(host => `\`${host}\``).join(', ') : 'ninguno'}.`,
      ...(manifest.connections.length > 0 ? [`**Conexiones:** ${manifest.connections.map(connection => `${connection.label} (\`${connection.key}\`)`).join(', ')}.`] : []),
      ...(issues.length > 0 ? [`**Avisos**\n${renderIssues(issues)}`] : []),
      UPLOAD_NOTE
    ].join('\n\n');

    return {
      data: {
        ok: true,
        root,
        package: { path: result.packagePath, bytes, size: formatBytes(bytes) },
        manifest: summary,
        issues,
        issues_omitted: omitted,
        upload: UPLOAD_NOTE,
        next
      },
      text
    };
  }
});
