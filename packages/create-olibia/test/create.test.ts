import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const binary = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'create-olibia.js');
const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const run = (args: string[]) => {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'create-olibia-')));
  created.push(cwd);
  const result = spawnSync(process.execPath, [binary, ...args], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { cwd, code: result.status, stdout: result.stdout, stderr: result.stderr };
};

describe('create-olibia', () => {
  it('runs `olibia init` and leaves a project ready to install', () => {
    const { cwd, code, stdout } = run(['cartera', '--name', 'Cartera']);

    expect(code).toBe(0);
    expect(stdout).toContain('La app «Cartera» quedó en cartera.');
    const pkg = JSON.parse(readFileSync(join(cwd, 'cartera', 'package.json'), 'utf8')) as { name: string; devDependencies: Record<string, string> };
    expect(pkg.name).toBe('cartera');
    expect(pkg.devDependencies.olibia).toMatch(/^\^\d+\.\d+\.\d+/);
    expect(existsSync(join(cwd, 'cartera', 'olibia.config.ts'))).toBe(true);
    expect(existsSync(join(cwd, 'cartera', 'AGENTS.md'))).toBe(true);
  });

  it('passes the exit code of `olibia init` along', () => {
    const { code, stderr } = run(['Not A Slug']);

    expect(code).toBe(2);
    expect(stderr).toContain('kebab-case');
  });
});
