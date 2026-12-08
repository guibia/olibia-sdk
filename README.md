# Olibia SDK

Construye apps para Olibia con React y TypeScript. Una app aparece donde tu
equipo trabaja: en la pantalla Apps, en la ficha de un registro, en sus acciones
y en el buscador.

> En construcción. Todavía no hay una versión publicada.

## Documentación

Todo lo del SDK, la API y el MCP está en **[olibia.com/docs](https://olibia.com/docs)**:

- [Guía de inicio](https://olibia.com/docs/start-guide)
- [Tu primera app](https://olibia.com/docs/sdk/first-app)
- [Referencia de la API](https://olibia.com/docs/api/reference)
- [MCP para construir](https://olibia.com/docs/ai/apps-mcp)

## Empezar

```bash
npm create olibia@latest mi-app
cd mi-app
npm install
npm run dev
```

## Qué hay en este repo

| Carpeta | Qué es |
| --- | --- |
| `packages/sdk` | El paquete `olibia`: componentes, hooks y el comando `olibia` |
| `packages/cli` | Crear, probar, validar y empaquetar una app |
| `packages/apps-mcp` | El MCP que le enseña el SDK a Claude Code o Cursor |
| `packages/runtime` | Lo que corre la app dentro de Olibia |
| `packages/protocol` | El contrato entre la app y Olibia |
| `templates/default` | La app con la que empiezas |
| `examples/cobranza` | Un ejemplo que usa todos los lugares |
| `examples/docs-samples` | Las muestras de código de la documentación, revisadas contra el SDK |

## Desarrollo

Requiere Node 20.19 o superior y pnpm 10.

```bash
pnpm install
pnpm build
pnpm check
```

## Licencia

MIT. El texto completo está en [LICENSE](./LICENSE).
