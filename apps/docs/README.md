# Sitio de documentación de Olibia

El sitio público para quienes construyen sobre Olibia: sin código, con el SDK
y con la API. Es una app de Next.js (App Router) que usa `fumadocs-core` y
`fumadocs-mdx` como motor de contenido (páginas MDX, índice de cada página y
buscador) y pinta toda la interfaz a mano, siguiendo [`DESIGN.md`](./DESIGN.md).

## Correrlo

Desde la raíz del repo. El comando `pnpm` se llama con `corepack`.

```bash
corepack pnpm install
corepack pnpm --filter docs dev        # http://localhost:3020
corepack pnpm --filter docs build      # compila el sitio
corepack pnpm --filter docs typecheck  # revisa los tipos
corepack pnpm --filter docs check      # el contrato, la referencia, los componentes y las muestras
```

Variables de entorno, todas opcionales:

| Variable | Para qué |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | La dirección pública del sitio. Con ella, los enlaces de `llms.txt` salen absolutos. |
| `NEXT_PUBLIC_OLIBIA_URL` | A dónde lleva el botón «Abrir Olibia» de la barra superior. |
| `NEXT_PUBLIC_API_STATUS` | `preview` o `live`. Si lo que depende del servidor de Olibia ya está abierto. Ver «Lo que todavía no está abierto». |
| `NEXT_DIST_DIR` | Otra carpeta de salida, para compilar sin pisar el `.next` de un servidor abierto. |
| `NEXT_PUBLIC_SUPPORT_URL` | A dónde lleva «Pedir ayuda» del pie (un formulario, una página o un `mailto:`). Sin ella, a los issues del repo. |
| `ANTHROPIC_API_KEY` | La llave con la que responde Oli. Sin ella, Oli dice que todavía no está conectado. Solo en el servidor; nunca en el repo. |
| `OLI_MODEL` | El modelo de Oli. Por defecto, `claude-opus-5-5`. |
| `OLI_EFFORT` | Cuánto razona Oli antes de responder: `low` (por defecto, más rápido), `medium`, `high`, `xhigh` o `max`. |
| `OLIBIA_DS_DIR` | Dónde está el repo del design system, para copiar Season Mix. Sin ella, busca `../design-system`. |

### Oli

Oli responde en el panel de la derecha con lo que dice la documentación. La
ruta `app/api/oli/route.ts` arma el pedido al modelo:

- Las reglas de Oli y toda la documentación (`llms.txt` y `llms-full.txt`,
  unos 320 KB) van en el `system`, en ese orden y siempre iguales, con caché
  de una hora: desde la segunda pregunta, esa parte se cobra a una décima.
- Viajan los últimos cinco pares de pregunta y respuesta y, si la persona
  está en una página del menú, la dirección de esa página.
- La respuesta vuelve en un flujo de líneas JSON (`OliStreamEvent` en
  `lib/oli.ts`).
- Si el modelo declina una pregunta, la API la responde con otro modelo en la
  misma llamada (`fallbacks: 'default'`).
- Topes: preguntas de hasta 2000 caracteres y, por conexión, 6 por minuto y
  60 por hora. El tope por conexión vive en la memoria de cada instancia: es
  un freno de cortesía; el límite real es la cuota de la llave.

## Cómo está organizado

