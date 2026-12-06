import { EXTENSION_TYPES, LIMITS } from '@olibia-internal/protocol';
import { GROUP_TITLES, MAX_VALIDATION_ATTEMPTS, TOOL_GUIDE, UPLOAD_PLACE, type ToolGuideEntry } from './tool-guide';

// ── El paquete de instrucciones ─────────────────────────────────────────────
//
// Lo que devuelve `learn_olibia_apps`: lo mínimo que un agente tiene que saber
// antes de escribir una línea. Es corto a propósito; el detalle de cada cosa
// se pide con las herramientas de consulta.
//
// Se escribe a mano y dice lo mismo que `templates/default/AGENTS.md` y que
// los chequeos de `olibia validate`. Los topes salen del protocolo.

const megabytes = (bytes: number): string => `${bytes / (1024 * 1024)} MB`;

const ARCHITECTURE: readonly string[] = [
  'Una app es una carpeta de React y TypeScript que usa el paquete `olibia`. No hay manifiesto escrito a mano: el comando `olibia` descubre la app por sus carpetas.',
  'La app corre dentro de Olibia, en un Worker aislado: no tiene DOM, CSS, red ni almacenamiento del navegador.',
  'Olibia pinta. El código describe la pantalla con los componentes de `olibia/client` y Olibia la dibuja con su design system: no hay clases, colores ni tamaños.',
  'La app corre como quien la mira: lee y escribe con los permisos de esa persona. Los `scopes` de la configuración solo recortan lo que esa persona puede; nunca lo amplían.',
  'Una app aparece en lugares: páginas en la pantalla Apps, pestañas y widgets en la ficha de un registro, acciones de registro, masivas y de objeto, comandos del buscador y una página de ajustes.',
  '`olibia.config.ts` lleva valores fijos: `slug`, `name`, `description`, `icon`, `scopes`, `permittedHosts`, `connections` y `appToken`. La versión de la app sale de `package.json`. Una app no está obligada a tener interfaz: si solo usa la API desde su propio servidor, declara `appToken: true` con sus `scopes` y puede no tener ninguna página ni extensión.',
  'Los datos se leen con hooks (`useRecord`, `useRecords`, `useAggregate`, `useAsyncCache`) o con una consulta que corre Olibia (`recordsQuery` en `Table` y `List`, `aggregateQuery` en `Chart`). Se escribe con `updateRecord`, `createRecord` y `runAction`.',
  'Para hablar con otro sistema hay dos caminos: `fetch` de `olibia/client`, que es un pedido firmado a un host de `permittedHosts.fetch`, o una función de servidor en un archivo `*.server.ts`.',
  "Una función de servidor exporta por defecto una función asíncrona y solo cruza JSON. Su red y su entorno se importan: `import { fetch, process } from 'olibia/server'`. En una app subida todavía no corre (responde `server_functions_unavailable`); con `olibia dev` corre en la máquina de quien programa.",
  '`olibia build` valida la app y genera `dist/<slug>-<versión>.olibia`. Subir ese archivo a Olibia es un paso de la persona, no del agente.'
];

