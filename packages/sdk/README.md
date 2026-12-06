# olibia

El SDK para construir apps en Olibia con React y TypeScript. Una app aparece
donde tu equipo trabaja: en la pantalla Apps, en la ficha de un registro, en sus
acciones y en el buscador.

## Empezar

```bash
npm create olibia@latest mi-app
cd mi-app
npm install
npm run dev
```

`npm run dev` sirve la app desde tu máquina y te da un código para conectarla
con Olibia en modo desarrollador. Cada vez que guardas, la app se actualiza.

## Cómo es una app

Una app es una carpeta. Cada archivo dice dónde aparece:

```text
olibia.config.ts                       permisos, destinos permitidos y conexiones
src/app/pages/<slug>/page.tsx          una página en la pantalla Apps
src/app/extensions/<carpeta>/extension.tsx
                                       una pestaña, un widget o una acción
src/app/settings/                      los ajustes de la app
src/<algo>.server.ts                   código de servidor
```

Una acción en la ficha de una empresa:

```tsx
import { Extensions } from 'olibia';
import { showDialog } from 'olibia/client';
import { RenameDialog } from './rename-dialog';

export default Extensions.defineExtension({
  type: 'record-action',
  id: 'corregir-nombre',
  label: 'Corregir nombre',
  icon: 'pencil',
  objects: ['company'],
  onTrigger: async ({ recordId, object }) => {
    await showDialog({
      title: 'Corregir nombre',
      size: 'small',
      Dialog: ({ hideDialog }) => (
        <RenameDialog object={object} recordId={recordId} hideDialog={hideDialog} />
      )
    });
  }
});
```

## Lo que conviene saber

- **Olibia pinta la interfaz.** Tu código describe la pantalla con los
  componentes de `olibia/client`. No hay HTML, CSS ni acceso al DOM.
- **La app corre como quien la mira.** Lee y escribe con los permisos de esa
  persona. Los permisos que declaras en `olibia.config.ts` solo recortan.
- **Sin red desde el navegador.** Para hablar con tu sistema, declara el
  destino en `olibia.config.ts` y usa `fetch` de `olibia/client`, o escribe
  una función de servidor.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `olibia dev` | Sirve la app en tu máquina y la recarga al guardar |
| `olibia validate` | Revisa carpetas, configuración, componentes y tipos |
| `olibia build` | Valida y genera el archivo `.olibia` que se sube a Olibia |
| `olibia add <tipo> [id]` | Agrega una página, una extensión o los ajustes |
| `olibia doctor` | Revisa tu entorno y los errores más comunes |
| `olibia mcp` | Inicia el MCP Olibia: Creador de Apps para Claude Code o Cursor |

## Con un agente

Cada app nueva trae `AGENTS.md`, `CLAUDE.md` y la conexión con el
MCP Olibia: Creador de Apps, que le enseña el SDK a tu agente y le da
herramientas para crear, validar y empaquetar la app.

## Paquetes

| Import | Para qué |
| --- | --- |
| `olibia` | Definir extensiones, páginas, ajustes y la configuración |
| `olibia/client` | Componentes, formularios, diálogos, datos y navegación |
| `olibia/server` | Código de servidor: conexiones, almacenamiento y tokens |
| `olibia/testing` | Probar una app sin abrir Olibia |