```text
app/
  layout.tsx            fuentes, tema sin parpadeo y el armazón
  page.tsx              la portada
  [...slug]/page.tsx    una página de la documentación
  docs/[area]/page.tsx  la portada de un área de Documentación
  learn/page.tsx        la portada de Aprende
  changelog/page.tsx    el changelog: línea de tiempo, filtros y entradas
  now/page.tsx          «Ahora»: la portada del blog y lo último del changelog
  now/[slug]/page.tsx   un artículo del blog
  api/search/route.ts   el índice del buscador (estático)
  mcp/route.ts          el MCP Olibia: Creador de Apps remoto (lo mantiene `packages/apps-mcp`)
  llms.txt/             el índice para agentes
  llms-full.txt/        todo el contenido escrito, en un archivo
  llms.mdx/             cada página como Markdown (`/<página>.md`)
  globals.css           tokens de color y todos los estilos
components/
  shell/                barra lateral, barra superior, tema, «Copiar página»
  mdx/                  las piezas del contenido
  api/                  las piezas de la referencia de la API
  figures/              figuras de portada dibujadas con componentes
  changelog/            la vista del changelog y el punto de color de un producto
  now/                  la portada del blog, las piezas de un artículo y sus dibujos
  search/               el diálogo del buscador
  page-index.tsx        el índice «En esta página»
  page-nav.tsx          anterior y siguiente
  icons.tsx             los íconos, por nombre
content/docs/           las páginas, en MDX
content/now/            los artículos del blog, en MDX
samples/                las muestras de código, como una app de Olibia
scripts/
  gen-api/              el generador de la referencia de la API
  gen-components/       el generador de la página «Componentes»
  check-samples.mjs     revisa que el código de las páginas sea de verdad
lib/
  api/                  los datos generados de la referencia y cómo se leen
  navigation.ts         el menú: grupos, páginas, subpáginas e íconos
  home.ts               los textos y las tarjetas de la portada
  site.ts               nombre del sitio, secciones del pie y el interruptor `apiStatus`
  changelog.ts          las entradas del changelog y sus productos (hoy, de ejemplo)
  now.ts                las categorías y los tipos de «Ahora»
  now-source.ts         los artículos de `content/now/`, ordenados por fecha
  source.ts             el contenido y su chequeo contra el menú
  markdown.ts, llms.ts  la versión en Markdown para agentes
mdx-components.tsx      qué pieza se usa para cada etiqueta
source.config.ts        el esquema del frontmatter y el resaltado de código
```

### El menú

Todo el menú vive en [`lib/navigation.ts`](./lib/navigation.ts): los grupos,
sus páginas, las subpáginas y el ícono de cada una. De ahí salen también las
migas, anterior y siguiente, y el orden de `llms.txt`.

El `slug` de cada entrada es la ruta de la página y coincide con su archivo:
`sdk/cli` es `content/docs/sdk/cli.mdx`. Una página con subpáginas es una
carpeta con `index.mdx`: `sdk/places` es `content/docs/sdk/places/index.mdx`.

Al compilar, `lib/source.ts` compara el menú con el contenido. Si una entrada
no tiene archivo, o un archivo no está en el menú, el build se detiene y dice
cuál.

### El contenido

Cada página es un archivo MDX con este frontmatter:

```mdx
---
title: Acciones personalizadas
description: Una acción es un botón de la ficha que abre un formulario y, al confirmar, hace algo sobre el registro.
short: Botones de la ficha que hacen algo sobre el registro
---
```

| Campo | Qué es |
| --- | --- |
| `title` | El título grande de la página. Obligatorio. |
| `description` | El resumen: una sola frase que define la cosa. Se pinta bajo el título y es la línea de la página en `llms.txt`. Obligatorio. |
| `short` | Un texto de hasta unas 50 letras para la tarjeta de la portada. Sin él se usa `description`, recortada a dos líneas. |
| `pending` | `true` mientras la página solo dice qué va a cubrir. Una página pendiente no sale en la portada ni en `llms-full.txt`. Hoy ninguna lo lleva. |
| `reference` | Solo en las páginas generadas de la referencia de la API. No se escribe a mano. |

Un valor con dos puntos seguidos de un espacio va entre comillas: es YAML.

El título y el resumen no se repiten en el cuerpo: el cuerpo empieza por la
imagen de portada o por `## Resumen`. El estilo de redacción está en
`DESIGN.md`, sección «Estilo de redacción».

### Las piezas del contenido

