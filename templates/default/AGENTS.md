# __APP_NAME__: guía para agentes

Este proyecto es una app de Olibia hecha con el SDK (`olibia`). La app corre
dentro de Olibia, en un Worker aislado: describe su interfaz con componentes
y Olibia la pinta con su design system.

**Antes de escribir código, usa las herramientas del MCP Olibia: Creador de Apps**
(`olibia-apps`, registrado en `.mcp.json` y en `.cursor/mcp.json`). Empieza por
`learn_olibia_apps`. Los componentes, sus propiedades y los íconos se
consultan ahí (`list_components`, `get_component`); no se responden de
memoria. Si el MCP no está disponible, la referencia es
`node_modules/olibia/API.md` y `node_modules/olibia/components.json`.

## El ciclo de trabajo

El orden es siempre el mismo. Cada herramienta dice en `next` cuál sigue.

| Paso | Herramientas del MCP Olibia: Creador de Apps | Sin el MCP |
| --- | --- | --- |
| 1. Aprender | `learn_olibia_apps`, una vez por sesión | Este archivo |
| 2. Elegir la forma | `get_build_ways`: si alcanza con una forma sin código, se recomienda esa | - |
| 3. Consultar | `list_components`, `get_component`, `get_extension_schema`, `search_docs`, `fetch_doc`, `search_api`, `get_api_operation`, `list_actions` | `node_modules/olibia/API.md` y `components.json` |
| 4. Crear la estructura | `add_extension` (y `create_app` para una app nueva) | `npx olibia add <tipo> <id>` |
| 5. Escribir | - | - |
| 6. Validar hasta que quede limpio | `validate_app` | `npx olibia validate --json` |
| 7. Empaquetar | `build_app` | `npm run build` |

Subir una versión no es un paso del ciclo: solo se hace si la persona lo
pide. Si algo de las herramientas o del SDK falla o confunde, se deja una
nota con `submit_feedback`: queda en un archivo local y no se envía.

## Arquitectura

| Qué | Dónde | Regla |
| --- | --- | --- |
| Configuración | `olibia.config.ts` | Nombre, ícono, alcances, hosts permitidos y conexiones. Solo valores fijos |
| Extensiones | `src/app/extensions/<carpeta>/extension.tsx` | Exporta por defecto `Extensions.defineExtension({ type, id, label, ... })` |
| Páginas | `src/app/pages/<slug>/page.tsx` | Exporta por defecto `Extensions.definePage({ name, Page })`. No se anidan |
| Ajustes | `src/app/settings/schema.ts` y `page.tsx` | `Settings.defineWorkspaceSchema` y `Settings.defineWorkspacePage` |
| Servidor | `src/**/*.server.ts` | Exporta por defecto una función asíncrona. El cliente la importa y la llama |
| Versión | `package.json` | `version` es la versión de la app |

Tipos de extensión: `record-action`, `bulk-record-action`, `record-widget`,
`record-tab`, `object-action` y `command`.

Imports:

| Import | Para qué |
| --- | --- |
| `olibia` | Declarar: `Extensions`, `Settings`, `defineConfig`, los errores |
| `olibia/client` | Componentes, hooks, diálogos, formularios, datos y navegación |
| `olibia/server` | Solo dentro de un `*.server.ts` |

## Reglas del código del cliente

- **Solo componentes de `olibia/client`.** Nada de HTML (`<div>`, `<span>`),
  nada de CSS, clases, colores ni tamaños. Olibia decide cómo se ve.
- **Sin DOM y sin almacenamiento del navegador.** No existen `document`,
  `window`, `localStorage` ni `sessionStorage`.
- **Sin red.** El `fetch` global no existe. Para salir, `fetch` de
  `olibia/client` hacia un host de `permittedHosts.fetch`, o una función en un
  `*.server.ts`.
- **Los datos se piden con los hooks** (`useRecord`, `useRecords`,
  `useAggregate`) o con una consulta que corre Olibia (`recordsQuery` en
  `Table` y `List`, `aggregateQuery` en `Chart`). La app corre como quien la
  mira: lee y escribe con sus permisos.
