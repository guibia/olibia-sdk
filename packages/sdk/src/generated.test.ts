import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LIMITS } from '@olibia-internal/protocol';
import { CATALOG_HASH, NODE_SPECS } from '@olibia-internal/runtime';
import { SDK_INFO } from './index';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

const run = (script: string, args: string[], cwd: string): { code: number; output: string } => {
  try {
    return { code: 0, output: execFileSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }) };
  } catch (error) {
    const failed = error as { status?: number; stdout?: string; stderr?: string };
    return { code: failed.status ?? 1, output: `${failed.stdout ?? ''}${failed.stderr ?? ''}` };
  }
};

interface ComponentEntry {
  name: string;
  type: string;
  source: 'catalog' | 'sdk';
  events: string[];
  textProp: string | null;
  props: { properties: Record<string, unknown>; additionalProperties: boolean };
}

interface ComponentsFile {
  catalog: { sha256: string; schemaVersion: number };
  slotNodeType: string;
  limits: Record<string, number>;
  icons: string[];
  exports: Record<string, { type: string }>;
  components: ComponentEntry[];
}

const components = JSON.parse(readFileSync(new URL('../components.json', import.meta.url), 'utf8')) as ComponentsFile;

describe('generated components', () => {
  it('are up to date with the catalog', () => {
    const result = run('scripts/generate-components.mjs', ['--check'], packageRoot);

    // If this fails: corepack pnpm --filter olibia generate
    expect(result.output).toContain('al día');
    expect(result.code).toBe(0);
  });

  it('come from the catalog copy whose hash is recorded', () => {
    const result = run('scripts/sync-catalog.mjs', ['--check'], repoRoot);
    const recorded = JSON.parse(readFileSync(new URL('../../../catalog/catalog-hash.json', import.meta.url), 'utf8')) as {
      sha256: string;
      components: number;
    };

    expect(result.code).toBe(0);
    expect(recorded.sha256).toBe(CATALOG_HASH);
    expect(components.catalog.sha256).toBe(CATALOG_HASH);
    expect(SDK_INFO.catalog).toBe(CATALOG_HASH);
    expect(components.components.filter(component => component.source === 'catalog')).toHaveLength(recorded.components);
  });

  it('describe every node type the runtime can build', () => {
    expect(components.components.map(component => component.type).sort()).toEqual(Object.keys(NODE_SPECS).sort());
    expect(components.slotNodeType).toBe('#slot');
    for (const component of components.components) {
      const spec = NODE_SPECS[component.type as keyof typeof NODE_SPECS];
      expect(spec.component).toBe(component.name);
      expect([...spec.events]).toEqual(component.events);
      expect(spec.textProp).toBe(component.textProp);
      expect(component.props.additionalProperties).toBe(false);
    }
  });

  it('publish the limits of the protocol, the ones that bind an app built with the SDK', () => {
    expect(components.limits).toEqual({ ...LIMITS });
    expect(components.limits.nodesPerRoot).toBe(LIMITS.nodesPerRoot);
    expect(components.limits.treeDepth).toBe(LIMITS.treeDepth);
    // The catalog carries the limits of the apps the assistant builds in JSON: those are not these.
    expect(components.limits).not.toHaveProperty('nodes');
    expect(components.limits).not.toHaveProperty('depth');
  });

  it('send data components a query or literal data, never a query id', () => {
    const propsOf = (type: string) => Object.keys(components.components.find(component => component.type === type)?.props.properties ?? {});

    expect(propsOf('table')).toEqual(expect.arrayContaining(['query', 'rows', 'columns']));
    expect(propsOf('list')).toEqual(expect.arrayContaining(['query', 'rows', 'title']));
    expect(propsOf('chart')).toEqual(expect.arrayContaining(['query', 'points', 'kind']));
    expect(propsOf('field')).toEqual(expect.arrayContaining(['key', 'assign', 'error']));
  });

  it('point every shortcut at a node type that exists', () => {
    const types = new Set(components.components.map(component => component.type));

    for (const target of Object.values(components.exports)) expect(types.has(target.type)).toBe(true);
    expect(components.icons.length).toBeGreaterThan(100);
  });
});
