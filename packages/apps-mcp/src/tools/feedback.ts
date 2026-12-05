import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { z } from 'zod';
import { insideProject, resolveProjectRoot } from '../lib/paths';
import { defineTool, ToolError } from './types';

// ── Dejar una nota ──────────────────────────────────────────────────────────
//
// La nota queda en un archivo dentro de `.olibia/`, la carpeta de trabajo que
// el comando ya usa y que no se sube al repositorio. Nada sale de la máquina.

/** Dónde quedan las notas, relativo a la raíz de la app. Una por línea, como JSON. */
export const FEEDBACK_FILE = '.olibia/apps-mcp-feedback.jsonl';

const CATEGORIES = ['bug', 'docs', 'tool', 'sdk', 'idea'] as const;

export const submitFeedback = defineTool({
  name: 'submit_feedback',
  title: 'Dejar una nota sobre el MCP Olibia: Creador de Apps o el SDK',
  description:
    'Guarda una nota sobre algo del MCP Olibia: Creador de Apps o del SDK que falló, confundió o falta. Por ejemplo, una herramienta que respondió mal, un dato de la documentación que no coincide con el código o un componente que hace falta. La nota queda en un archivo local de la app (`.olibia/apps-mcp-feedback.jsonl`) y no se envía a ningún lado: este servidor no usa la red. Úsala cuando algo te hizo perder tiempo, y cuéntale a la persona que la dejaste.',
  group: 'feedback',
  fileSystem: true,
  readOnly: false,
  skipReminder: true,
  input: {
    message: z.string().min(3).max(4000).describe('Qué pasó, qué esperabas y qué estabas haciendo. Sin datos de clientes ni secretos.'),
    category: z
      .enum(CATEGORIES)
      .default('idea')
      .describe('`bug`: algo falló. `docs`: la documentación está mal o incompleta. `tool`: una herramienta de este servidor. `sdk`: el paquete `olibia`. `idea`: una mejora.'),
    tool: z.string().max(60).optional().describe('La herramienta de la que trata la nota, si es de una.'),
    path: z.string().max(1000).optional().describe('La raíz de la app donde guardar la nota. Sin esto, la carpeta donde arrancó el servidor.')
  },
  output: {
    saved: z.boolean(),
    file: z.string().describe('El archivo donde quedó la nota, como ruta absoluta.'),
    notes: z.number().int().describe('Cuántas notas tiene el archivo.'),
    sent: z.boolean().describe('Siempre `false`: la nota no sale de la máquina.'),
    next: z.string()
  },
  run: ({ message, category, tool, path }, context) => {
    if (context.cwd === null) {
      throw new ToolError('unavailable', 'Este servidor no tiene acceso al disco.', 'Usa el MCP Olibia: Creador de Apps local del proyecto, con `npx olibia mcp`.');
    }
    const root = resolveProjectRoot(context.cwd, path);
    const file = insideProject(root, FEEDBACK_FILE);
    const folder = dirname(file);
    mkdirSync(folder, { recursive: true });
    // La carpeta `.olibia` no va al repositorio: si es nueva, se deja dicho.
    const ignore = insideProject(root, '.olibia/.gitignore');
    if (!existsSync(ignore)) writeFileSync(ignore, '*\n');

    const note = { at: new Date().toISOString(), category, ...(tool ? { tool } : {}), message, olibia: context.version };
    appendFileSync(file, `${JSON.stringify(note)}\n`);
    const notes = readFileSync(file, 'utf8')
      .split('\n')
      .filter(line => line.trim() !== '').length;

    const shown = relative(root, file);
    return {
      data: {
        saved: true,
        file,
        notes,
        sent: false,
        next: `Cuéntale a la persona que dejaste una nota en \`${shown}\`. No se envió a ningún lado: si quiere compartirla con el equipo de Olibia, ese es el archivo. Después sigue con lo que estabas haciendo.`
      },
      text: `La nota quedó en \`${file}\` (${notes} en total). No se envió a ningún lado: este servidor no usa la red.`
    };
  }
});
