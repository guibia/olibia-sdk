import { ISSUE_CODES, type IssueCode, type IssueSeverity } from '@olibia-internal/protocol';

// ── Lo que el CLI encuentra mal en un proyecto ──────────────────────────────
//
// Todo chequeo devuelve problemas con la misma forma. Es la que imprime
// `olibia validate --json` y la que consume el MCP Olibia: Creador de Apps. No
// cambia sin subir la versión mayor.
//
// Los códigos no se inventan acá: salen de la lista única del protocolo
// (`packages/protocol/src/issues.ts`), la misma que usa Olibia al revisar una
// versión subida.

export type { IssueCode } from '@olibia-internal/protocol';

export type Severity = IssueSeverity;

export interface Issue {
  /** Identifica la clase de problema. Sale de la lista del protocolo y es estable entre versiones. */
  code: IssueCode;
  severity: Severity;
  /** Ruta relativa a la raíz del proyecto, con `/`. `null` si no es de un archivo. */
  file: string | null;
  /** Línea, desde 1. `null` si no se conoce. */
  line: number | null;
  /** Qué pasa y cómo se arregla, en una o dos frases. */
  message: string;
}

export interface IssueReport {
  ok: boolean;
  issues: Issue[];
}

/**
 * Un problema. El código tiene que estar en la lista del protocolo, y de ahí
 * sale su severidad: el comando y la revisión de Olibia no pueden discrepar.
 */
export const issueOf = (code: IssueCode, message: string, file: string | null = null, line: number | null = null): Issue => ({
  code,
  severity: ISSUE_CODES[code].severity,
  file,
  line,
  message
});

export const hasErrors = (issues: readonly Issue[]): boolean => issues.some(issue => issue.severity === 'error');

/** Los problemas en un orden estable: por archivo, por línea y por código. */
export const sortIssues = (issues: readonly Issue[]): Issue[] =>
  [...issues].sort((a, b) => {
    const byFile = (a.file ?? '').localeCompare(b.file ?? '');
    if (byFile !== 0) return byFile;
    const byLine = (a.line ?? 0) - (b.line ?? 0);
    return byLine !== 0 ? byLine : a.code.localeCompare(b.code);
  });

/** Sin repetidos: el mismo problema puede salir de dos chequeos. */
export const dedupeIssues = (issues: readonly Issue[]): Issue[] => {
  const seen = new Set<string>();
  return issues.filter(issue => {
    const key = `${issue.code}\n${issue.file ?? ''}\n${issue.line ?? ''}\n${issue.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const reportOf = (issues: readonly Issue[]): IssueReport => {
  const list = sortIssues(dedupeIssues(issues));
  return { ok: !hasErrors(list), issues: list };
};

/** `archivo:línea`, o solo el archivo, o nada. */
export const locationOf = (issue: Pick<Issue, 'file' | 'line'>): string => {
  if (!issue.file) return '';
  return issue.line ? `${issue.file}:${issue.line}` : issue.file;
};

/**
 * Un error que corta un comando con un mensaje para la persona. `exitCode`
 * es el código con el que termina el proceso.
 */
export class CliError extends Error {
  readonly code: string;
  readonly exitCode: number;

  constructor(code: string, message: string, exitCode = 1) {
    super(message);
    this.name = 'CliError';
    this.code = code;
    this.exitCode = exitCode;
  }
}

/** Códigos de salida del comando. */
export const EXIT = {
  ok: 0,
  failed: 1,
  usage: 2,
  /** El servicio de Olibia que el comando necesita todavía no existe o no está configurado. */
  unavailable: 3,
  /** La versión se subió, pero sus chequeos no terminaron en el tiempo que `--wait` espera. */
  pending: 4
} as const;
