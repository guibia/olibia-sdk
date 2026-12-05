---
name: olibia-apps
description: Construye o cambia una app de Olibia con el SDK (`olibia`). Úsalo para agregar una página, una pestaña, un widget, una acción, un comando o los ajustes de la app, para corregir lo que reporta `validate_app` u `olibia validate` y para generar el archivo `.olibia`.
---

# Apps de Olibia

El flujo para construir en este proyecto, con las herramientas del
MCP Olibia: Creador de Apps (`olibia-apps`, registrado en `.mcp.json` y en
`.cursor/mcp.json`). Las reglas completas están en `AGENTS.md`. Cada
herramienta dice en `next` cuál conviene llamar después.

## 1. Aprender

Llama primero a `learn_olibia_apps`, una vez por sesión: trae la
arquitectura, las reglas del código, las carpetas y el orden de las
herramientas. No respondas de memoria cómo se hace algo con el SDK.

Si el MCP no está disponible, lee `node_modules/olibia/API.md` y
`node_modules/olibia/components.json`.

## 2. Elegir la forma y planear

Llama a `get_build_ways`. Si alcanza con una forma sin código (una acción
personalizada, una tabla de relación, una webview o una app armada con Oli),
díselo a la persona antes de escribir código.

Si hace falta una app, decide y cuéntale a la persona:

- qué lugares necesita (página, pestaña, widget, acción, comando) y en qué
  objetos aparece cada uno;
- qué datos lee y qué escribe, y con qué alcances;
- si necesita salir a otro sistema (hosts permitidos y conexiones).

## 3. Consultar

Antes de escribir, consulta lo que vayas a usar:

| Para | Herramienta |
| --- | --- |
| Qué componentes existen | `list_components` |
| Las propiedades, los eventos y una muestra de un componente | `get_component` |
| Los campos y un archivo completo de un lugar | `get_extension_schema` |
| Un tema de la documentación | `search_docs` y `fetch_doc` |
| Una operación de la API | `search_api` y `get_api_operation` |
| Las acciones que corre `runAction` | `list_actions` |

## 4. Crear la estructura

Usa `add_extension` (y `create_app` solo para una app nueva). Sin el MCP:

```bash
npx olibia add <tipo> <id> --label "Nombre que ve la persona" --objects company
```

Tipos: `record-action`, `bulk-record-action`, `record-widget`, `record-tab`,
`object-action`, `command`, `page` y `settings`.

## 5. Escribir

- Solo componentes de `olibia/client`. Sin HTML, sin CSS, sin `fetch` global
  y sin DOM.
- En un `*.server.ts`, la red y el entorno se importan:
  `import { fetch, process } from 'olibia/server'`.
- `type`, `id`, `label`, `icon` y `objects` como textos literales.
- Textos para personas: nunca un nombre interno a la vista.

## 6. Validar hasta que quede limpio

Corre `validate_app` después de cada tanda de cambios. Corrige cada problema
(trae su código, su archivo, su línea y un arreglo sugerido) y vuelve a
validar. No sigas mientras `ok` sea `false`. Los avisos de diseño también se
corrigen.

Si después de 3 intentos seguidos sigue con errores, detente y cuéntale a la
persona qué queda y qué probaste.

Sin el MCP: `npx olibia validate --json`.

## 7. Empaquetar

Corre `build_app`: genera `dist/<slug>-<versión>.olibia` y resume lo que la
app le pide a quien la instala (lugares, permisos y hosts). Cuéntaselo a la
persona. Sin el MCP: `npm run build`.

## Subir

**Nunca subas una versión por tu cuenta.** `build_app` no sube nada. El
archivo lo sube la persona en Olibia, en Configuración > Developers >
SDK, o su CI. Solo si la persona lo pide de forma explícita se usa
`npx olibia version create`, cuando el proyecto tiene su token de despliegue.

## Si algo falla

Si una herramienta respondió mal, la documentación no coincide con el código
o falta algo en el SDK, deja una nota con `submit_feedback` y cuéntaselo a la
persona. La nota queda en un archivo local de la app: no se envía.