- **Los diálogos y los avisos** son `showDialog`, `showToast`, `alert` y
  `confirm` de `olibia/client`, no los del navegador.
- **`type`, `id`, `label`, `icon` y `objects` son textos literales.** El
  comando los lee sin ejecutar el código: no pueden venir de una variable.
- **El `id` de una extensión no se cambia.** Identifica al lugar entre
  versiones: un id nuevo es un lugar nuevo.
- **`react` y `olibia` no se empaquetan.** No agregues `react-dom` ni
  librerías que dependan del DOM.

## Reglas del código del servidor

- Va en archivos `*.server.ts`, con una función asíncrona como exportación
  por defecto. Solo cruza JSON: argumentos y resultado.
- Los secretos y las credenciales viven ahí, nunca en el código del cliente.
- La red y el entorno se importan de `olibia/server`: `fetch`, `Request`,
  `Response`, `Headers` y `process` (para `process.env`). No son globales, así
  el código del cliente no los puede usar por error.
- En una app subida, las funciones de servidor todavía no corren: responden
  `server_functions_unavailable`. Con `olibia dev` corren en tu máquina.
  Maneja ese error para que el resto de la app siga funcionando.

## Reglas de la configuración

- `scopes`: solo los permisos que la app usa. Recortan lo que la persona
  puede; nunca lo amplían.
- `permittedHosts`: cada destino de `fetch`, de imágenes y de enlaces, como
  `https://host` o `https://host/prefijo`. Sin comodines y sin `localhost`.
- `connections`: se declaran acá; el valor se carga en Olibia. En desarrollo
  va en `.env.local`, que no se sube al repositorio.
- `appToken`: `true` solo si la app usa la API desde su propio servidor, sin
  que una persona la esté usando. Exige al menos un alcance en `scopes`. Una
  app con `appToken` puede no tener ninguna página ni extensión.

## Reglas de los textos

- **Nunca muestres un nombre interno.** Ni slugs de propiedades
  (`close_date`), ni slugs de objetos (`deal`), ni ids. La persona ve el
  nombre que conoce.
- Los botones y las acciones nombran su efecto («Iniciar cobranza»), nunca
  «Aceptar», «OK» o «Enviar».
- Títulos cortos, en minúsculas salvo la primera letra. Sin mayúsculas
  sostenidas, sin signos de exclamación y solo con guion corto.
- Un número lleva su unidad o su período en el rótulo («Ventas del mes»).

## Validar

Después de cada tanda de cambios, y siempre antes de dar algo por terminado,
corre `validate_app`. Devuelve cada problema con su código, su archivo, su
línea y un arreglo sugerido. Se corrige y se vuelve a validar hasta que `ok`
sea `true`; los avisos de diseño también se corrigen. Si después de 3
intentos seguidos sigue con errores, detente y cuéntale a la persona qué
queda.

Sin el MCP, lo mismo con el comando:

```bash
npx olibia validate --json   # { ok, issues }, con el archivo y la línea de cada problema
npm run build                # valida y genera el archivo .olibia
```

Para agregar una pieza: `add_extension`, o `npx olibia add <tipo> <id>`.

## Probar dentro de Olibia

`npm run dev` sirve la app desde la máquina de quien programa y muestra una
dirección. Para verla dentro de Olibia, la persona abre Configuración >
Developers > SDK > Modo desarrollador y pega esa dirección. Ese paso es
de la persona: un agente no puede hacerlo por ella.

## Lo que no se hace sin que la persona lo pida

- Subir o publicar una versión (`olibia version create`). `build_app` genera
  el archivo `.olibia` y nunca lo sube: lo sube la persona en Olibia, en
  Configuración > Developers > SDK, o su CI.
- Agregar alcances, hosts permitidos, conexiones o `appToken`: cambian lo que
  la app pide a quien la instala.
- Cambiar el `slug` de la app o el `id` de una extensión que ya existe.
