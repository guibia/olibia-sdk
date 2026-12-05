import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { hasErrors } from './issues';
import { loadProject } from './project/load';
import { readProjectPackage } from './project/package-json';
import { APP_DIR, CONFIG_FILE, isDirectory, isFile } from './project/paths';
import { cliVersion, resolveProjectSdk } from './project/sdk-info';

// ── `olibia doctor` ─────────────────────────────────────────────────────────
//
// Revisa el entorno y la forma del proyecto, y los errores más comunes: una
// versión vieja de Node, React como dependencia, un `tsconfig` que no sirve
// para JSX, secretos que pueden terminar en el repo.

export type DoctorStatus = 'ok' | 'warning' | 'error';

export interface DoctorCheck {
  key: string;
  status: DoctorStatus;
  title: string;
  /** Qué hacer, cuando no está bien. */
  detail?: string;
}

export interface DoctorReport {
  ok: boolean;
  checks: DoctorCheck[];
}

export const MIN_NODE = { major: 20, minor: 19 } as const;

const count = (value: number, one: string, many: string): string => `${value} ${value === 1 ? one : many}`;

const parseVersion = (version: string): { major: number; minor: number } => {
  const [major = '0', minor = '0'] = version.replace(/^[^0-9]*/, '').split('.');
  return { major: Number(major) || 0, minor: Number(minor) || 0 };
};

