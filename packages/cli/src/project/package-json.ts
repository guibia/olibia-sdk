import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { issueOf, type Issue } from '../issues';
import { isFile } from './paths';

// `package.json` da la versión de la app y, si `olibia.config.ts` no lo dice,
// su slug.

export interface ProjectPackage {
  name: string | null;
  version: string | null;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
}

export const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?$/;
const MAX_VERSION_LENGTH = 40;
const PACKAGE_FILE = 'package.json';

const stringRecord = (value: unknown): Record<string, string> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
};

/** La línea donde aparece una clave de primer nivel en un JSON con sangría. */
const lineOfKey = (text: string, key: string): number | null => {
  const index = text.split('\n').findIndex(line => line.trimStart().startsWith(`"${key}"`));
  return index === -1 ? null : index + 1;
};

export const readProjectPackage = (root: string): { pkg: ProjectPackage | null; issues: Issue[] } => {
  const path = join(root, PACKAGE_FILE);
  if (!isFile(path)) {
    return {
      pkg: null,
      issues: [issueOf('package_json_missing', 'No se encontró `package.json`. ¿Estás en la raíz de una app de Olibia?')]
    };
  }
  const text = readFileSync(path, 'utf8');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { pkg: null, issues: [issueOf('package_json_invalid', '`package.json` no es un JSON válido.', PACKAGE_FILE, 1)] };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { pkg: null, issues: [issueOf('package_json_invalid', '`package.json` tiene que ser un objeto.', PACKAGE_FILE, 1)] };
  }
  const record = data as Record<string, unknown>;
  const issues: Issue[] = [];
  const version = typeof record.version === 'string' ? record.version : null;
  if (version === null) {
    issues.push(
      issueOf('invalid_version', 'Falta `version` en `package.json`. Es la versión de la app, como `1.0.0`.', PACKAGE_FILE, 1)
    );
  } else if (version.length > MAX_VERSION_LENGTH || !SEMVER.test(version)) {
    issues.push(
      issueOf(
        'invalid_version',
        `La versión \`${version}\` de \`package.json\` no es semver. Usa tres números, como \`1.0.0\` o \`1.2.0-beta.1\`.`,
        PACKAGE_FILE,
        lineOfKey(text, 'version')
      )
    );
  }
  return {
    pkg: {
      name: typeof record.name === 'string' ? record.name : null,
      version,
      dependencies: stringRecord(record.dependencies),
      devDependencies: stringRecord(record.devDependencies),
      scripts: stringRecord(record.scripts)
    },
    issues
  };
};

/** El slug que sale del nombre del paquete: `@empresa/cobranza` es `cobranza`. */
export const slugFromPackageName = (name: string | null): string | null => {
  if (!name) return null;
  const last = name.split('/').pop();
  return last && last !== '' ? last : null;
};
