import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

// ── Cómo se define una herramienta ──────────────────────────────────────────
//
// Cada herramienta se escribe una sola vez, con su esquema de entrada y de
// salida, y sirve para los dos transportes: el servidor local (stdio) las
// registra todas; el remoto, solo las que no tocan el disco.
//
// Toda salida trae `next`: qué conviene hacer después. Y mientras el agente no
// haya llamado a `learn_olibia_apps`, las demás se lo recuerdan.

/** El paso del ciclo de trabajo al que pertenece una herramienta. */
export type ToolGroup = 'learn' | 'lookup' | 'scaffold' | 'validate' | 'package' | 'feedback';

/** Lo que el servidor recuerda mientras dura una sesión. */
export interface Session {
  /**
   * Si el agente ya llamó a `learn_olibia_apps`. `null` cuando el servidor no
   * lo puede saber: el remoto no guarda nada entre un pedido y el siguiente.
   */
  learned: boolean | null;
  /** Cuántas validaciones seguidas con errores lleva cada proyecto, por su ruta. */
  failedValidations: Map<string, number>;
}

export const createSession = (learned: boolean | null = false): Session => ({ learned, failedValidations: new Map() });

export interface ToolContext {
  session: Session;
  /** La versión del paquete `olibia` con la que corre el servidor. */
  version: string;
  /** La dirección pública del sitio de documentación, sin barra final. `null` si no se conoce. */
  siteUrl: string | null;
  /** La carpeta donde arrancó el servidor. `null` en el remoto, que no toca el disco. */
  cwd: string | null;
  /** Los nombres de las herramientas que este servidor ofrece, en su orden. */
  toolNames: readonly string[];
}

/** Un error que el agente puede resolver: dice qué pasó y qué hacer. */
export class ToolError extends Error {
  readonly code: string;
  readonly next: string;

  constructor(code: string, message: string, next: string) {
    super(message);
    this.name = 'ToolError';
    this.code = code;
    this.next = next;
  }
}

/** Toda salida lleva `next`. El recordatorio lo agrega el registro. */
export type OutputShape = z.ZodRawShape & { next: z.ZodString };

export interface ToolResult<O extends OutputShape> {
  data: z.output<z.ZodObject<O>> & { next: string };
  /**
   * La misma respuesta escrita para leer, en Markdown. Sin esto, el texto es
   * el JSON de `data`.
   */
  text?: string;
}

export interface ToolSpec<I extends z.ZodRawShape, O extends OutputShape> {
  name: string;
  title: string;
  description: string;
  group: ToolGroup;
  /** Lee o escribe en el disco: solo existe en el servidor local. */
  fileSystem: boolean;
  /** No cambia nada del proyecto. */
  readOnly: boolean;
  /** Llamarla dos veces con lo mismo deja todo igual. Por defecto, lo que valga `readOnly`. */
  idempotent?: boolean;
  /** No lleva el recordatorio de `learn_olibia_apps`. */
  skipReminder?: boolean;
  input: I;
  output: O;
  run(args: z.output<z.ZodObject<I>>, context: ToolContext): ToolResult<O> | Promise<ToolResult<O>>;
}

/** Una herramienta ya definida: lo que el servidor necesita para ofrecerla. */
export interface AppsMcpTool {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly group: ToolGroup;
  readonly fileSystem: boolean;
  readonly readOnly: boolean;
  register(server: McpServer, context: ToolContext): void;
}

export const LEARN_TOOL = 'learn_olibia_apps';

const REMINDER_KNOWN =
  'Todavía no llamaste a `learn_olibia_apps` en esta sesión. Llámala antes de escribir código: trae las reglas del SDK, las carpetas y el orden de las herramientas.';
const REMINDER_UNKNOWN =
  'Si todavía no llamaste a `learn_olibia_apps` en esta conversación, llámala antes de escribir código: trae las reglas del SDK, las carpetas y el orden de las herramientas.';

const reminderOf = (session: Session): string | null =>
  session.learned === true ? null : session.learned === false ? REMINDER_KNOWN : REMINDER_UNKNOWN;

const reminderShape = {
  reminder: z.string().optional().describe('Aparece mientras no se haya llamado a `learn_olibia_apps`: pide llamarla primero.')
};

/**
 * Un error va solo como texto: un cliente revisa todo contenido estructurado
 * contra el esquema de salida de la herramienta, también el de un error. El
 * código va adelante, entre comillas invertidas, para poder reconocerlo.
 */
const errorResult = (code: string, message: string, next: string): CallToolResult => ({
  isError: true,
  content: [{ type: 'text', text: `Error \`${code}\`: ${message}\n\nSiguiente paso: ${next}` }]
});

export const defineTool = <I extends z.ZodRawShape, O extends OutputShape>(spec: ToolSpec<I, O>): AppsMcpTool => ({
  name: spec.name,
  title: spec.title,
  description: spec.description,
  group: spec.group,
  fileSystem: spec.fileSystem,
  readOnly: spec.readOnly,
  register(server, context) {
    // El SDK deduce el tipo de los argumentos del esquema. Acá el esquema es
    // genérico, así que se registra por su forma general: el SDK valida los
    // argumentos contra él antes de llamar, y eso es lo que garantiza su tipo.
    const inputSchema: z.ZodRawShape = spec.input;
    const outputSchema: z.ZodRawShape = { ...spec.output, ...reminderShape };
    server.registerTool(
      spec.name,
      {
        title: spec.title,
        description: spec.description,
        inputSchema,
        outputSchema,
        annotations: {
          title: spec.title,
          readOnlyHint: spec.readOnly,
          destructiveHint: false,
          idempotentHint: spec.idempotent ?? spec.readOnly,
          // Ninguna herramienta sale a la red ni toca nada fuera de la máquina.
          openWorldHint: false
        }
      },
      async (args: Record<string, unknown>): Promise<CallToolResult> => {
        // El recordatorio se decide antes de correr: `learn_olibia_apps` cambia la sesión.
        const reminder = spec.skipReminder ? null : reminderOf(context.session);
        try {
          const result = await spec.run(args as z.output<z.ZodObject<I>>, context);
          const data: Record<string, unknown> = { ...result.data, ...(reminder ? { reminder } : {}) };
          const body = result.text === undefined ? JSON.stringify(data, null, 2) : `${result.text}\n\nSiguiente paso: ${result.data.next}`;
          return {
            content: [{ type: 'text', text: reminder && result.text !== undefined ? `> ${reminder}\n\n${body}` : body }],
            structuredContent: data
          };
        } catch (error) {
          if (error instanceof ToolError) return errorResult(error.code, error.message, error.next);
          const detail = error instanceof Error ? error.message : String(error);
          return errorResult(
            'internal',
            `Algo falló dentro del MCP Olibia: Creador de Apps al correr \`${spec.name}\`: ${detail}`,
            context.toolNames.includes('submit_feedback')
              ? 'Vuelve a intentarlo. Si se repite, cuéntaselo a la persona y deja una nota con `submit_feedback`.'
              : 'Vuelve a intentarlo. Si se repite, cuéntaselo a la persona.'
          );
        }
      }
    );
  }
});