const readJson = (path: string): Record<string, unknown> | null => {
  try {
    const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

const nodeCheck = (nodeVersion: string): DoctorCheck => {
  const { major, minor } = parseVersion(nodeVersion);
  const ok = major > MIN_NODE.major || (major === MIN_NODE.major && minor >= MIN_NODE.minor);
  return ok
    ? { key: 'node', status: 'ok', title: `Node ${nodeVersion}` }
    : {
        key: 'node',
        status: 'error',
        title: `Node ${nodeVersion}`,
        detail: `Hace falta Node ${MIN_NODE.major}.${MIN_NODE.minor} o más nuevo.`
      };
};

const shapeCheck = (root: string): DoctorCheck => {
  const missing = [
    isFile(join(root, 'package.json')) ? null : 'package.json',
    isFile(join(root, CONFIG_FILE)) ? null : CONFIG_FILE,
    isDirectory(join(root, APP_DIR)) ? null : `${APP_DIR}/`
  ].filter((item): item is string => item !== null);
  return missing.length === 0
    ? { key: 'project', status: 'ok', title: 'El proyecto tiene la forma de una app de Olibia' }
    : {
        key: 'project',
        status: 'error',
        title: 'Esta carpeta no parece una app de Olibia',
        detail: `Falta: ${missing.join(', ')}. Una app nueva se crea con \`npm create olibia@latest <slug>\`.`
      };
};

const sdkCheck = (root: string): DoctorCheck => {
  const dir = resolveProjectSdk(root);
  if (!dir) {
    return {
      key: 'sdk',
      status: 'error',
      title: 'El paquete `olibia` no está instalado',
      detail: 'Corre `npm install` en la raíz del proyecto.'
    };
  }
  const installed = readJson(join(dir, 'package.json'))?.version;
  const version = typeof installed === 'string' ? installed : '?';
  const mine = cliVersion();
  if (version !== mine) {
    return {
      key: 'sdk',
      status: 'warning',
      title: `olibia ${version} en el proyecto, y este comando es ${mine}`,
      detail: 'Usa el comando del proyecto (`npx olibia ...` o los scripts de `package.json`) para que coincidan.'
    };
  }
  return { key: 'sdk', status: 'ok', title: `olibia ${version}` };
};

const typescriptCheck = (root: string): DoctorCheck => {
  try {
    const path = createRequire(join(root, 'package.json')).resolve('typescript/package.json');
    const version = readJson(path)?.version;
    const text = typeof version === 'string' ? version : '?';
    return parseVersion(text).major >= 5
      ? { key: 'typescript', status: 'ok', title: `TypeScript ${text}` }
      : { key: 'typescript', status: 'warning', title: `TypeScript ${text}`, detail: 'El SDK se prueba con TypeScript 5. Actualízalo con `npm install --save-dev typescript@latest`.' };
  } catch {
    return {
      key: 'typescript',
      status: 'error',
      title: 'TypeScript no está instalado en el proyecto',
      detail: 'Instálalo con `npm install --save-dev typescript`.'
    };
  }
};

const dependencyChecks = (root: string): DoctorCheck[] => {
  const { pkg } = readProjectPackage(root);
  if (!pkg) return [];
  const checks: DoctorCheck[] = [];
  const bundled = ['react', 'react-dom'].filter(name => name in pkg.dependencies);
  if (bundled.length > 0) {
    checks.push({
      key: 'react_dependency',
      status: 'warning',
      title: `\`${bundled.join('` y `')}\` en las dependencias`,
      detail: 'React lo pone Olibia y la app no tiene DOM. Quítalo de `dependencies`: para los tipos alcanza con `@types/react` en `devDependencies`.'
    });
  }
  if (!('@types/react' in pkg.devDependencies) && !('@types/react' in pkg.dependencies)) {
    checks.push({
      key: 'types_react',
      status: 'warning',
      title: 'Falta `@types/react`',
      detail: 'Sin los tipos de React, el JSX no compila. Instálalos con `npm install --save-dev @types/react`.'
    });
  }
  return checks;
};

const tsconfigCheck = (root: string): DoctorCheck => {
  const path = join(root, 'tsconfig.json');
  if (!isFile(path)) {
    return { key: 'tsconfig', status: 'error', title: 'Falta `tsconfig.json`', detail: 'Sin él, `olibia validate` no puede revisar los tipos.' };
  }
  // El archivo puede traer comentarios: se miran las opciones por su texto.
  const text = readFileSync(path, 'utf8');
  const problems: string[] = [];
  if (!/"jsx"\s*:\s*"react-jsx"/.test(text)) problems.push('`"jsx": "react-jsx"`');
  if (!/"strict"\s*:\s*true/.test(text)) problems.push('`"strict": true`');
  if (!/"moduleResolution"\s*:\s*"(bundler|Bundler)"/.test(text)) problems.push('`"moduleResolution": "bundler"`');
  return problems.length === 0
    ? { key: 'tsconfig', status: 'ok', title: '`tsconfig.json` listo para JSX y tipos estrictos' }
    : {
        key: 'tsconfig',
        status: 'warning',
        title: '`tsconfig.json` no tiene las opciones de la plantilla',
        detail: `Revisa en \`compilerOptions\`: ${problems.join(', ')}. Si extiende de otro archivo, puede estar bien.`
      };
};

const gitignoreCheck = (root: string): DoctorCheck => {
  const path = join(root, '.gitignore');
  const lines = isFile(path)
    ? readFileSync(path, 'utf8')
        .split('\n')
        .map(line => line.trim().replace(/^\//, '').replace(/\/$/, ''))
    : [];
  const ignores = (...names: string[]): boolean => names.some(name => lines.includes(name));
  const missing = [
    ignores('.env.local', '.env*', '.env.*', '*.local') ? null : '`.env.local` (tus secretos de desarrollo)',
    ignores('node_modules') ? null : '`node_modules`',
    ignores('dist', '*.olibia') ? null : '`dist` (los paquetes `.olibia`)'
  ].filter((item): item is string => item !== null);
  return missing.length === 0
    ? { key: 'gitignore', status: 'ok', title: '`.gitignore` deja afuera secretos y archivos generados' }
    : {
        key: 'gitignore',
        status: 'warning',
        title: '`.gitignore` deja pasar archivos que no van al repo',
        detail: `Agrega: ${missing.join(', ')}.`
      };
};

const conventionsCheck = async (root: string): Promise<DoctorCheck> => {
  try {
    const project = await loadProject(root);
    const errors = project.issues.filter(issue => issue.severity === 'error');
    if (!hasErrors(project.issues)) {
      const { extensions, pages, serverFunctions } = project.discovery;
      return {
        key: 'conventions',
        status: 'ok',
        title: `Carpetas en orden: ${count(extensions.length, 'extensión', 'extensiones')}, ${count(pages.length, 'página', 'páginas')}, ${count(serverFunctions.length, 'función de servidor', 'funciones de servidor')}`
      };
    }
    const [first] = errors;
    return {
      key: 'conventions',
      status: 'error',
      title: `${errors.length === 1 ? 'Hay un problema' : `Hay ${errors.length} problemas`} en la configuración o en las carpetas`,
      detail: `${first ? `${first.message} ` : ''}El detalle completo sale con \`olibia validate\`.`
    };
  } catch (error) {
    return {
      key: 'conventions',
      status: 'error',
      title: 'No se pudo leer el proyecto',
      detail: error instanceof Error ? error.message : String(error)
    };
  }
};

export const runDoctor = async (rootDir: string, nodeVersion: string = process.versions.node): Promise<DoctorReport> => {
  const root = resolve(rootDir);
  const checks: DoctorCheck[] = [nodeCheck(nodeVersion)];
  const shape = shapeCheck(root);
  checks.push(shape);
  if (shape.status === 'ok') {
    checks.push(sdkCheck(root), typescriptCheck(root), ...dependencyChecks(root), tsconfigCheck(root), gitignoreCheck(root));
    const typescript = checks.find(check => check.key === 'typescript');
    if (typescript?.status !== 'error') checks.push(await conventionsCheck(root));
  }
  return { ok: checks.every(check => check.status !== 'error'), checks };
};
