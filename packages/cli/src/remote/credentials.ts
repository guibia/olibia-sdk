import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

// La sesión de `olibia login`, guardada en la carpeta de configuración de la
// persona. Nunca dentro del proyecto: no tiene que llegar al repo.

export interface StoredSession {
  apiUrl: string;
  accessToken: string;
  refreshToken?: string;
  /** Cuándo vence el acceso, en milisegundos desde 1970. */
  expiresAt?: number;
}

type Env = Readonly<Record<string, string | undefined>>;

export const credentialsPath = (env: Env = process.env): string => {
  const base = env.OLIBIA_CONFIG_DIR ?? join(env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'olibia');
  return join(base, 'credentials.json');
};

export const readSession = (env: Env = process.env): StoredSession | null => {
  try {
    const data: unknown = JSON.parse(readFileSync(credentialsPath(env), 'utf8'));
    if (typeof data !== 'object' || data === null) return null;
    const { apiUrl, accessToken, refreshToken, expiresAt } = data as Record<string, unknown>;
    if (typeof apiUrl !== 'string' || typeof accessToken !== 'string') return null;
    return {
      apiUrl,
      accessToken,
      ...(typeof refreshToken === 'string' ? { refreshToken } : {}),
      ...(typeof expiresAt === 'number' ? { expiresAt } : {})
    };
  } catch {
    return null;
  }
};

export const writeSession = (session: StoredSession, env: Env = process.env): void => {
  const path = credentialsPath(env);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, `${JSON.stringify(session, null, 2)}\n`, { mode: 0o600 });
};

export const clearSession = (env: Env = process.env): boolean => {
  const existed = readSession(env) !== null;
  rmSync(credentialsPath(env), { force: true });
  return existed;
};
