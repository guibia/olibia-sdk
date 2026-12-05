import { randomInt, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORK_DIR } from '../project/paths';

// ── El código de emparejamiento ─────────────────────────────────────────────
//
// Va en la ruta de cada dirección del servidor de desarrollo: sin él, nada
// responde. Se guarda en `.olibia/dev.json` para que reiniciar `olibia dev` no
// obligue a volver a emparejar.

/** Sin `i`, `l`, `o`, `0` ni `1`: se dicta y se copia sin dudas. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const GROUPS = 4;
const GROUP_LENGTH = 4;
const CODE_PATTERN = /^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/;
const STATE_FILE = 'dev.json';

export const createPairingCode = (): string =>
  Array.from({ length: GROUPS }, () =>
    Array.from({ length: GROUP_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  ).join('-');

export const isPairingCode = (value: unknown): value is string => typeof value === 'string' && CODE_PATTERN.test(value);

const normalize = (code: string): string => code.toLowerCase().replaceAll('-', '');

/** Compara dos códigos sin dar pistas por el tiempo que tarda. */
export const samePairingCode = (received: string, expected: string): boolean => {
  const a = Buffer.from(normalize(received));
  const b = Buffer.from(normalize(expected));
  return a.length === b.length && timingSafeEqual(a, b);
};

interface DevState {
  code?: unknown;
  port?: unknown;
}

const readState = (root: string): DevState => {
  try {
    const data: unknown = JSON.parse(readFileSync(join(root, WORK_DIR, STATE_FILE), 'utf8'));
    return typeof data === 'object' && data !== null ? (data as DevState) : {};
  } catch {
    return {};
  }
};

/** El código del proyecto: el guardado, o uno nuevo. */
export const loadPairingCode = (root: string): string => {
  const { code } = readState(root);
  return isPairingCode(code) ? code : createPairingCode();
};

/** El último puerto que usó `olibia dev` en este proyecto, si lo hay. */
export const lastDevPort = (root: string): number | null => {
  const { port } = readState(root);
  return typeof port === 'number' && Number.isInteger(port) && port > 0 && port < 65536 ? port : null;
};

export const saveDevState = (root: string, state: { code: string; port: number }): void => {
  try {
    const dir = join(root, WORK_DIR);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '.gitignore'), '*\n');
    writeFileSync(join(dir, STATE_FILE), `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  } catch {
    // Sin permiso de escritura, el código vale solo para esta corrida.
  }
};
