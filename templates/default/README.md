# __APP_NAME__

Una app de Olibia, hecha con el SDK (`olibia`), React y TypeScript.

## Para empezar

```bash
npm install
npm run dev
```

`npm run dev` sirve la app en tu máquina y muestra una dirección y un código.
En Olibia, ve a Configuración > Developers > SDK > Modo desarrollador y
pega la dirección. La app aparece en cada lugar que declara, con una insignia
de desarrollo, y se recarga cada vez que guardas un archivo.

## Qué trae

| Archivo | Qué es |
| --- | --- |
| `olibia.config.ts` | El nombre de la app, su ícono, los permisos que pide, los hosts a los que puede salir y sus conexiones |
| `src/app/pages/inicio/page.tsx` | Una página en la pantalla Apps, con una cifra y una tabla de empresas |
| `src/app/extensions/corregir-nombre/` | Una acción en la ficha de una empresa: abre un diálogo con un formulario y pide confirmación antes de guardar |

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Sirve la app en local para probarla en Olibia |
| `npm run validate` | Revisa carpetas, configuración, tipos y reglas de diseño |
| `npm run build` | Valida y genera `dist/__APP_SLUG__-<versión>.olibia` |
| `npm run typecheck` | Revisa solo los tipos |
| `npx olibia add <tipo> <id>` | Agrega una extensión, una página o los ajustes |
| `npx olibia doctor` | Revisa el entorno y los errores más comunes |

## Cómo se organiza

No hay un manifiesto escrito a mano: `olibia` descubre la app por sus
carpetas.

| Carpeta o archivo | Qué declara |
| --- | --- |
| `src/app/extensions/<carpeta>/extension.tsx` | Una extensión: una acción, un widget, una pestaña o un comando |
| `src/app/pages/<slug>/page.tsx` | Una página. El nombre de la carpeta es el final de su dirección |
| `src/app/settings/schema.ts` y `page.tsx` | Los ajustes de la app, por espacio |
| `src/**/*.server.ts` | Una función que corre en el servidor |

## Publicar

1. Sube la versión en `package.json`.
2. Corre `npm run build`.
3. En Olibia, ve a Configuración > Developers > SDK y sube el archivo
   `.olibia` que quedó en `dist/`.

El flujo de `.github/workflows/olibia.yml` valida la app en cada pull
request. Cuando el repositorio tenga el secreto `OLIBIA_DEPLOY_TOKEN`, además
sube una versión al fusionar a la rama principal.

## Con un agente

`AGENTS.md` tiene las reglas para construir en este proyecto. El
MCP Olibia: Creador de Apps (`olibia-apps`) ya está registrado: en `.mcp.json`
para Claude Code y en `.cursor/mcp.json` para Cursor. Le enseña el SDK a tu
agente y le da herramientas para consultar los componentes, crear lugares,
validar la app y generar el archivo `.olibia`. Nunca sube una versión: eso lo
haces tú. El skill `.claude/skills/olibia-apps` describe el flujo completo.
