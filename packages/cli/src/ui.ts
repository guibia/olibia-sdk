import { locationOf, type Issue } from './issues';

// ── Lo que el CLI escribe en la terminal ────────────────────────────────────
//
// Texto llano y en español. Color solo si la terminal lo muestra y nadie pidió
// lo contrario (`NO_COLOR`). Nada de esto se usa con `--json`.

export interface WritableLike {
  write(text: string): unknown;
  isTTY?: boolean;
  columns?: number;
}

export interface Output {
  /** Escribe una línea en la salida estándar. */
  line(text?: string): void;
  /** Escribe una línea en la salida de errores. */
  error(text?: string): void;
  /** Escribe tal cual, sin salto de línea. Para JSON. */
  raw(text: string): void;
  /** Escribe tal cual en la salida de errores. Para una pregunta: no ensucia lo que se redirige. */
  ask(text: string): void;
  readonly isTTY: boolean;
  readonly paint: Paint;
}

export interface Paint {
  bold(text: string): string;
  dim(text: string): string;
  red(text: string): string;
  green(text: string): string;
  yellow(text: string): string;
  cyan(text: string): string;
  /** El acento de Olibia. */
  brand(text: string): string;
}

const wrap = (open: string, close: string, enabled: boolean) => (text: string): string =>
  enabled ? `\u001b[${open}m${text}\u001b[${close}m` : text;

export const createPaint = (enabled: boolean): Paint => ({
  bold: wrap('1', '22', enabled),
  dim: wrap('2', '22', enabled),
  red: wrap('31', '39', enabled),
  green: wrap('32', '39', enabled),
  yellow: wrap('33', '39', enabled),
  cyan: wrap('36', '39', enabled),
  brand: wrap('38;5;141', '39', enabled)
});

export const supportsColor = (stream: WritableLike, env: Readonly<Record<string, string | undefined>>): boolean => {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false;
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== '0') return true;
  return stream.isTTY === true && env.TERM !== 'dumb';
};

export const createOutput = (
  stdout: WritableLike,
  stderr: WritableLike,
  env: Readonly<Record<string, string | undefined>>
): Output => ({
  line: (text = '') => void stdout.write(`${text}\n`),
  error: (text = '') => void stderr.write(`${text}\n`),
  raw: text => void stdout.write(text),
  ask: text => void stderr.write(text),
  isTTY: stdout.isTTY === true,
  paint: createPaint(supportsColor(stdout, env))
});

/**
 * El saludo de `olibia init` y de `create-olibia`: cuatro bloques en rombo,
 * como el isotipo de Olibia. Solo en una terminal de verdad.
 */
export const banner = (output: Output, tagline: string): void => {
  if (!output.isTTY) return;
  const { brand, bold, dim } = output.paint;
  output.line();
  output.line(`      ${brand('◆')}`);
  output.line(`    ${brand('◆')}   ${brand('◆')}    ${bold('olibia')}`);
  output.line(`      ${brand('◆')}      ${dim(tagline)}`);
  output.line();
};

export const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

const SEVERITY_LABEL = { error: 'error', warning: 'aviso' } as const;

/** Los problemas agrupados por archivo, con su línea, su mensaje y su código. */
export const printIssues = (output: Output, issues: readonly Issue[], write: (text?: string) => void = output.line): void => {
  const { paint } = output;
  let lastLocation: string | null = null;
  for (const issue of issues) {
    const location = locationOf(issue) || 'Proyecto';
    if (location !== lastLocation) {
      write();
      write(`  ${paint.bold(location)}`);
      lastLocation = location;
    }
    const label = issue.severity === 'error' ? paint.red(SEVERITY_LABEL.error) : paint.yellow(SEVERITY_LABEL.warning);
    const [first = '', ...rest] = issue.message.split('\n');
    write(`    ${label}  ${first} ${paint.dim(`(${issue.code})`)}`);
    for (const line of rest) write(`           ${line}`);
  }
};

/** «2 errores y 1 aviso». */
export const summarizeIssues = (issues: readonly Issue[]): string => {
  const errors = issues.filter(issue => issue.severity === 'error').length;
  const warnings = issues.length - errors;
  const parts: string[] = [];
  if (errors > 0) parts.push(plural(errors, 'error', 'errores'));
  if (warnings > 0) parts.push(plural(warnings, 'aviso', 'avisos'));
  return parts.join(' y ');
};

export const formatDuration = (ms: number): string => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

export const clock = (date: Date = new Date()): string =>
  [date.getHours(), date.getMinutes(), date.getSeconds()].map(part => String(part).padStart(2, '0')).join(':');

/** Una tabla simple: columnas alineadas con espacios. */
export const table = (rows: readonly (readonly string[])[], indent = '  '): string[] => {
  const widths: number[] = [];
  for (const row of rows) {
    row.forEach((cell, index) => {
      widths[index] = Math.max(widths[index] ?? 0, cell.length);
    });
  }
  return rows.map(row => `${indent}${row.map((cell, index) => cell.padEnd(widths[index] ?? 0)).join('  ')}`.trimEnd());
};