Markdown cubre títulos, párrafos, listas, enlaces, negritas, código en línea,
tablas y bloques de código. Para el nombre de archivo de un bloque de código,
ponlo en la primera línea: ` ```ts title="extension.tsx" `. Sin `title`, la
pestaña muestra el lenguaje.

El resto son etiquetas que se usan sin importar nada:

| Etiqueta | Para qué |
| --- | --- |
| `<Hero src="/images/x.png" alt="..." />` | La imagen de portada, bajo el resumen. Las imágenes van en `public/images/`. |
| `<Note>` | Una salvedad. Nunca lo principal. |
| `<PreviewNote>` | La nota de algo que todavía no está abierto. Solo se ve con `apiStatus` en `preview`. Sin texto adentro (`<PreviewNote />`) usa el de la API. |
| `<Steps>` | Envuelve una lista numerada cuando el orden importa. |
| `<Kbd>Esc</Kbd>` | Una tecla. Una etiqueta por tecla en las combinaciones. |
| `<Faq>` y `<Question title="...">` | Preguntas frecuentes, al final de la página. |
| `<Cards>` y `<Card title href icon>` | Una rejilla de tarjetas. `icon` es un nombre de `components/icons.tsx`. |
| `<ApiScopes />` | La tabla de alcances de la API, tomada del contrato. |

Deja una línea en blanco después de abrir y antes de cerrar `<Note>`,
`<Steps>` y `<Question>` cuando adentro va Markdown. Fuera de un bloque de
código, las llaves y los signos `<` van entre comillas invertidas.

Las páginas que todavía no tienen captura usan una figura de
`components/figures/figures.tsx` dentro de `<Hero alt="...">`. Cuando exista
la captura, se cambia por `<Hero src="..." alt="..." />`.

### Lo que todavía no está abierto

Varias páginas describen algo que depende del servidor de Olibia y todavía no
está abierto: la API pública, subir y aprobar versiones, las llamadas
firmadas y las funciones de servidor en una app publicada. Cada una lo dice
con una `<PreviewNote>`.

Todas esas notas dependen de un solo valor, `apiStatus`, en
[`lib/site.ts`](./lib/site.ts):

| Valor | Qué pasa |
| --- | --- |
| `preview` | Las notas se ven. Es el valor por defecto. |
| `live` | Las notas desaparecen de las páginas, del buscador, de `llms-full.txt` y de la versión en Markdown. |

Se cambia en ese archivo o, sin tocar el código, con la variable de entorno
`NEXT_PUBLIC_API_STATUS`. Las notas se quitan al compilar cada página
(`remarkPreviewNote` en `source.config.ts`): después de cambiar el valor,
borra la caché con `corepack pnpm --filter docs clean` y compila de nuevo.

Lo que se escribe dentro de una `<PreviewNote>` es solo lo que deja de ser
cierto cuando el servidor abre. El resto de la página describe cómo
funciona, sin condicionales.

### El changelog y «Ahora»


- **Changelog** (`/changelog`): cada entrega es un objeto en
  [`lib/changelog.ts`](./lib/changelog.ts), de la más nueva a la más vieja. La
  fecha (`2026-12-03`) es también su ancla. `products` decide su color y en
  qué filtros sale; `figure` elige una de las figuras de
  `components/figures/figures.tsx`. Para sumar un producto, agrégalo a
  `products` y dale su color en `app/globals.css` (`--product-<clave>`, en
  claro y en oscuro).
- **Ahora** (`/now`): el blog. Cada artículo es un archivo MDX en
  `content/now/`, y el nombre del archivo es su dirección
  (`content/now/mi-articulo.mdx` es `/now/mi-articulo`). Los datos de arriba
  del archivo dicen el título, el resumen, la categoría, quién firma, la
  fecha y el dibujo (el esquema está en
  `source.config.ts`, `postSchema`). Para publicar un artículo alcanza con
  crear su archivo: sale solo en la rejilla, en el menú y en «Sigue leyendo».
  Dentro del texto se usan las piezas de la documentación y tres propias:
  `<Aside>` (nota al margen), `<PullQuote>` (frase destacada) y
  `<PromptDemo />` (la demostración de Oli). Los dibujos están en
  `components/now/now-art.tsx`.

El changelog y los artículos de hoy son **contenido de ejemplo**, para ver el
diseño terminado: se reemplazan por lo real antes de publicar el sitio.

No confundir con «Novedades» (`content/docs/release-notes.mdx`), que son las
notas de versión de la API y del SDK dentro de Developers.

### La portada

`lib/home.ts` tiene el título, el resumen y la lista de «Lo más visto», que
se elige a mano. «Explora» se llena sola y sigue el menú: un grupo por cada
grupo del menú, con sus páginas de primer nivel ya escritas.

### Para agentes

- `/llms.txt`: el índice del sitio, con una línea por página.
- `/llms-full.txt`: todas las páginas escritas, en un archivo.
- `/<página>.md`: cualquier página como Markdown. Es lo que usa «Copiar
  página».
- `/openapi/olibia-v1.yaml` y `/openapi/olibia-v1.json`: el contrato OpenAPI
  de la API. `llms.txt` lo enlaza. Ver «El contrato que sirve el sitio».

La conversión de MDX a Markdown está en `lib/markdown.ts`. Si agregas una
etiqueta nueva al contenido, agrégale ahí su forma en Markdown.

## La referencia de la API

La referencia no se escribe: se genera del contrato OpenAPI. El contrato vive
en olibia-web y acá se trabaja sobre una **copia pública**: el mismo
contrato, sin lo que solo le sirve al equipo que lo escribe.

```bash
node scripts/sync-openapi.mjs            # escribe la copia pública en openapi/ y su huella
node scripts/sync-openapi.mjs --report   # además lista cada frase que quitó la red de seguridad
corepack pnpm --filter docs gen:api      # genera las páginas, los datos y el contrato que sirve el sitio
node scripts/sync-openapi.mjs --check    # falla si la copia no se puede publicar o quedó vieja
corepack pnpm --filter docs gen:api --check    # falla si lo generado no coincide con la copia
corepack pnpm --filter docs gen:api --report   # lista lo que le falta al contrato, operación por operación
```

`sync-openapi.mjs` busca olibia-web en `../olibia-web-app-studio`. Otra ruta
se pasa como argumento o en `OLIBIA_WEB_DIR`.

Qué le quita `sync-openapi.mjs` al contrato al copiarlo:

- Las claves `x-ticket` y `x-internal-notes`, en cualquier nivel.
- Los comentarios del archivo. La copia lleva su propio encabezado.
- Como red de seguridad, las frases de `description`, `summary` y `title`
  que nombran un ticket, una épica, un documento interno o un equipo. Usa
  las reglas de `scripts/gen-api/sanitize.mjs`. Lo normal es que no quite
  ninguna, y siempre dice cuántas quitó.

`--check` falla si la copia nombra una clave interna o trae un código de
ticket en cualquier parte, también dentro de un ejemplo. Eso no se arregla
acá: se corrige en el contrato. `openapi/olibia-v1.openapi.sync.json` guarda
de qué contrato salió la copia y qué se le quitó.

El generador (`scripts/gen-api/`) escribe, y nada de esto se edita a mano:

| Archivo | Qué es |
| --- | --- |
| `content/docs/api/reference/index.mdx` | La portada de la referencia: dirección base, autenticación y una tarjeta por etiqueta |
| `content/docs/api/reference/<etiqueta>.mdx` | Una página por etiqueta del contrato, en su orden. Solo lleva el título de cada operación |
| `content/docs/api/reference/event-types.mdx` | Los tipos de evento, cada uno con lo que significa (`x-enumDescriptions` de `EventType`), y la entrega de un webhook |
| `lib/api/generated/tags/<etiqueta>.json` | El detalle de cada operación: parámetros, árboles de esquema, errores y ejemplos |
| `lib/api/generated/index.json` | Las etiquetas, las operaciones resumidas y el catálogo de alcances |
| `lib/api/generated/nav.json` | Las subpáginas de «Referencia» en el menú |
| `public/openapi/olibia-v1.yaml` | El contrato que sirve el sitio, en `/openapi/olibia-v1.yaml` |
| `public/openapi/olibia-v1.json` | El mismo contrato en JSON, en `/openapi/olibia-v1.json` |

Cómo se pinta:

- `components/api/operation.tsx` es `<ApiOperation id="...">`: toma una
  operación por su `operationId`, que es también su ancla
  (`/api/reference/records#createRecord`).
