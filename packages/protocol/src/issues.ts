// ── Los códigos de los problemas de una app ─────────────────────────────────
//
// `olibia validate` y la revisión que hace Olibia al subir una versión corren
// los mismos chequeos. Esta es la lista única de lo que pueden encontrar: un
// código por problema, con el chequeo al que pertenece, su severidad y una
// línea que dice qué pasa. El comando, el MCP Olibia: Creador de Apps y el
// anfitrión toman los códigos de acá: nadie inventa uno por su cuenta.
//
// Un código es estable: se puede agregar uno nuevo, pero no se cambia el
// nombre de uno que ya existe sin subir la versión mayor.
//
// Lo que no está en la lista: los errores de un comando que no pudo correr
// (falta una opción, el servicio todavía no está disponible). Esos no son el
// resultado de un chequeo.

/** Los chequeos del ciclo de publicación, en el orden en que corren. */
export const CHECK_KEYS = [
  'bundle_integrity',
  'manifest',
  'runtime',
  'boot',
  'catalog',
  'forbidden_content',
  'design_rules'
] as const;

export type CheckKey = (typeof CHECK_KEYS)[number];

/** `error` bloquea: la app no se empaqueta ni se publica. `warning` avisa y deja seguir. */
export type IssueSeverity = 'error' | 'warning';

export interface IssueSpec {
  /** El chequeo al que pertenece. */
  check: CheckKey;
  severity: IssueSeverity;
  /** Qué pasa, en una línea. */
  description: string;
}

const error = (check: CheckKey, description: string): IssueSpec => ({ check, severity: 'error', description });
const warning = (check: CheckKey, description: string): IssueSpec => ({ check, severity: 'warning', description });