const FOLDERS: readonly (readonly [string, string])[] = [
  ['`olibia.config.ts`', 'La configuración: `export default defineConfig({ slug, name, ... })`. Solo valores fijos'],
  ['`src/app/extensions/<carpeta>/extension.tsx`', `Una extensión: \`export default Extensions.defineExtension({ type, id, label, ... })\`. Tipos: ${EXTENSION_TYPES.map(type => `\`${type}\``).join(', ')}`],
  ['`src/app/pages/<slug>/page.tsx`', 'Una página de la pantalla Apps: `export default Extensions.definePage({ name, Page })`. El slug es el nombre de la carpeta. No se anidan'],
  ['`src/app/settings/schema.ts` y `page.tsx`', 'Los ajustes de la app, por espacio: `Settings.defineWorkspaceSchema` y `Settings.defineWorkspacePage`'],
  ['`src/**/*.server.ts`', 'Una función de servidor: exporta por defecto una función asíncrona. El cliente la importa y la llama como a cualquier otra'],
  ['`package.json`', '`version` es la versión de la app'],
  ['`.olibia/`', 'Lo que genera el comando (tipos de las páginas y de las pestañas). No se edita ni se sube al repositorio'],
  ['`dist/<slug>-<versión>.olibia`', 'El paquete que genera `olibia build`']
];

const IMPORTS: readonly (readonly [string, string])[] = [
  ['`olibia`', 'Declarar: `Extensions`, `Settings`, `defineConfig`, y los errores (`OlibiaError`, `isOlibiaError`)'],
  ['`olibia/client`', 'Componentes, hooks, formularios, diálogos, datos y navegación. Solo en el código que corre dentro de Olibia'],
  ['`olibia/server`', 'Solo dentro de un `*.server.ts`: `fetch`, `process`, tokens, `kv`, conexiones y ajustes'],
  ['`olibia/testing`', 'Solo en pruebas: pinta la app a un árbol, sin navegador']
];

const CLIENT_RULES: readonly string[] = [
  '**Solo componentes de `olibia/client`.** Nada de HTML (`<div>`, `<span>`), CSS, clases, colores ni tamaños.',
  '**Sin DOM ni almacenamiento del navegador.** No existen `document`, `window`, `localStorage`, `sessionStorage` ni `indexedDB`. Para guardar algo por espacio están los ajustes de la app.',
  '**Sin red.** El `fetch` global, `XMLHttpRequest` y `WebSocket` no existen. Para salir: `fetch` de `olibia/client` hacia un host declarado, o una función de servidor.',
  '**Diálogos y avisos del SDK.** `showDialog`, `showToast`, `alert` y `confirm` se importan de `olibia/client`; los del navegador no existen.',
  '**`type`, `id`, `label`, `icon`, `objects`, `name` y `variant` son textos literales.** El comando los lee sin ejecutar el código: no pueden venir de una variable ni de una función.',
  '**El `id` de una extensión y el `slug` de la app no cambian.** Identifican al lugar y a la app entre versiones.',
  '**Sin `eval` ni `new Function`.** Olibia los bloquea.',
  '**`react` y `olibia` no se empaquetan.** No agregues `react-dom` ni librerías que dependan del DOM.',
  '**Los errores de Olibia tienen código.** Usa `isOlibiaError(error)` y `error.code`. Maneja `unavailable` y `server_functions_unavailable` para que el resto de la app siga funcionando.'
];

const SERVER_RULES: readonly string[] = [
  'Va en archivos `*.server.ts`, bajo `src/`, con una función asíncrona como exportación por defecto. Los argumentos y el resultado son JSON.',
  "No hay `fetch` ni `process` globales: se importan de `olibia/server` (`import { fetch, process } from 'olibia/server'`).",
  'Los secretos y las credenciales viven en el servidor, nunca en el código del cliente. Una conexión se declara en `olibia.config.ts` y su valor se carga en Olibia; en desarrollo va en `.env.local`.',
  'Desde el cliente no se importa `olibia/server`: se importa la función del `*.server.ts` y se la llama.'
];

const CONFIG_RULES: readonly string[] = [
  '`scopes`: solo los permisos que la app usa, con la forma `recurso:permiso` (por ejemplo `records:read`).',
  '`permittedHosts`: cada destino de `fetch`, de imágenes y de enlaces, como `https://host` o `https://host/prefijo`. Sin comodines y sin `localhost`.',
  '`connections`: `{ key, label, kind: "secret" | "oauth2", scope: "workspace" | "user" }`.',
  '`appToken`: `true` si la app usa la API sin que una persona la esté usando. Exige al menos un alcance en `scopes`. Agregarlo cambia lo que la app pide a quien la instala: no se agrega sin que la persona lo pida.',
  'Agregar un alcance, un host o una conexión cambia lo que la app le pide a quien la instala: no lo hagas sin que la persona lo pida.'
];

const TEXT_RULES: readonly string[] = [
  '**Nunca muestres un nombre interno.** Ni slugs de propiedades (`close_date`), ni slugs de objetos (`deal`), ni ids. La persona ve el nombre que conoce.',
  'Los botones y las acciones nombran su efecto («Iniciar cobranza»), nunca «Aceptar», «OK» o «Enviar».',
  'Títulos cortos, con mayúscula solo en la primera letra. Sin mayúsculas sostenidas, sin signos de exclamación, sin emojis y solo con guion corto.',
  'Un número lleva su unidad o su período en el rótulo («Ventas del mes»).',
  'Una pantalla es una columna de secciones con título. Una acción principal por pantalla.',
  'Los estados vacío, cargando y error los pinta Olibia: nombra lo que falta con `emptyTitle` y no agregues textos para eso.'
];

