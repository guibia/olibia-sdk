# create-olibia

Crea una app de Olibia con el SDK (`olibia`), React y TypeScript.

```bash
npm create olibia@latest cobranza
cd cobranza
npm install
npm run dev
```

`cobranza` es el slug de la app: la identifica y no cambia nunca. Va en
kebab-case y tiene de 3 a 40 caracteres.

## Opciones

| Opción | Qué hace |
| --- | --- |
| `--name <nombre>` | El nombre que ve la persona. Por defecto sale del slug |
| `--dir <carpeta>` | Dónde crear la app. Por defecto, una carpeta con el slug |
| `--json` | Escribe el resultado como JSON, sin el saludo |

Con npm, las opciones van después de `--`:

```bash
npm create olibia@latest cobranza -- --name "Cobranza"
```

Este paquete corre `olibia init` con los mismos argumentos. La app nueva trae
una página, una acción con formulario y confirmación, `AGENTS.md` y el Apps
MCP registrado para construir con un agente.