- `components/api/schema-tree.tsx` pinta el árbol de un esquema y
  `components/api/example-tabs.tsx`, los paneles de ejemplo.
- `<ApiScopes />` pinta el catálogo de alcances del contrato dentro de una
  página escrita.
- Los estilos están en `app/globals.css`, sección «Referencia de la API».

Lo que el generador hace con los textos del contrato:

- Pasa cada texto otra vez por `scripts/gen-api/sanitize.mjs`. Con la copia
  pública no debería quitar nada, y lo dice al terminar. Si quita algo, se
  detiene: ver «El contrato que sirve el sitio».
- Cuenta lo que le falta al contrato: operaciones sin descripción, sin
  ejemplo de pedido y sin ejemplo de respuesta. `--report` las lista.
- Nunca muestra `x-permissions` tal cual: lo dice en una frase
  (`ROLE_PERMISSIONS` en `scripts/gen-api/model.mjs`). Un permiso nuevo sin
  frase sale como aviso al generar. El contrato que sirve el sitio lleva esa
  misma frase.
- Cuando una operación no trae ejemplo, lo arma a partir del esquema y lo
  dice bajo el ejemplo.

El buscador indexa cada operación por su resumen, su ruta y su `operationId`
(`app/api/search/route.ts`). Cada página de la referencia tiene su versión
`.md` (`lib/api/markdown.ts`) y sale en `llms.txt`.