export const ISSUE_CODES = {
  // ── bundle_integrity: el paquete y su código ──────────────────────────────
  //
  // Que el código compile, que cada archivo pese lo permitido y que lo que
  // llega sea lo que el manifiesto describe.
  bundle_failed: error('bundle_integrity', 'El código del cliente no compila.'),
  server_bundle_failed: error('bundle_integrity', 'El código de las funciones de servidor no compila.'),
  server_load_failed: error('bundle_integrity', 'Las funciones de servidor compilan, pero fallan al cargarse en `olibia dev`.'),
  build_crashed: error('bundle_integrity', 'La compilación se cortó por un error inesperado del comando.'),
  bundle_too_large: error('bundle_integrity', 'El código del cliente pasa del tamaño permitido.'),
  manifest_too_large: error('bundle_integrity', 'El manifiesto pasa del tamaño permitido.'),
  package_too_large: error('bundle_integrity', 'El archivo `.olibia` pasa del tamaño permitido.'),
  // Los tres que siguen solo los puede encontrar quien recibe el archivo.
  package_unreadable: error('bundle_integrity', 'El archivo no es un paquete `.olibia` que se pueda abrir.'),
  file_missing: error('bundle_integrity', 'Al paquete le falta `manifest.json` o `client.js`.'),
  bundle_mismatch: error('bundle_integrity', 'El tamaño o la huella del código no coinciden con los que declara el manifiesto.'),

  // ── manifest: lo que la app declara ───────────────────────────────────────
  //
  // `package.json`, `olibia.config.ts` y las carpetas de `src/app`: de ahí
  // sale el manifiesto. Y el manifiesto mismo, contra su esquema.
  package_json_missing: error('manifest', 'No hay `package.json` en la raíz del proyecto.'),
  package_json_invalid: error('manifest', '`package.json` no es un objeto JSON válido.'),
  invalid_version: error('manifest', 'La versión de `package.json` falta o no es semver.'),
  config_missing: error('manifest', 'No hay `olibia.config.ts` en la raíz del proyecto.'),
  config_load_failed: error('manifest', '`olibia.config.ts` no compila o falla al evaluarse.'),
  config_invalid_export: error('manifest', '`olibia.config.ts` no exporta por defecto `defineConfig({ ... })`.'),
  config_unknown_key: warning('manifest', 'La configuración trae una opción que no existe y se ignora.'),
  invalid_slug: error('manifest', 'El slug de la app no va en kebab-case o no tiene de 3 a 40 caracteres.'),
  invalid_name: error('manifest', 'El nombre de la app falta o pasa de 60 caracteres.'),
  invalid_description: error('manifest', 'La descripción de la app pasa de 140 caracteres.'),
  invalid_icon: error('manifest', 'Un ícono no está escrito como el nombre de un ícono del catálogo.'),
  invalid_scopes: error('manifest', '`scopes` no es una lista de hasta 40 alcances.'),
  invalid_scope: error('manifest', 'Un alcance no tiene la forma `recurso:permiso`.'),
  unknown_scope: error('manifest', 'Un alcance no existe en el catálogo de alcances de Olibia.'),
  invalid_permitted_hosts: error('manifest', '`permittedHosts` no tiene la forma `{ fetch, images, links }` con listas de hasta 20 destinos.'),
  invalid_host: error('manifest', 'Un destino permitido no es `https://host` o `https://host/prefijo`, sin comodines ni credenciales.'),
  invalid_connections: error('manifest', '`connections` no es una lista de hasta 10 conexiones.'),
  invalid_connection: error('manifest', 'Una conexión no tiene `key`, `label`, `kind` o `scope` válidos.'),
  duplicate_connection_key: error('manifest', 'Dos conexiones tienen la misma `key`.'),
  missing_default_export: error('manifest', 'El archivo de una extensión, una página o los ajustes no tiene exportación por defecto.'),
  invalid_default_export: error('manifest', 'La exportación por defecto no es la llamada que declara la extensión, la página o los ajustes.'),
  non_literal_value: error('manifest', 'Un valor que va al manifiesto no está escrito como literal: el comando lo lee sin ejecutar el código.'),
  missing_field: error('manifest', 'A una extensión o a una página le falta un campo obligatorio.'),
  invalid_extension_type: error('manifest', 'El `type` de una extensión no es uno de los seis tipos.'),
  invalid_extension_id: error('manifest', 'El `id` de una extensión no va en kebab-case o pasa de 64 caracteres.'),
  duplicate_extension_id: error('manifest', 'Dos extensiones tienen el mismo `id`.'),
  reserved_record_tab_id: error('manifest', 'Una pestaña usa un `id` que la ficha ya reserva para una pestaña propia.'),
  invalid_label: error('manifest', 'El nombre que ve la persona en una extensión o una página falta o pasa de 60 caracteres.'),
  invalid_objects: error('manifest', '`objects` no es un slug de objeto ni una lista de hasta 30.'),
  command_has_no_objects: error('manifest', 'Un comando declara `objects`, y un comando no vive en un objeto.'),
  invalid_group: error('manifest', 'El `group` de una acción no es un texto de 1 a 40 caracteres, o lo declara una extensión que no es `record-action`.'),
  extension_outside_folder: error('manifest', 'Un `extension.tsx` está suelto en `src/app/extensions`, sin su carpeta.'),
  duplicate_extension_file: error('manifest', 'Una carpeta tiene `extension.ts` y `extension.tsx` a la vez.'),
  invalid_page_slug: error('manifest', 'La carpeta de una página, que es su slug, no va en kebab-case.'),
  duplicate_page_slug: error('manifest', 'Dos páginas tienen el mismo slug.'),
  invalid_page_variant: error('manifest', 'El `variant` de una página no es `full` ni `centered`.'),
  page_outside_folder: error('manifest', 'Un `page.tsx` está suelto en `src/app/pages`, sin su carpeta.'),
  nested_page: error('manifest', 'Una página está dentro de la carpeta de otra: las páginas no se anidan.'),
  duplicate_page_file: error('manifest', 'Una carpeta tiene `page.ts` y `page.tsx` a la vez.'),
  invalid_settings_schema: error('manifest', 'El esquema de ajustes no declara cada ajuste con `Settings.string()`, `number()` o `boolean()`.'),
  settings_page_without_schema: error('manifest', 'Hay página de ajustes pero falta su esquema.'),
  server_missing_default_export: error('manifest', 'Un `*.server.ts` no exporta por defecto una función.'),
  server_function_name_too_long: error('manifest', 'La ruta de una función de servidor pasa de 200 caracteres.'),
  too_many_extensions: error('manifest', 'La app tiene más de 50 extensiones.'),
  too_many_pages: error('manifest', 'La app tiene más de 20 páginas.'),
  too_many_surfaces: error('manifest', 'La app tiene más de 50 lugares entre extensiones y páginas.'),
  too_many_server_functions: error('manifest', 'La app tiene más de 100 funciones de servidor.'),
  app_has_no_surfaces: error('manifest', 'La app no tiene ninguna página ni extensión, y tampoco declara `appToken` para usar la API por su cuenta.'),
  app_token_without_scopes: error('manifest', 'La app declara `appToken` pero no pide ningún alcance: sin alcances no puede usar la API.'),
  invalid_app_token: error('manifest', '`appToken` no es `true` ni `false`.'),
  bundle_missing: error('manifest', 'La app tiene lugares o página de ajustes, pero el paquete no trae el código del cliente.'),
  manifest_not_json: error('manifest', '`manifest.json` no es un JSON válido.'),
  manifest_invalid: error('manifest', 'El manifiesto no pasa su esquema.'),

  // ── runtime: con qué corre ────────────────────────────────────────────────
  //
  // Lo revisa Olibia: depende de qué runtime sirve ese espacio.
  runtime_unsupported: error('runtime', 'La app pide un mayor del runtime que Olibia ya no sirve, o que todavía no tiene.'),
  protocol_unsupported: error('runtime', 'La app usa una versión del protocolo del puente que Olibia no habla.'),

  // ── boot: el arranque de prueba ───────────────────────────────────────────
  //
  // Lo revisa Olibia: carga el código en un marco aislado y compara lo que
  // registra con el manifiesto.
  boot_load_error: error('boot', 'El código de la app falla al cargarse.'),
  boot_timeout: error('boot', 'El código de la app no avisó que está listo a tiempo.'),
  protocol_mismatch: error('boot', 'El código habla una versión del protocolo distinta de la que declara el manifiesto.'),
  surface_not_registered: error('boot', 'El manifiesto declara un lugar que el código no registra.'),
  surface_not_declared: error('boot', 'El código registra un lugar que el manifiesto no declara.'),

  // ── catalog: los componentes y sus propiedades ────────────────────────────
  //
  // En el proyecto lo revisa TypeScript: los tipos de los componentes salen
  // del catálogo, así que una propiedad que no existe es un error de tipos.
  // Al subir, Olibia mira los nodos que la app pintó de verdad.
  tsconfig_missing: error('catalog', 'No hay `tsconfig.json`: no se pueden revisar los tipos.'),
  typescript_missing: error('catalog', 'TypeScript no está instalado en el proyecto: no se pueden revisar los tipos.'),
  type_error: error('catalog', 'TypeScript encontró un error de tipos.'),
  type_warning: warning('catalog', 'TypeScript dejó una advertencia.'),
  unknown_icon: error('catalog', 'Un ícono no existe en el catálogo de Olibia.'),
  unknown_icon_color: error('catalog', 'El color de un ícono no existe en el catálogo de Olibia.'),
  catalog_mismatch: error('catalog', 'La app se compiló contra un catálogo distinto del que declara su manifiesto.'),
  unknown_component: error('catalog', 'La app pinta un tipo de componente que no existe en el catálogo.'),

  // ── forbidden_content: lo que el código no puede traer ni usar ────────────
  react_in_bundle: error('forbidden_content', 'Una copia de React quedó dentro del código de la app.'),
  eval_used: error('forbidden_content', 'El código usa `eval`.'),
  function_constructor_used: error('forbidden_content', 'El código usa `new Function(...)`.'),
  html_element: error('forbidden_content', 'El código del cliente usa un elemento de HTML.'),
  dom_access: error('forbidden_content', 'El código del cliente usa `document` o `window`.'),
  browser_storage: error('forbidden_content', 'El código del cliente usa el almacenamiento del navegador.'),
  client_network: error('forbidden_content', 'El código del cliente sale a la red por su cuenta.'),
  browser_dialog: error('forbidden_content', 'El código del cliente usa un diálogo del navegador.'),

  // ── design_rules: los textos que ve la persona ────────────────────────────
  //
  // Avisan y no bloquean.
  internal_name_visible: warning('design_rules', 'Un texto a la vista parece un nombre interno: una ref, una key o un id.'),
  long_dash: warning('design_rules', 'Un texto a la vista lleva guion largo o guion medio.'),
  all_caps_label: warning('design_rules', 'Un texto a la vista va todo en mayúsculas.'),
  vague_action_label: warning('design_rules', 'El rótulo de una acción no dice qué hace.')
} as const satisfies Record<string, IssueSpec>;

/** El código de un problema. */
export type IssueCode = keyof typeof ISSUE_CODES;

/** Todos los códigos, en el orden de la lista. */
export const ISSUE_CODE_LIST = Object.keys(ISSUE_CODES) as IssueCode[];

export const isIssueCode = (value: unknown): value is IssueCode =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(ISSUE_CODES, value);

/** El chequeo, la severidad y la descripción de un código. */
export const issueSpecOf = (code: IssueCode): IssueSpec => ISSUE_CODES[code];

/** Los códigos de un chequeo. */
export const issueCodesOf = (check: CheckKey): IssueCode[] =>
  ISSUE_CODE_LIST.filter(code => ISSUE_CODES[code].check === check);

/**
 * El código canónico de un problema que devuelve `parseManifest`. Los propios
 * del manifiesto (`duplicate_extension_id`, `invalid_host`...) ya lo son; lo
 * demás es el vocabulario del validador del esquema (`too_big`,
 * `invalid_type`...) y sale como `manifest_invalid`.
 */
export const manifestIssueCodeOf = (code: string): IssueCode =>
  isIssueCode(code) && ISSUE_CODES[code].check === 'manifest' ? code : 'manifest_invalid';
