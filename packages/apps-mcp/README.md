# MCP Olibia: Creador de Apps

El MCP Olibia: Creador de Apps le enseña a un agente de programación
(Claude Code, Cursor) a construir apps de Olibia con el SDK `olibia`, y le
da herramientas para crearlas, validarlas y empaquetarlas.

Es un servidor de [MCP](https://modelcontextprotocol.io) para construir. No
lee ni cambia datos del CRM: eso es del MCP Olibia, que es otro servidor.

Paquete interno: `@olibia-internal/apps-mcp`. No se publica solo: viaja
dentro del paquete `olibia`, y el sitio de documentación
([olibia.com/docs](https://olibia.com/docs)) sirve su versión remota.

## Para qué sirve

Un agente que no conoce el SDK escribe una app web común: HTML, CSS y
`fetch`. Una app de Olibia no es eso. Corre en un Worker aislado, sin DOM ni
red, y describe su interfaz con componentes que pinta Olibia. El
MCP Olibia: Creador de Apps resuelve eso de tres formas:

- **Enseña antes de escribir.** Las instrucciones del servidor y la
  descripción de cada herramienta le piden al agente llamar primero a
  `learn_olibia_apps` y no responder de memoria.
- **Responde con datos del repo.** Los componentes y sus propiedades, los
  lugares de una app, la documentación y la API salen de los mismos archivos
  con los que se compila el SDK. Viajan dentro del servidor: no hace falta
  red.
- **Valida con el comando de verdad.** `validate_app` corre los chequeos de
  `olibia validate` y devuelve cada problema con su archivo, su línea y un
  arreglo sugerido, para corregir y volver a validar hasta que quede limpio.

Las herramientas siguen el ciclo de trabajo: aprender, consultar, crear,
escribir, validar hasta que quede limpio y empaquetar. Subir una versión no
es parte del ciclo: ninguna herramienta sube nada.

## Cómo conectarlo

Hay dos servidores con las mismas definiciones de herramientas.

| Servidor | Transporte | Herramientas | Para qué |
| --- | --- | --- | --- |
| Local | stdio, con `npx olibia mcp` | Las 15 | Trabajar sobre una app: consultar, crear, validar y empaquetar |
| Remoto | Streamable HTTP, en la dirección del sitio de documentación más `/mcp` | Las 10 de aprender y consultar | Conocer el SDK sin instalar nada |

### Local, con `npx olibia mcp`

Una app creada con `npm create olibia@latest` ya lo trae registrado con el
nombre `olibia-apps`: en `.mcp.json` para Claude Code y en
`.cursor/mcp.json` para Cursor. Los dos archivos dicen lo mismo:

```json
{
  "mcpServers": {
    "olibia-apps": {
      "command": "npx",
      "args": ["olibia", "mcp"]
    }
  }
}
```

Para sumarlo a mano en Claude Code:

```bash
claude mcp add olibia-apps -- npx olibia mcp
```

El editor arranca el servidor: no hace falta correrlo a mano. Trabaja sobre
la carpeta donde arrancó (si esa carpeta está dentro de una app, sobre la
raíz de la app). Solo necesita el paquete `olibia` instalado; no usa la red.

Con la variable de entorno `OLIBIA_DOCS_URL` (la dirección pública del sitio
de documentación), `fetch_doc` devuelve además la dirección de cada página.

### Remoto, en `olibia.com/docs/mcp`

El sitio de documentación sirve el MCP Olibia: Creador de Apps en
`https://olibia.com/docs/mcp`. En Claude Code:

```bash
claude mcp add --transport http olibia-apps https://olibia.com/docs/mcp
```

En Cursor, en `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "olibia-apps": { "url": "https://olibia.com/docs/mcp" }
  }
}
```

`fetch_doc` devuelve además la dirección de cada página, en el sitio desde el
que se le habla.

El remoto no guarda sesiones: cada pedido se atiende solo. Por eso acepta
solo `POST` (un `GET` o un `DELETE` responden `405`) y responde con JSON, sin
dejar un canal abierto. No pide llave: solo devuelve datos públicos. Trae
solo las herramientas de aprender y de consultar, porque las demás trabajan
sobre el disco.

## Las herramientas

Están en el orden en que se usan. «Lee» es que no cambia nada (`readOnlyHint`
en el protocolo); «Escribe» es que crea o cambia archivos. Ninguna borra ni
sale a la red.

| Herramienta | Paso | Entradas | Salidas | Lee o escribe | Servidor |
| --- | --- | --- | --- | --- | --- |
| `learn_olibia_apps` | Aprender | Ninguna | `version`, `instructions` (el paquete de instrucciones, en Markdown: la arquitectura en diez líneas, las carpetas, los imports, las reglas del código del cliente, del servidor, de la configuración y de los textos, los topes, el ciclo de trabajo y las herramientas en orden), `tools` (`name`, `step`, `when`) | Lee | Local y remoto |
| `get_build_ways` | Aprender | Ninguna | `ways` (las cinco formas de construir, de la más simple a la que más trabajo pide: `key`, `name`, `needs_code`, `what`, `appears`, `use_when`, `not_for`, `built_by`, `doc_path`), `how_to_choose`, `also` | Lee | Local y remoto |
| `search_docs` | Consultar | `query` (obligatoria), `section` (un grupo del menú o el comienzo de una ruta), `limit` (1 a 20; por defecto 8) | `results` (`path`, `title`, `description`, `section`, `heading`, `snippet`), `pending` (páginas sobre el tema que todavía no están escritas), `total_pages` | Lee | Local y remoto |
| `fetch_doc` | Consultar | `path` (obligatoria; también sirve con `/` adelante o `.md` al final) | `path`, `title`, `description`, `section`, `pending`, `url`, `markdown` (la página entera), `truncated` | Lee | Local y remoto |
| `list_components` | Consultar | `place` (`page`, `record_tab` o `record_widget`), `category`, `include_icons` (por defecto `false`) | `components` (`name`, `node_type`, `category`, `summary`, `places`, `from_use_form`), `shortcuts`, `form_controls`, `categories`, `design_rules`, `value_formats`, `filter_operators` y, si se piden, `icons` e `icon_colors` | Lee | Local y remoto |
| `get_component` | Consultar | `name` (obligatoria: un componente, un atajo como `Typography.Title` o un control de formulario como `TextInput`) | `name`, `node_type`, `import`, `category`, `summary`, `use_when`, `avoid`, `places`, `props` (`name`, `type`, `required`, `description`, `default`), `events` (`name`, `signature`, `receives`), `children` (qué acepta adentro, por ranura), `text_child`, `types`, `shortcuts`, `notes`, `sample` (un módulo completo en TSX) | Lee | Local y remoto |
| `get_extension_schema` | Consultar | `type` (obligatoria: `record-action`, `bulk-record-action`, `record-widget`, `record-tab`, `object-action`, `command`, `page` o `settings`), `sample` (`example`, `starter` o `both`; por defecto `example`) | `type`, `title`, `appears`, `file`, `defined_with`, `fields` (`name`, `type`, `required`, `description`), `receives`, `rules`, `reserved_ids`, `doc_path`, `starter` y `example` (archivos completos: `path`, `content`) | Lee | Local y remoto |
| `search_api` | Consultar | `query`, `group`, `method`, `limit` (1 a 60; por defecto 12). Sin `query` ni `group`, lista los grupos | `results` (`operation_id`, `method`, `path`, `summary`, `group`, `scopes`, `beta`), `groups` (`key`, `title`, `description`, `operations`), `total_operations`, `base_url` | Lee | Local y remoto |
| `get_api_operation` | Consultar | `operation_id` (obligatoria), `depth` (niveles de los esquemas, 1 a 6; por defecto 3) | `operation_id`, `kind`, `method`, `path`, `url`, `group`, `summary`, `description`, `beta`, `deprecated`, `access` (`mode`, `scopes`, `role`, `text`), `parameters`, `request_body` (`required`, `content_type`, `description`, `schema`, `example`), `responses` (`status`, `description`, `content_type`, `schema`, `example`, `example_from_schema`), `errors`, `example` (un `curl`), `doc_path` | Lee | Local y remoto |
| `list_actions` | Consultar | `risk` (`read`, `write`, `destructive` o `admin`), `query` | `actions` (`key`, `description`, `risk`, `requires_confirmation`), `workspace_keys` (`custom.{id}`, `app.{slug}.{id}`), `how_to_run` (`from_an_app`, `from_the_api`), `complete` (siempre `false`), `note` | Lee | Local y remoto |
| `create_app` | Crear | `slug` (obligatoria), `name`, `directory` | `root`, `slug`, `name`, `files` | Escribe | Local |
| `add_extension` | Crear | `kind` (obligatoria), `id`, `label`, `objects`, `path` | `kind`, `id`, `root`, `files` | Escribe | Local |
| `validate_app` | Validar | `path`, `typecheck` (por defecto `true`) | `ok`, `root`, `app` (`slug`, `name`, `version`), `counts` (`errors`, `warnings`, `extensions`, `pages`, `server_functions`), `issues` (`code`, `severity`, `file`, `line`, `message`, `fix`), `issues_omitted`, `failed_attempts`, `max_attempts`, `stop` | Lee | Local |
| `build_app` | Empaquetar | `path`, `typecheck` (por defecto `true`) | `ok`, `root`, `package` (`path`, `bytes`, `size`), `manifest` (`slug`, `name`, `version`, `description`, `sdk_version`, `places`, `permissions`, `hosts`, `connections`, `server_functions`, `code_bytes`, `code_sha256`), `issues`, `issues_omitted`, `upload` | Escribe | Local |
| `submit_feedback` | Avisar | `message` (obligatoria), `category` (`bug`, `docs`, `tool`, `sdk` o `idea`; por defecto `idea`), `tool`, `path` | `saved`, `file`, `notes`, `sent` (siempre `false`) | Escribe | Local |

Toda salida trae además `next`, y `reminder` cuando corresponde (ver más
abajo).

### Qué hace cada una

- **`learn_olibia_apps`** devuelve lo mínimo que hay que saber antes de
  escribir. Se llama una vez por sesión. En el remoto, el ciclo de trabajo
  nombra el comando (`npx olibia validate --json`) en lugar de las
  herramientas que no tiene.
- **`get_build_ways`** lista las cinco formas de construir sobre Olibia:
  acción personalizada, tabla de relación, webview, app con Oli y app del
  SDK. Sirve para que el agente recomiende una forma sin código cuando
  alcanza.
- **`search_docs`** y **`fetch_doc`** trabajan sobre las páginas del sitio,
  pasadas a Markdown. En las páginas de la referencia de la API cada
  operación ocupa una línea; el detalle se pide con `get_api_operation`.
- **`list_components`** y **`get_component`** trabajan sobre el catálogo de
  componentes del SDK. Las propiedades traen el tipo de TypeScript que ve
  quien programa. Los textos del catálogo (propósito, cuándo usarlo, reglas
  de diseño) vienen en inglés: así están en el catálogo de Olibia.
- **`get_extension_schema`** describe un lugar de una app y trae dos
  muestras: `starter`, lo que crea `add_extension`, y `example`, el mismo
  lugar en la app de ejemplo (`examples/cobranza`) con los archivos que
  importa.
- **`search_api`** y **`get_api_operation`** trabajan sobre el contrato de la
  API. Los esquemas se devuelven como una lista anidada de campos. Si el
  contrato no trae un ejemplo, se arma uno a partir del esquema y se avisa
  (`example_from_schema`).
- **`list_actions`** lista las acciones de Olibia que la documentación
  publica. No es el catálogo completo de un espacio (`complete: false`): las
  acciones personalizadas y las de otras apps dependen de cada espacio, y se
  leen con `GET /v1/actions`.
- **`create_app`** corre `olibia init`. La carpeta de destino no tiene que
  existir, o tiene que estar vacía. No instala dependencias. Si el servidor
  arrancó dentro de una app, se niega a crear otra adentro: hay que pasar
  `directory`.
- **`add_extension`** corre el generador de `olibia add`. No pisa nada: si el
  archivo o el id ya existen, falla. Exige que la carpeta sea una app (que
  tenga `olibia.config.ts`).
- **`validate_app`** corre los chequeos de `olibia validate`: carpetas,
  configuración, manifiesto, tipos, lo que el código del cliente no puede
  usar y las reglas de diseño. No cambia el código de la app; solo refresca
  los tipos que el comando genera en `.olibia/`.
- **`build_app`** corre `olibia build`: valida y, si no hay errores, escribe
  `dist/<slug>-<versión>.olibia`. Resume el manifiesto: los lugares, los
  permisos y los hosts, que es lo que ve quien instala la app. Nunca sube el
  paquete: `upload` explica que lo sube la persona en Olibia (Configuración ›
  Developers › SDK) o su CI.
- **`submit_feedback`** guarda una nota en
  `.olibia/apps-mcp-feedback.jsonl`, una por línea. No la envía a ningún
  lado: `sent` vale siempre `false`.

## Cómo responde

- **`next`.** Toda respuesta dice qué conviene hacer después: leer la página
  que apareció en la búsqueda, corregir y volver a validar, o contarle algo a
  la persona.
- **`reminder`.** Mientras el agente no haya llamado a `learn_olibia_apps`
  en la sesión, las demás herramientas se lo recuerdan en `reminder` y al
  comienzo del texto. `learn_olibia_apps` y `submit_feedback` no lo llevan.
  El remoto no guarda sesiones y no puede saber si ya se llamó: lo recuerda
  siempre, en condicional («Si todavía no llamaste a...»).
- **Texto y contenido estructurado.** Cada herramienta declara su esquema de
  salida. La respuesta trae el contenido estructurado y, como texto, lo
  mismo escrito para leer: Markdown en las herramientas que devuelven un
  documento, y el JSON en las demás.
- **Errores.** Un error que el agente puede resolver vuelve como resultado
  con `isError`, solo como texto: el código, qué pasó y qué hacer.

  ```text
  Error `path_outside_root`: `path` (`../otra`) sale de la carpeta donde arrancó el MCP Olibia: Creador de Apps (`/ruta/de/la/app`).

  Siguiente paso: Pasa una ruta dentro de esa carpeta. Para trabajar en otra carpeta, pasa su ruta absoluta.
  ```

  Los códigos propios son `doc_not_found`, `component_not_found`,
  `operation_not_found`, `path_outside_root`, `path_not_found`,
  `not_a_directory`, `not_an_olibia_app`, `already_an_app`,
  `directory_not_empty` e `invalid_path`. Los del comando pasan con su código
  (`invalid_slug`, `already_exists`, `duplicate_extension_id`,
  `invalid_arguments`, `typescript_missing`).

### Validar en ciclo

`validate_app` está pensada para repetirse hasta que `ok` sea `true`:

- Cada problema trae `code`, `severity`, `file`, `line`, `message` y `fix`.
  Son los problemas de `olibia validate --json`, con el mismo código, más el
  arreglo sugerido cuando se conoce. Hay un arreglo para cada código del
  comando y, en los errores de tipos, uno según el mensaje de TypeScript
  (por ejemplo, importar `fetch` o `process` de `olibia/server` en un archivo
  de servidor).
- El servidor cuenta las validaciones seguidas con errores de cada app
  (`failed_attempts`). A la tercera (`max_attempts`), `stop` vale `true` y
  `next` le pide al agente detenerse y contarle a la persona qué queda. La
  cuenta vuelve a cero cuando la app queda limpia.
- Los avisos (`severity: "warning"`) no hacen fallar: son las reglas de
  diseño que Olibia revisa al subir una versión. `next` pide corregirlos
  también.
- Con más de 60 problemas se listan los primeros 60 e `issues_omitted` dice
  cuántos faltan.

### Qué carpetas puede tocar

Solo el servidor local toca el disco, y trabaja sobre una carpeta:

- Sin `path`, la carpeta donde arrancó.
- Con un `path` relativo, una carpeta dentro de esa. Una ruta que sale de
  ahí (`../otra`, o un enlace que apunta afuera) se rechaza con
  `path_outside_root`.
- Con un `path` absoluto, esa carpeta. Es la única forma de trabajar fuera de
  donde arrancó, y es una decisión explícita del agente.

Si `path` apunta adentro de una app (`src/app`), se usa la raíz de la app.
Nada se escribe fuera de la carpeta resuelta.

## Una sesión de ejemplo

La persona pide: «Agrega a la app una pestaña en la ficha de una empresa con
sus facturas vencidas». El agente tiene el servidor local.

1. **Aprende.** Llama a `learn_olibia_apps`. Recibe las reglas: sin HTML ni
   `fetch`, solo componentes de `olibia/client`, y el orden de las
   herramientas.

   ```json
   { "name": "learn_olibia_apps", "arguments": {} }
   ```

2. **Elige la forma.** Llama a `get_build_ways`. Una pestaña que lista los
   relacionados de un registro es una tabla de relación, que no pide código.
   Se lo dice a la persona. La persona responde que además quiere una cifra
   con el total vencido: eso sí pide una app.

3. **Consulta el lugar.** Pide cómo se escribe una pestaña.

   ```json
   { "name": "get_extension_schema", "arguments": { "type": "record-tab" } }
   ```

   Recibe los campos (`type`, `id`, `label` y `Tab` obligatorios; `icon` y
   `objects` opcionales), los ids reservados y la pestaña completa de la app
   de ejemplo.

4. **Consulta los componentes.** Llama a `list_components` con
   `place: "record_tab"` y después a `get_component` para `Stats` y para
   `Table`: sus propiedades con tipos y una muestra de cada uno.

5. **Crea el archivo.**

   ```json
   {
     "name": "add_extension",
     "arguments": { "kind": "record-tab", "id": "facturas-vencidas", "label": "Facturas vencidas", "objects": ["company"] }
   }
   ```

   Recibe `files: ["src/app/extensions/facturas-vencidas/extension.tsx"]` y
   edita ese archivo.

6. **Valida.** Llama a `validate_app`. La primera vez falla:

   ```json
   {
     "ok": false,
     "counts": { "errors": 1, "warnings": 0, "extensions": 2, "pages": 1, "server_functions": 0 },
     "issues": [
       {
         "code": "type_error",
         "severity": "error",
         "file": "src/app/extensions/facturas-vencidas/extension.tsx",
         "line": 14,
         "message": "TS2322: Type '\"dinero\"' is not assignable to type 'ValueFormat | undefined'.",
         "fix": "Corrige la propiedad o el valor que señala el mensaje. Si es de un componente, confirma sus propiedades y sus tipos con `get_component`; si es de un lugar, con `get_extension_schema`."
       }
     ],
     "failed_attempts": 1,
     "max_attempts": 3,
     "stop": false,
     "next": "Corrige el error (cada uno trae su archivo, su línea y un arreglo sugerido) y vuelve a llamar a `validate_app`. Intento 1 de 3."
   }
   ```

   Corrige `format: 'dinero'` por `format: 'currency'` y vuelve a validar:
   `ok: true`, sin problemas.

7. **Empaqueta.** Llama a `build_app`. Recibe la ruta del archivo
   (`dist/cobranza-1.1.0.olibia`), su tamaño y el resumen del manifiesto, y
   se lo cuenta a la persona: qué lugares tiene la app, qué permisos pide y a
   qué hosts sale.

8. **No sube.** `build_app` dice en `upload` que el archivo lo sube la
   persona en Olibia o su CI. El agente termina ahí.

## Los datos

Las herramientas de consulta responden con datos que viajan dentro del
servidor. Los genera `scripts/gen-data.mjs` al compilar el paquete, en
`src/data/generated/`, como módulos de TypeScript.

| Módulo | Qué trae | De dónde sale |
| --- | --- | --- |
| `docs.ts` | Las páginas de la documentación en Markdown, con su título, su resumen, su ruta y su grupo del menú | Las páginas de [olibia.com/docs](https://olibia.com/docs), que viven en el repo de Olibia (olibia-web). El paso a Markdown es el del sitio, compilado al vuelo. Sin ese repo al lado, quedan como están |
| `catalog.ts` | Los componentes con sus propiedades y sus tipos, los controles de formulario, las reglas de diseño, los íconos, los formatos y los operadores de filtro | `packages/sdk/components.json` y los tipos generados del runtime (`components.generated.ts`, `forms.ts`) |
| `api.ts` | Las operaciones de la API con sus parámetros, sus esquemas sin expandir, sus errores y sus ejemplos; los esquemas con nombre; los grupos, los alcances y los tipos de evento | `openapi/olibia-v1.openapi.yaml` |
| `extensions.ts` | Las dos muestras de cada lugar y los ids reservados de las pestañas | El generador de `olibia add` y `examples/cobranza` |
| `actions.ts` | Las acciones de Olibia | La tabla de la página `api/actions` de la documentación, más las que nombra la referencia de `runAction` |
| `meta.ts` | La versión del SDK, las huellas de las fuentes y cuántos elementos hay | Todo lo anterior |

```bash
corepack pnpm --filter @olibia-internal/apps-mcp gen:data            # escribe los módulos
corepack pnpm --filter @olibia-internal/apps-mcp gen:data --check    # falla si están viejos
corepack pnpm --filter @olibia-internal/apps-mcp gen:data --report   # lista lo que quitó del contrato
```

Necesita el CLI compilado: de ahí salen los tipos de lugar y lo que crea
`olibia add`. `build` lo corre siempre antes de compilar.

Las páginas de la documentación se leen del repo de olibia-web, que se busca
en `OLIBIA_WEB_DIR` o en `../olibia-web` (`scripts/lib/olibia-web-docs.mjs`,
en la raíz). Sin él, por ejemplo en CI, `docs.ts` queda como está y el resto
se genera igual:

```bash
OLIBIA_WEB_DIR=../olibia-web corepack pnpm --filter @olibia-internal/apps-mcp gen:data
```

Lo que no llega a los datos:

- Las claves `x-ticket` y `x-internal-notes` del contrato, y cualquier otra
  clave `x-*` salvo `x-enumDescriptions`.
- Las frases de una descripción que nombran un ticket, una épica, un
  documento interno o un equipo. Son las reglas con las que el sitio arma la
  referencia de la API.
- Si después de eso queda un código de ticket o una ruta interna, el
  generador falla y dice dónde.

Lo que se escribe a mano está en `src/content/`: el paquete de
instrucciones, las cinco formas de construir, la descripción de cada lugar,
la muestra de cada componente y el arreglo sugerido de cada código de
problema. Las pruebas revisan que no se desfasen: que haya una muestra por
componente, que cada página a la que apuntan exista y que la lista de
herramientas coincida con las que el servidor ofrece.

## Cómo viaja dentro de `olibia`

`olibia mcp` funciona con solo instalar el paquete `olibia`:

- `scripts/bundle.mjs` empaqueta el servidor local en un solo archivo,
  `dist/bundle/stdio/server.js`, con el SDK de MCP, zod y los datos adentro.
- El build de `packages/sdk` copia esa carpeta a `dist/cli/apps-mcp/`, al
  lado del comando (`dist/cli/cli.js`), igual que copia el CLI.
- El comando busca el servidor en dos lugares, en este orden
  (`packages/cli/src/mcp.ts`): al lado de su propio archivo
  (`./apps-mcp/server.js`, que es donde queda dentro de `olibia`) y, si no
  está, como el paquete `@olibia-internal/apps-mcp` de este repo, que no se
  publica. Si no está en ninguno, dice que el MCP Olibia: Creador de Apps
  no está instalado. El build no toca el código del comando.
- El servidor no trae el CLI adentro: lo importa de `../cli.js`. Por eso
  `validate_app` y `olibia validate` corren el mismo código.
- No suma dependencias a `olibia`: lo único que el archivo importa de afuera
  son módulos de Node y el CLI. El build de `packages/sdk` revisa que siga
  así.

El servidor remoto es otro archivo, `dist/bundle/remote/remote.js`, que no
importa nada de Node. El sitio de documentación, en olibia-web, lleva una
copia de ese archivo y lo usa así:

```ts
import { createRemoteHandler } from '@olibia-internal/apps-mcp/remote';

const handler = createRemoteHandler({ siteUrl: 'https://olibia.com/docs' });

export { handler as GET, handler as POST, handler as DELETE, handler as OPTIONS };
```

## Desarrollo

```bash
corepack pnpm --filter @olibia-internal/apps-mcp build       # datos, tipos y los dos archivos
corepack pnpm --filter @olibia-internal/apps-mcp typecheck
corepack pnpm --filter @olibia-internal/apps-mcp test
node scripts/try-apps-mcp.mjs       # desde la raíz: una llamada a cada herramienta, por stdio
node scripts/smoke-install.mjs      # desde la raíz: `olibia mcp` desde el paquete instalado
```

`scripts/try-apps-mcp.mjs` arranca `olibia mcp` en `examples/cobranza`, llama
una vez a cada herramienta y escribe si pasó. Además compila la muestra de
cada componente contra los tipos del SDK y valida una copia rota del
ejemplo. No escribe nada en el repo.

### Estructura

```text
scripts/
  gen-data.mjs       genera src/data/generated/
  gen/               un archivo por fuente: docs, api, catalog, extensions, actions
  bundle.mjs         empaqueta el servidor local y el remoto
src/
  index.ts           la entrada del servidor local
  remote.ts          la entrada del servidor remoto: createRemoteHandler
  stdio.ts           startStdioServer({ cwd, version })
  server.ts          arma un servidor con una lista de herramientas
  tools/             las herramientas: una definición sirve para los dos servidores
  content/           lo que se escribe a mano
  data/              los datos generados y cómo se leen
  lib/               el buscador, el lector de esquemas y las reglas de rutas
test/                las pruebas, con un cliente en memoria
```

### Sumar una herramienta

1. Defínela con `defineTool` en `src/tools/`: nombre, descripción, esquema de
   entrada, esquema de salida (con `next`) y `run`.
2. Súmala a `KNOWLEDGE_TOOLS` (`src/tools/knowledge.ts`) si no toca el disco,
   o a `PROJECT_TOOLS` (`src/tools/local.ts`) si lo toca.
3. Súmala a `TOOL_GUIDE` (`src/content/tool-guide.ts`), a la tabla de este
   archivo y a los archivos para agentes de la plantilla
   (`templates/default/AGENTS.md` y su skill).

### Con qué está hecho

Usa el SDK oficial de MCP para TypeScript, `@modelcontextprotocol/sdk`, en su
línea 1.x, que implementa el protocolo hasta la versión 2025-11-25. Lo que
depende de ese SDK está en tres archivos: `src/server.ts`, `src/stdio.ts` y
`src/remote.ts`, más el registro de `src/tools/types.ts`.