### El contrato que sirve el sitio

El sitio sirve el contrato como archivo, en dos direcciones que no cambian:

| Dirección | Archivo |
| --- | --- |
| `/openapi/olibia-v1.yaml` | `public/openapi/olibia-v1.yaml` |
| `/openapi/olibia-v1.json` | `public/openapi/olibia-v1.json` |

Los dos los escribe `gen:api` (`scripts/gen-api/public-contract.mjs`) a
partir de la copia pública, y `gen:api --check` falla si quedaron viejos. Son
las direcciones a las que apuntan la portada de la referencia, «Introducción»,
«Novedades», `llms.txt` y el enlace «Contrato OpenAPI» de Developers, en
Olibia. `next.config.mjs` les suma `Access-Control-Allow-Origin: *`, para que
una herramienta los pueda cargar desde el navegador.

El contrato servido no dice más que la referencia. Frente a la copia pública
solo cambian el encabezado y las claves `x-*`:

| Clave | Qué pasa | Por qué |
| --- | --- | --- |
| `x-ticket`, `x-internal-notes` | No están | Ya las quitó `sync-openapi.mjs`. El generador vuelve a revisar la copia: si nombra una de las dos o trae un código de ticket, se detiene |
| `x-displayName`, `x-beta`, `x-enumDescriptions` | Pasan tal cual | La referencia ya las muestra: el título de cada grupo, la marca de beta y lo que significa cada valor |
| `x-permissions` | Conserva su lugar; su valor es una frase | Es la misma frase que muestra la referencia. Las claves del rol no salen tal cual |
| `x-stability`, `x-sse-events` | No salen | La referencia no las muestra |
| Cualquier otra `x-*` | No sale, y el generador avisa | Hay que decidir si pasa (`KEPT_EXTENSIONS`) o no (`DROPPED_EXTENSIONS`) |

Los textos son los de la copia pública, sin tocar. Si la referencia tuvo que
quitarle una frase interna a esa copia, `gen:api` se detiene sin escribir nada
y dice cuál: el contrato servido la llevaría. Se corrige en el contrato de
origen.

## La página «Componentes»

`content/docs/sdk/components.mdx` también se genera. No se edita a mano.

```bash
corepack pnpm --filter docs gen:components           # escribe la página
corepack pnpm --filter docs gen:components --check   # falla si la página quedó vieja
```

| De dónde sale | Qué |
| --- | --- |
| `packages/sdk/components.json` | Los componentes, sus propiedades con su tipo y su valor por defecto, sus eventos, sus hijos, los lugares donde van, los formatos y los íconos. El SDK lo genera con `catalog/native-app-manifest.json` y `catalog/sdk-primitives.json` |
| `scripts/gen-components/texts.mjs` | Qué es cada componente y cada propiedad, en español. El catálogo trae sus textos en inglés |
| `samples/src/components/` | La muestra de cada componente: un archivo por componente |