const LIMITS_TEXT: readonly string[] = [
  `El código del cliente pesa hasta ${megabytes(LIMITS.clientBundleBytes)} y el paquete \`.olibia\`, hasta ${megabytes(LIMITS.packageBytes)}.`,
  'Una app tiene hasta 50 extensiones y 20 páginas, y por lo menos un lugar.',
  `Una tabla, una lista o una gráfica con datos propios lleva hasta ${LIMITS.literalRows} filas. Con una consulta de Olibia no hay tope: pagina sola.`,
  `Se apilan hasta ${LIMITS.stackedDialogs} diálogos. Un pedido a Olibia vence a los ${LIMITS.requestTimeoutMs / 1000} segundos.`,
  'Un widget del resumen de la ficha mide hasta 360 px de alto y no lleva secciones ni pestañas. Una pestaña es una columna de secciones.'
];

const NEVER_WITHOUT_ASKING: readonly string[] = [
  'Subir o publicar una versión.',
  'Agregar alcances, hosts permitidos o conexiones.',
  'Cambiar el `slug` de la app o el `id` de una extensión que ya existe.'
];

const bullets = (items: readonly string[]): string => items.map(item => `- ${item}`).join('\n');
const numbered = (items: readonly string[]): string => items.map((item, index) => `${index + 1}. ${item}`).join('\n');
const table = (head: readonly [string, string], rows: readonly (readonly [string, string])[]): string =>
  [`| ${head[0]} | ${head[1]} |`, '| --- | --- |', ...rows.map(([a, b]) => `| ${a} | ${b} |`)].join('\n');

const has = (toolNames: readonly string[], name: string): boolean => toolNames.includes(name);

/** El ciclo de trabajo, con las herramientas que este servidor ofrece. Lo que no ofrece se hace con el comando. */
const loopOf = (toolNames: readonly string[]): string[] => {
  const local = has(toolNames, 'validate_app');
  return [
    '**Aprender.** `learn_olibia_apps`, una vez por sesión. Ya lo hiciste.',
    '**Elegir la forma.** `get_build_ways`. Si alcanza con una forma sin código (una acción personalizada, una tabla de relación, una webview o una app con Oli), recomiéndala antes de escribir código.',
    '**Consultar.** `list_components` y `get_component` para la interfaz; `get_extension_schema` para cada lugar; `search_docs` y `fetch_doc` para lo demás; `search_api`, `get_api_operation` y `list_actions` si la app usa la API o corre acciones. No respondas de memoria qué componentes existen ni qué propiedades tienen.',
    local
      ? '**Crear la estructura.** `create_app` para una app nueva y `add_extension` para cada lugar.'
      : '**Crear la estructura.** `npm create olibia@latest <slug>` para una app nueva y `npx olibia add <tipo> <id>` para cada lugar.',
    '**Escribir el código**, con las reglas de esta página.',
    local
      ? `**Validar hasta que quede limpio.** \`validate_app\` después de cada tanda de cambios. Corrige cada problema (trae archivo, línea y un arreglo sugerido) y vuelve a validar. Si después de ${MAX_VALIDATION_ATTEMPTS} intentos seguidos sigue con errores, detente y cuéntale a la persona qué queda.`
      : `**Validar hasta que quede limpio.** \`npx olibia validate --json\` después de cada tanda de cambios: devuelve \`{ ok, issues }\` con el archivo y la línea de cada problema. Si después de ${MAX_VALIDATION_ATTEMPTS} intentos seguidos sigue con errores, detente y cuéntale a la persona qué queda.`,
    local ? '**Empaquetar.** `build_app` genera el archivo `.olibia`.' : '**Empaquetar.** `npx olibia build` genera el archivo `.olibia`.',
    `**Subir: nunca por tu cuenta.** Lo hace la persona en Olibia, en ${UPLOAD_PLACE}, o su CI. Solo si lo pide de forma explícita.`
  ];
};

const toolRows = (entries: readonly ToolGuideEntry[]): (readonly [string, string])[] =>
  entries.map(entry => [`\`${entry.name}\``, `${GROUP_TITLES[entry.group]}. ${entry.when}`] as const);

export interface LearnPackInput {
  /** La versión del paquete `olibia`. */
  version: string;
  /** Las herramientas que ofrece el servidor que responde. */
  toolNames: readonly string[];
}

