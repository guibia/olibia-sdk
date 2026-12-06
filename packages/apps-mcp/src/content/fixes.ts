// ── El arreglo sugerido de cada problema ────────────────────────────────────
//
// `validate_app` devuelve los problemas que encuentra `olibia validate`, con
// el mismo código, y a cada uno le suma, cuando se sabe, qué hacer: qué
// cambiar y con qué herramienta confirmar el dato. El mensaje del problema ya
// dice qué pasa; acá va el paso siguiente.

export interface IssueLike {
  code: string;
  file: string | null;
  message: string;
}

const FIXES: Readonly<Record<string, string>> = {
  // El proyecto
  package_json_missing: 'Pasa en `path` la raíz de la app: la carpeta que tiene `package.json` y `olibia.config.ts`. Si la app todavía no existe, créala con `create_app`.',
  package_json_invalid: 'Corrige `package.json` para que sea un objeto JSON válido.',
  invalid_version: 'Pon en `package.json` un `version` con la forma `1.0.0`: es la versión de la app.',
  tsconfig_missing: 'Agrega el `tsconfig.json` de la plantilla (`jsx: "react-jsx"`, `moduleResolution: "bundler"`, `types: ["olibia/globals"]`, `include: ["src", "olibia.config.ts", ".olibia/*.d.ts"]`).',
  typescript_missing: 'Instala las dependencias de la app (`npm install`): TypeScript viene en sus `devDependencies`.',

  // olibia.config.ts
  config_missing: 'Falta `olibia.config.ts` en la raíz. Tiene que exportar por defecto `defineConfig({ slug, name })`. Si `path` no es la raíz de la app, corrígelo.',
  config_load_failed: 'Deja en `olibia.config.ts` solo valores fijos: sin importar código de la app, sin leer variables de entorno y sin llamadas a funciones.',
  config_invalid_export: 'Exporta por defecto `defineConfig({ ... })` desde `olibia.config.ts`.',
  config_unknown_key: 'Quita esa clave. Las de la configuración son `slug`, `name`, `description`, `icon`, `scopes`, `permittedHosts` y `connections`.',
  invalid_slug: 'Usa un slug en kebab-case (minúsculas, números y guiones), de 3 a 40 caracteres. Si la app ya está subida, no lo cambies: pregúntale a la persona.',
  invalid_name: 'Pon un `name` de 1 a 60 caracteres: es el nombre que ve la persona.',
  invalid_description: 'Acorta `description` a 140 caracteres o menos.',
  invalid_icon: 'Escribe el ícono como un nombre del catálogo. La lista sale con `list_components` e `include_icons: true`.',
  unknown_icon: 'Elige un ícono que exista: la lista sale con `list_components` e `include_icons: true`.',
  unknown_icon_color: 'Elige un color del catálogo: salen con `list_components` e `include_icons: true`.',
  invalid_scopes: 'Deja `scopes` como una lista de textos `recurso:permiso`, solo con los que la app usa.',
  invalid_scope: 'Escribe el alcance como `recurso:permiso`, por ejemplo `records:read`. El catálogo está en la página `api/authentication` (`fetch_doc`).',
  invalid_permitted_hosts: 'Deja `permittedHosts` como `{ fetch: [], images: [], links: [] }`, cada lista con direcciones https.',
  invalid_host: 'Escribe el destino como `https://host` o `https://host/prefijo`: sin comodines, sin credenciales y sin `localhost`.',
  invalid_connections: 'Deja `connections` como una lista de `{ key, label, kind, scope }`.',
  invalid_connection: 'Completa la conexión: `key` en kebab-case, `label`, `kind` (`secret` u `oauth2`) y `scope` (`workspace` o `user`).',
  duplicate_connection_key: 'Cambia la `key` de una de las dos conexiones: cada una es única.',

  // Carpetas y declaraciones
  missing_default_export: 'Agrega la exportación por defecto que pide el mensaje. Un archivo completo de muestra sale con `get_extension_schema`.',
  invalid_default_export: 'La exportación por defecto tiene que ser la llamada directa que pide el mensaje, con un objeto literal. Mira la muestra de `get_extension_schema`.',
  server_missing_default_export: 'Exporta por defecto una función asíncrona desde el archivo `*.server.ts`.',
  non_literal_value: 'Escribe ese valor como un texto literal dentro del objeto: el comando lo lee sin ejecutar el código, así que no puede venir de una variable, una constante importada ni una función.',
  missing_field: 'Agrega el campo que falta. Los campos de cada lugar salen con `get_extension_schema`.',
  invalid_label: 'Pon un texto de 1 a 60 caracteres: es lo que ve la persona.',
  invalid_extension_type: 'Usa uno de los tipos de extensión. Los campos de cada uno salen con `get_extension_schema`.',
  invalid_extension_id: 'Usa un id en kebab-case de hasta 64 caracteres. Si la extensión ya está subida con ese id, no lo cambies: pregúntale a la persona.',
  reserved_record_tab_id: 'Elige otro id para la pestaña: ese ya lo usa la ficha. Los reservados salen con `get_extension_schema` y `type: "record-tab"`.',
  duplicate_extension_id: 'Cambia el `id` de una de las dos extensiones: cada una es única en la app.',
  command_has_no_objects: 'Quita `objects`: un comando aparece en el buscador, no en un objeto. Si tiene que depender de un objeto, es una `object-action`.',
  invalid_objects: 'Deja `objects` como un slug o una lista de slugs literales, en minúsculas, como `[\'company\', \'deal\']`.',
  invalid_group: 'Deja `group` como un texto literal de 1 a 40 caracteres, y solo en una `record-action`: en cualquier otra extensión, quítalo.',
  invalid_page_variant: 'Usa `variant: \'full\'` o `variant: \'centered\'`, o quita el campo.',
  invalid_page_slug: 'Renombra la carpeta de la página a kebab-case: su nombre es el slug.',
  invalid_settings_schema: 'Declara cada ajuste con `Settings.string()`, `Settings.number()` o `Settings.boolean()`, uno por uno y con el nombre en minúsculas. La muestra sale con `get_extension_schema` y `type: "settings"`.',
  extension_outside_folder: 'Mueve el archivo a su propia carpeta: `src/app/extensions/<carpeta>/extension.tsx`.',
  duplicate_extension_file: 'Deja un solo archivo de extensión por carpeta: `extension.tsx`.',
  page_outside_folder: 'Mueve el archivo a su propia carpeta: `src/app/pages/<slug>/page.tsx`.',
  nested_page: 'Sube la página a `src/app/pages/<slug>/page.tsx`: las páginas no se anidan.',
  duplicate_page_file: 'Deja un solo archivo de página por carpeta: `page.tsx`.',
  settings_page_without_schema: 'Agrega `src/app/settings/schema.ts`, o corre `add_extension` con `type: "settings"`.',
  server_function_name_too_long: 'Acorta el nombre del archivo o muévelo más cerca de `src/`.',
  too_many_extensions: 'Junta o quita extensiones hasta quedar dentro del tope.',
  too_many_pages: 'Junta o quita páginas hasta quedar dentro del tope.',
  too_many_surfaces: 'Junta o quita lugares hasta quedar dentro del tope.',
  too_many_server_functions: 'Junta funciones de servidor hasta quedar dentro del tope.',
  app_has_no_surfaces:
    'Agrega por lo menos un lugar con `add_extension`: una página o una extensión. Si la app solo usa la API desde su propio servidor, declara `appToken: true` en `olibia.config.ts`.',
  app_token_without_scopes: 'Agrega en `scopes` los alcances que la app necesita para usar la API, o quita `appToken`.',
  invalid_app_token: 'Deja `appToken` en `true` o en `false`, escrito como literal.',
  bundle_missing: 'Vuelve a empaquetar con `build_app`: el paquete no trae el código del cliente.',

  // El código del cliente
  html_element: 'Reemplaza la etiqueta HTML por componentes de `olibia/client`. Búscalos con `list_components` y confirma sus propiedades con `get_component`.',
  dom_access: 'Quita ese uso: dentro de Olibia no hay DOM. Lo que la app necesita de la pantalla lo describe con componentes de `olibia/client`; quién mira y dónde, con `useAppContext()`.',
  browser_storage: 'Quita ese uso. Para guardar algo por espacio usa los ajustes de la app (`add_extension` con `type: "settings"`); en el servidor, `kv` de `olibia/server`.',
  client_network: "Importa `fetch` de `olibia/client` y declara el host en `permittedHosts.fetch`, o mueve la llamada a un archivo `*.server.ts` (ahí `fetch` se importa de `olibia/server`).",
  browser_dialog: 'Importa esa función de `olibia/client` (`alert`, `confirm`, `showDialog`, `showToast`): devuelven una promesa, así que llevan `await`.',
  eval_used: 'Quita `eval`. Si lo trae una dependencia, cámbiala por otra.',
  function_constructor_used: 'Quita `new Function(...)`. Si lo trae una dependencia, cámbiala por otra.',

  // El paquete
  bundle_failed: 'Corrige el error de compilación que dice el mensaje. Si es una importación que no se resuelve, revisa la ruta o instala la dependencia.',
  server_bundle_failed: 'Corrige el error de compilación del archivo de servidor que dice el mensaje.',
  react_in_bundle: 'Quita la dependencia que trae su propia copia de React (suele ser una que depende de `react-dom`). Olibia pone React.',
  bundle_too_large: 'Quita dependencias pesadas del código del cliente o mueve ese trabajo a una función de servidor.',
  manifest_invalid: 'Corrige el campo que señala el mensaje, en el archivo que indica. Los campos de cada lugar salen con `get_extension_schema`.',
  manifest_too_large: 'Reduce la cantidad de lugares, de alcances o de hosts declarados.',
  package_too_large: 'Reduce el código del cliente: quita dependencias pesadas.',

  // Diseño
  internal_name_visible: 'Cambia ese texto por el nombre que conoce la persona. Los slugs y los ids nunca van a la vista.',
  long_dash: 'Reemplaza el guion largo o medio por el guion corto `-`.',
  all_caps_label: 'Escríbelo como una frase: solo la primera letra en mayúscula.',
  vague_action_label: 'Cambia el rótulo por uno que nombre el efecto de la acción, como «Iniciar cobranza».'
};

