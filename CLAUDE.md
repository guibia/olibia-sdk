# CLAUDE.md - olibia-sdk

Repo del SDK de Olibia: el paquete `olibia`, su CLI, el MCP Olibia: Creador de Apps y las
plantillas. Es **público**: acá va solo lo del SDK. El anfitrión, que carga
y pinta las apps, vive en el repo privado de Olibia, igual que el sitio de
documentación (https://olibia.com/docs): este repo lee sus páginas para los
datos del MCP y para revisar las muestras de código
(`scripts/lib/olibia-web-docs.mjs`).

## Reglas

- **Idioma:** documentación y textos para personas en español neutro, sin
  voseo. Identificadores, nombres de archivos y pruebas en inglés.
  Comentarios de código en español.
- **Tipografía:** solo guion corto `-`. Nunca guion largo ni guion medio.
- **Marca:** la empresa es «Bia»; el producto, «Olibia»; el asistente, «Oli».
- **Nunca** un nombre interno a la vista de quien usa una app (ids, keys,
  refs).
- **Sin commit ni push** hasta que el dueño del repo lo pida.
- **Nada privado en el repo:** ni llaves, ni datos de clientes, ni rutas
  internas de backend.
- TypeScript estricto, sin `any`. pnpm y turbo.

## Estructura

```text
packages/
  protocol/        tipos y esquemas (zod) del puente, del manifiesto y del
                   paquete .olibia. Lo comparte el anfitrión.
  runtime/         lo que corre dentro del Worker de la app: React, el
                   reconciliador y el cliente del puente, en un solo archivo.
  sdk/             el paquete `olibia`: `olibia/client`, `olibia/server` y
                   `olibia` (compartido). Trae el binario `olibia`.
  cli/             comandos: init, dev, build, validate, version, login,
                   logs, mcp.
  create-olibia/   `npm create olibia@latest`.
  apps-mcp/        herramientas del MCP Olibia: Creador de Apps (stdio y HTTP).
templates/default/ la app que crea `create-olibia` (con AGENTS.md, CLAUDE.md,
                   .mcp.json y el skill `olibia-apps`).
examples/cobranza/ app de ejemplo que usa todos los lugares.
examples/docs-samples/
                   las muestras de código de la documentación, como una app.
                   `corepack pnpm --filter docs-samples check` las valida y
                   revisa que cada bloque de código de las páginas salga de
                   un archivo de verdad.
openapi/           copia sincronizada del contrato de la API.
catalog/           copia sincronizada del manifiesto de componentes.
```

## Decisiones de diseño (no reabrir sin motivo)

- **Carpetas en vez de manifiesto escrito a mano.**
  `src/app/extensions/<carpeta>/extension.tsx` exporta por defecto
  `Extensions.defineExtension({ type, id, label, ... })`; `src/app/pages/
  <slug>/page.tsx`; `src/app/settings/{schema.ts,page.tsx}`; `*.server.ts`.
  Tipos de extensión: `record-action`, `bulk-record-action`, `record-widget`,
  `record-tab`, `object-action` y `command`.
- **`olibia.config.ts`** lleva la configuración de la app: alcances,
  hosts permitidos (salida, imágenes, enlaces) y conexiones. Son valores
  fijos: el CLI los copia al manifiesto generado.
- **Olibia pinta.** El código de la app no tiene DOM, CSS ni red. Sus
  componentes describen un árbol que el anfitrión dibuja con el design
  system. Los componentes son el catálogo de las apps nativas de olibia-web
  más las primitivas de `catalog/sdk-primitives.json`; sus tipos se generan
  de `catalog/`.
- **La app corre como quien la mira.** Lee y escribe por el puente, con los
  permisos de esa persona. No hay token de app en el navegador.
- **Runtime:** Worker dentro de un iframe aislado. Un lote de cambios por
  cada actualización de React. Los eventos se nombran por (raíz, nodo,
  evento): no se crean identificadores por función. `react` y el SDK son
  externos en el paquete de la app: los pone el runtime.
- **Servidor en dos etapas:** llamadas firmadas (`olibia.fetch` a hosts
  declarados) y funciones hospedadas (`*.server.ts`). Sin backend, una app
  subida responde `server_functions_unavailable`; en `olibia dev` corren en
  la máquina de quien programa.
- **Paquete:** `olibia build` genera un `.olibia` (zip) con `manifest.json`,
  `client.js` y su huella SHA-256.

## Sincronía con olibia-web

- De olibia-web hacia acá: `catalog/` (manifiesto de componentes) y
  `openapi/` (contrato de la API).
- De acá hacia olibia-web: el archivo del runtime y los tipos del protocolo
  (`scripts/sync-sdk.mjs` en olibia-web los copia a `public/app-sdk/`).

## Publicación

- Paquetes públicos en npm: `olibia` y `create-olibia`, con changesets y
  procedencia. Flujos en `.github/workflows/`.
- Antes de publicar corre `scripts/smoke-install.mjs`: empaqueta, crea una
  app con la plantilla y la compila.
- Hace falta el secreto `NPM_TOKEN` en el repo. Nunca se pide ni se pega un
  token en el chat.