export interface LearnPack {
  markdown: string;
  tools: ToolGuideEntry[];
}

export const buildLearnPack = ({ version, toolNames }: LearnPackInput): LearnPack => {
  const tools = TOOL_GUIDE.filter(entry => has(toolNames, entry.name));
  const local = has(toolNames, 'validate_app');
  const markdown = [
    '# Apps de Olibia: lo que hay que saber antes de escribir código',
    `Este servidor es el MCP Olibia: Creador de Apps. Sirve para construir apps con el SDK \`olibia\` (versión ${version}). No lee ni cambia datos del CRM: para eso está el MCP Olibia, que es otro servidor.`,
    '## Arquitectura, en diez líneas',
    numbered(ARCHITECTURE),
    '## Carpetas',
    table(['Dónde', 'Qué es'], FOLDERS),
    '## Imports',
    table(['Import', 'Para qué'], IMPORTS),
    '## Reglas del código del cliente',
    bullets(CLIENT_RULES),
    '## Reglas del código del servidor',
    bullets(SERVER_RULES),
    '## Reglas de la configuración',
    bullets(CONFIG_RULES),
    '## Reglas de los textos y del diseño',
    bullets(TEXT_RULES),
    '## Topes',
    bullets(LIMITS_TEXT),
    '## El ciclo de trabajo',
    numbered(loopOf(toolNames)),
    '## Las herramientas, en el orden en que se usan',
    table(['Herramienta', 'Cuándo'], toolRows(tools)),
    ...(local
      ? []
      : [
          'Este servidor es el remoto: solo enseña y responde consultas. Para crear, validar y empaquetar desde el agente, conecta el MCP Olibia: Creador de Apps local del proyecto (`npx olibia mcp`), que trae además `create_app`, `add_extension`, `validate_app`, `build_app` y `submit_feedback`.'
        ]),
    '## Lo que no se hace sin que la persona lo pida',
    bullets(NEVER_WITHOUT_ASKING)
  ].join('\n\n');
  return { markdown, tools };
};

/** Las instrucciones del servidor: lo primero que lee un agente al conectarse. */
export const buildServerInstructions = (toolNames: readonly string[]): string => {
  const local = has(toolNames, 'validate_app');
  return [
    'MCP Olibia: Creador de Apps. Enseña a construir apps con el SDK `olibia` y da herramientas para crearlas, validarlas y empaquetarlas. No lee ni cambia datos del CRM: eso es del MCP Olibia, que es otro servidor.',
    'Cómo usarlo:',
    numbered([
      'Llama primero a `learn_olibia_apps`, una vez por sesión, antes de escribir código o de responder cómo se hace algo con el SDK.',
      'Antes de proponer una app, llama a `get_build_ways`: si alcanza con una forma sin código, recomiéndala.',
      'No respondas de memoria. Los componentes y sus propiedades salen de `list_components` y `get_component`; los lugares, de `get_extension_schema`; la documentación, de `search_docs` y `fetch_doc`; la API, de `search_api` y `get_api_operation`; las acciones, de `list_actions`.',
      local
        ? `Crea con \`create_app\` y \`add_extension\`. Después de cada tanda de cambios corre \`validate_app\` y corrige hasta que \`ok\` sea \`true\`: como mucho ${MAX_VALIDATION_ATTEMPTS} intentos seguidos antes de contarle a la persona qué queda.`
        : `Este servidor solo enseña y responde consultas. Para crear, validar y empaquetar usa el comando \`olibia\` del proyecto (\`npx olibia add\`, \`npx olibia validate --json\`, \`npx olibia build\`) o el MCP Olibia: Creador de Apps local (\`npx olibia mcp\`). Valida después de cada tanda de cambios: como mucho ${MAX_VALIDATION_ATTEMPTS} intentos seguidos antes de contarle a la persona qué queda.`,
      local
        ? 'Empaqueta con `build_app` cuando la validación quede limpia. Nunca subas ni publiques una versión por tu cuenta: eso lo hace la persona en Olibia, o su CI, y solo si lo pide.'
        : 'Nunca subas ni publiques una versión por tu cuenta: eso lo hace la persona en Olibia, o su CI, y solo si lo pide.',
      'Cada respuesta trae `next`: el paso que conviene dar después.'
    ])
  ].join('\n\n');
};
