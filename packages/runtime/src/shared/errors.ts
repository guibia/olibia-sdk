import type { ErrorCode } from '@olibia-internal/protocol';

// Los errores que ve el código de una app. Del puente solo cruza un código:
// nunca el texto crudo del backend.

const MESSAGES: Record<ErrorCode, string> = {
  invalid: 'El pedido no es válido.',
  forbidden: 'Quien mira no tiene permiso para esto.',
  scope_missing: 'La app no declaró el alcance que necesita en olibia.config.ts.',
  host_not_permitted: 'El destino no está entre los hosts permitidos de olibia.config.ts.',
  not_found: 'No existe.',
  timeout: 'Olibia no respondió a tiempo.',
  cancelled: 'Se canceló.',
  rate_limited: 'Demasiados pedidos seguidos.',
  unavailable: 'Todavía no está disponible.',
  server_functions_unavailable:
    'Las funciones de servidor todavía no están disponibles en una app subida. Con `olibia dev` corren en tu máquina.',
  internal: 'Algo falló.'
};

/** Marca que sobrevive a tener dos copias del SDK cargadas (la del runtime y la del paquete). */
const BRAND = Symbol.for('olibia.error');

/** Un error del SDK. `code` dice qué pasó; es lo único que cruza el puente. */
export class OlibiaError extends Error {
  readonly code: ErrorCode;
  readonly [BRAND] = true;

  constructor(code: ErrorCode, message?: string) {
    super(message ?? MESSAGES[code]);
    this.name = 'OlibiaError';
    this.code = code;
  }
}

/** Lo que se pidió existe en el SDK, pero Olibia todavía no lo tiene (`unavailable`). */
export class UnavailableError extends OlibiaError {
  constructor(message?: string) {
    super('unavailable', message);
    this.name = 'UnavailableError';
  }
}

/** Una función de servidor llamada donde todavía no corren (`server_functions_unavailable`). */
export class ServerFunctionsUnavailableError extends OlibiaError {
  constructor(message?: string) {
    super('server_functions_unavailable', message);
    this.name = 'ServerFunctionsUnavailableError';
  }
}

/** El error que corresponde a un código del puente. */
export const errorOf = (code: ErrorCode, message?: string): OlibiaError => {
  if (code === 'unavailable') return new UnavailableError(message);
  if (code === 'server_functions_unavailable') return new ServerFunctionsUnavailableError(message);
  return new OlibiaError(code, message);
};

/** Si un valor es un error del SDK, venga de la copia que venga. */
export const isOlibiaError = (value: unknown): value is OlibiaError =>
  typeof value === 'object' && value !== null && (value as { [BRAND]?: unknown })[BRAND] === true;

/** El código de un error cualquiera: el suyo si es del SDK, `internal` si no. */
export const codeOf = (error: unknown): ErrorCode => (isOlibiaError(error) ? error.code : 'internal');

/** El texto de un error cualquiera, recortado para que quepa en un mensaje. */
export const messageOf = (error: unknown, max = 500): string => {
  const text = error instanceof Error ? error.message : typeof error === 'string' ? error : String(error);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};
