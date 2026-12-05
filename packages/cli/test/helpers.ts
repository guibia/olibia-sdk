import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../src/index';

const here = dirname(fileURLToPath(import.meta.url));
export const FIXTURES = join(here, 'fixtures');

const created: string[] = [];

/** An empty temporary directory, removed by `cleanupProjects`. */
export const tempDir = (prefix = 'olibia-cli-'): string => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  created.push(dir);
  return dir;
};

/**
 * Copies a fixture project to a temporary directory and installs the stub
 * `olibia` and `react` packages in its `node_modules`.
 */
export const createProject = (fixture = 'basic'): string => {
  const root = tempDir();
  cpSync(join(FIXTURES, fixture), root, { recursive: true });
  installStubs(root);
  return root;
};

export const installStubs = (root: string): void => {
  cpSync(join(FIXTURES, 'stubs', 'olibia'), join(root, 'node_modules', 'olibia'), { recursive: true });
  cpSync(join(FIXTURES, 'stubs', 'react'), join(root, 'node_modules', 'react'), { recursive: true });
};

export const cleanupProjects = (): void => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
};

export const write = (root: string, file: string, content: string): void => {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};

export const read = (root: string, file: string): string => readFileSync(join(root, file), 'utf8');

export const remove = (root: string, file: string): void => rmSync(join(root, file), { recursive: true, force: true });

/** Replaces text in a project file. Fails if the text is not there, so a test never passes by accident. */
export const replaceIn = (root: string, file: string, search: string, replacement: string): void => {
  const content = read(root, file);
  if (!content.includes(search)) throw new Error(`"${search}" is not in ${file}`);
  write(root, file, content.replace(search, replacement));
};

export interface CliRun {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs the `olibia` command in-process and captures what it prints. */
export const runCli = async (
  argv: string[],
  options: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    fetch?: typeof fetch;
    signal?: AbortSignal;
    /** Where the value of a secret is read from. */
    stdin?: NonNullable<Parameters<typeof run>[1]>['stdin'];
    /** Called with everything printed so far, each time the command prints: lets a test react to the output instead of to a timer. */
    onStdout?: (printed: string) => void;
  } = {}
): Promise<CliRun> => {
  let stdout = '';
  let stderr = '';
  const code = await run(argv, {
    cwd: options.cwd ?? tempDir(),
    env: { NO_COLOR: '1', ...options.env },
    stdout: {
      write: (text: string) => {
        stdout += text;
        options.onStdout?.(stdout);
      }
    },
    stderr: { write: (text: string) => void (stderr += text) },
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.stdin ? { stdin: options.stdin } : {}),
    ...(options.signal ? { signal: options.signal } : {})
  });
  return { code, stdout, stderr };
};