El generador falla si un componente, una propiedad, un evento o un formato
del catálogo no tiene su texto en `texts.mjs`, si queda un texto de algo que
el catálogo ya no trae, o si a un componente le falta su muestra. Así la
página no se desfasa del SDK: cuando el catálogo cambia, el generador dice
qué texto falta.

## Las muestras de código

Ningún bloque de código de las páginas del SDK (Publicar incluido) ni de
los agentes se escribe en la página. Cada uno es un tramo exacto de un archivo
que alguien revisa:

| Fuente | Qué trae |
| --- | --- |
| `templates/default/` | La app que crea `npm create olibia@latest`. En las páginas se llama `seguimiento` |
| `examples/cobranza/` | La app de ejemplo, con todos los lugares |
| `samples/` | Las muestras que no están en las otras dos: una por componente, y las de formularios, diálogos, navegación, datos y servidor |
| `packages/sdk/API.md` y `packages/cli/DEV-SERVER.md` | Las firmas y los formatos de la referencia del SDK |

`samples/` es una app de Olibia de verdad, con su `olibia.config.ts`. No se
publica: existe para revisar las muestras con el mismo comando que revisa
una app.

```bash
corepack pnpm --filter docs check:samples
```

Qué revisa:

1. `samples/` pasa `olibia validate` sin errores ni avisos: carpetas, tipos
   contra el SDK compilado y reglas de diseño.
2. `samples/backend/`, la muestra del backend de quien programa, pasa los
   tipos de Node.
3. La app de las muestras se empaqueta y se pinta con `olibia/testing`, en el
   mismo runtime que corre dentro de Olibia.
4. Cada bloque de `ts`, `tsx`, `json` o `yaml` de esas páginas es un tramo
   exacto de una de las fuentes de arriba.
5. Cada comando `olibia` de un bloque de terminal existe, con sus opciones,
   según la ayuda del comando.

Para sumar una muestra: crea el archivo en `samples/src/`, móntala en
`samples/src/app/pages/resumen/page.tsx` o en la pestaña de
`samples/src/app/extensions/cobranza/` para que se pinte en la revisión, y
pega en la página el tramo que quieras mostrar, sin cambiarle nada.

Si la plantilla o la app de ejemplo cambian, `check:samples` dice qué bloque
quedó viejo. Se actualiza copiando el tramo nuevo.

## Agregar una página

1. Crea el archivo en `content/docs/`, con `title` y `description`.
2. Agrega su entrada en `lib/navigation.ts`, en el grupo que corresponda. Si
   es de primer nivel, elige un ícono de `components/icons.tsx`.
3. Corre `corepack pnpm --filter docs dev` y revisa la página en claro, en
   oscuro y en celular.

Su tarjeta aparece sola en la portada, en el grupo de su menú.

## Diseño

Las medidas, la tipografía y los colores están en `DESIGN.md`. Lo visual
sale del design system de Olibia: los tokens de color viven al principio de
`app/globals.css`, para claro (el tema por defecto, como en Olibia) y para
oscuro, con el nombre del token del DS al lado. El tema elegido se recuerda en
el navegador y un script en el `<head>` lo aplica antes de pintar.

El primer título de cada página va en Season Mix. Es una fuente con licencia
comercial que este repo no incluye: `scripts/sync-fonts.mjs` la copia desde el
repo del DS si está en la máquina. Sin ella, ese título sale en Inter.

El fondo de los marcos de portada es el degradado principal de Olibia. Sale
de `scripts/gen-backdrops.mjs` (`gen:backdrops`) a `public/backdrops/`: el
color, uno por tema, y el grano aparte. El generador es determinista: correrlo
de nuevo sin cambios deja los mismos archivos.

Donde un comentario del CSS dice «medido en la referencia», el valor se tomó
de las capturas de referencia.

## Antes de dar algo por hecho

- `corepack pnpm --filter docs build` y `typecheck` pasan.
- `corepack pnpm --filter docs check` pasa. Corre, en orden,
  `sync-openapi.mjs --check`, `gen:api --check`, `gen:components --check` y
  `check:samples`.
- No hay guiones largos ni medios, ni voseo, en ningún texto.
- La página se ve bien a 1440 px, en claro y en oscuro, y a 390 px.