const isServerFile = (file: string | null): boolean => file !== null && file.endsWith('.server.ts');

/** `Cannot find name 'fetch'.`: el nombre que TypeScript no encontró. Con `process`, el código es otro. */
const MISSING_NAME = /TS(?:2304|2552|2580|2591): Cannot find name '([^']+)'/;
/** `Module '"olibia/client"' has no exported member 'Card'.` */
const MISSING_EXPORT = /TS2305: Module '"(olibia(?:\/[a-z]+)?)"' has no exported member '([^']+)'/;
/** `Cannot find module 'olibia/client' or its corresponding type declarations.` */
const MISSING_MODULE = /TS2307: Cannot find module '([^']+)'/;
/** Una propiedad que el tipo no tiene, o un valor que el tipo no acepta. */
const PROP_MISMATCH = /TS(?:2322|2353|2339|2741|2739|2769|2345|2559):/;

const BROWSER_NAMES = new Set(['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'HTMLElement']);

const typeErrorFix = (issue: IssueLike): string => {
  const missingName = MISSING_NAME.exec(issue.message)?.[1];
  if (missingName !== undefined) {
    if (missingName === 'fetch' || missingName === 'process' || missingName === 'Request' || missingName === 'Response' || missingName === 'Headers') {
      return isServerFile(issue.file)
        ? `En un archivo de servidor, \`${missingName}\` se importa: \`import { ${missingName} } from 'olibia/server'\`.`
        : `\`${missingName}\` no existe en el código del cliente. Para salir a la red, importa \`fetch\` de \`olibia/client\` (a un host de \`permittedHosts.fetch\`) o usa una función en un archivo \`*.server.ts\`.`;
    }
    if (BROWSER_NAMES.has(missingName)) {
      return `\`${missingName}\` no existe dentro de Olibia: la app no tiene DOM ni almacenamiento del navegador. Describe la interfaz con componentes de \`olibia/client\`.`;
    }
    return `Importa o declara \`${missingName}\`. Si es un componente, confirma su nombre con \`list_components\`.`;
  }
  const missingExport = MISSING_EXPORT.exec(issue.message);
  if (missingExport) {
    return `\`${missingExport[2]}\` no existe en \`${missingExport[1]}\`. Busca el nombre correcto con \`list_components\` o con \`search_docs\`.`;
  }
  const missingModule = MISSING_MODULE.exec(issue.message)?.[1];
  if (missingModule !== undefined) {
    return missingModule.startsWith('olibia') || missingModule === 'react'
      ? 'Instala las dependencias de la app (`npm install`) y vuelve a validar.'
      : `Revisa la ruta de \`${missingModule}\` o instala esa dependencia.`;
  }
  if (PROP_MISMATCH.test(issue.message)) {
    return 'Corrige la propiedad o el valor que señala el mensaje. Si es de un componente, confirma sus propiedades y sus tipos con `get_component`; si es de un lugar, con `get_extension_schema`.';
  }
  return 'Corrige el tipo en esa línea. Si es una propiedad de un componente, confírmala con `get_component`.';
};

/** El arreglo sugerido de un problema, si se conoce. */
export const suggestFix = (issue: IssueLike): string | undefined => {
  if (issue.code === 'type_error' || issue.code === 'type_warning') return typeErrorFix(issue);
  return Object.hasOwn(FIXES, issue.code) ? FIXES[issue.code] : undefined;
};

/** Los códigos que tienen un arreglo fijo. Para las pruebas. */
export const KNOWN_FIX_CODES: readonly string[] = Object.keys(FIXES);
