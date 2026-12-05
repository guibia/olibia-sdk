import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COMPONENT_SAMPLES } from '../src/content/component-samples';
import { KNOWN_FIX_CODES, suggestFix } from '../src/content/fixes';
import { PLACES, PLACE_KINDS } from '../src/content/places';
import { TOOL_GUIDE } from '../src/content/tool-guide';
import {
  getActions,
  getApiIndex,
  getApiOperations,
  getApiSchemas,
  getCatalogComponents,
  getCatalogIndex,
  getDataMeta,
  getDocPages,
  getExtensionFacts,
  getExtensionKinds
} from '../src/data';
import { LOCAL_TOOLS } from '../src/index';
import { createSearchIndex, normalize, snippetOf, tokenize } from '../src/lib/search';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const generated = join(root, 'src', 'data', 'generated');

describe('the generated data', () => {
  it('is in sync with its sources', () => {
    // The script exits with 1 when a generated module is out of date. Regenerate with `gen:data`.
    execFileSync(process.execPath, [join(root, 'scripts', 'gen-data.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('has every kind of data', () => {
    const meta = getDataMeta();

    expect(getDocPages()).toHaveLength(meta.counts.pages);
    expect(getCatalogComponents()).toHaveLength(meta.counts.components);
    expect(getApiOperations()).toHaveLength(meta.counts.operations);
    expect(getApiSchemas().size).toBe(meta.counts.schemas);
    expect(getActions()).toHaveLength(meta.counts.actions);
    expect(getExtensionKinds()).toHaveLength(meta.counts.places);
    expect(meta.counts.pages).toBeGreaterThan(40);
    expect(meta.counts.components).toBeGreaterThan(25);
    expect(meta.counts.operations).toBeGreaterThan(300);
    expect(meta.counts.actions).toBeGreaterThan(3);
    expect(meta.sdkVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(getCatalogIndex().hash).toBe(meta.sources.catalog.sha256);
  });

  it('never carries a ticket code, an internal key of the contract or a long dash', () => {
    for (const file of readdirSync(generated)) {
      const content = readFileSync(join(generated, file), 'utf8');
      expect(content, file).not.toMatch(/\bBE-[A-Z]+-\d+/);
      expect(content, file).not.toMatch(/\bACQ-\d+/);
      expect(content, file).not.toMatch(/x-ticket|x-internal-notes/);
      expect(content, file).not.toMatch(/[\u2014\u2013]/);
    }
  });

  it('gives every page a title, a description and a section', () => {
    const pages = getDocPages();
    const paths = pages.map(page => page.path);

    expect(new Set(paths).size).toBe(paths.length);
    for (const page of pages) {
      expect(page.title, page.path).not.toBe('');
      expect(page.description, page.path).not.toBe('');
      expect(page.section, page.path).not.toBe('');
      // Nothing of MDX is left outside the code samples: no piece of the site on a line of its own.
      const prose = page.markdown.replace(/^```[\s\S]*?^```[ \t]*$/gm, '');
      expect(prose, page.path).not.toMatch(/^[ \t]*<\/?[A-Z][A-Za-z0-9]*\b[^>]*>[ \t]*$/m);
      expect(prose, page.path).not.toMatch(/^---$/m);
    }
    expect(paths).toEqual(expect.arrayContaining(['start-guide/ways-to-build', 'no-code/custom-actions', 'api/actions', 'api/reference/records']));
  });

  it('resolves every shared parameter and error of the API index', () => {
    const { sharedParams, sharedErrors, tags } = getApiIndex();
    const slugs = new Set(tags.map(tag => tag.slug));

    for (const operation of getApiOperations()) {
      expect(slugs.has(operation.tag), operation.id).toBe(true);
      for (const item of operation.params) if (typeof item === 'number') expect(sharedParams[item], operation.id).toBeDefined();
      for (const item of operation.errors) if (typeof item === 'number') expect(sharedErrors[item], operation.id).toBeDefined();
    }
  });

  it('points every schema reference of the API to a schema that exists', () => {
    const schemas = getApiSchemas();
    const missing = new Set<string>();
    const visit = (value: unknown): void => {
      if (Array.isArray(value)) return value.forEach(visit);
      if (typeof value !== 'object' || value === null) return;
      for (const [key, child] of Object.entries(value)) {
        if (key === '$ref' && typeof child === 'string') {
          const name = child.replace('#/components/schemas/', '');
          if (!schemas.has(name)) missing.add(child);
        } else visit(child);
      }
    };
    for (const schema of schemas.values()) visit(schema);
    for (const operation of getApiOperations()) visit([operation.body?.schema, operation.responses.map(response => response.schema)]);

    expect([...missing]).toEqual([]);
  });
});

describe('the content written by hand', () => {
  it('has a sample for every component of the catalog, and no sample without a component', () => {
    const types = getCatalogComponents().map(component => component.type);

    expect(Object.keys(COMPONENT_SAMPLES).sort()).toEqual([...types].sort());
    for (const [type, sample] of Object.entries(COMPONENT_SAMPLES)) {
      expect(sample, type).toContain("from 'olibia/client'");
      expect(sample, type).not.toMatch(/<(div|span|p|button|table)[\s>]/);
    }
  });

  it('describes every place the command can add, with a page that exists', () => {
    const kinds = getExtensionKinds().map(kind => kind.kind);
    const paths = new Set(getDocPages().map(page => page.path));

    expect([...PLACE_KINDS]).toEqual(kinds);
    expect(PLACES.map(place => place.kind)).toEqual(kinds);
    for (const place of PLACES) expect(paths.has(place.docPath), place.docPath).toBe(true);
    expect(getExtensionFacts().reservedRecordTabIds).toContain('overview');
  });

  it('lists in its guide exactly the tools the local server offers, in the same order', () => {
    expect(TOOL_GUIDE.map(entry => entry.name)).toEqual(LOCAL_TOOLS.map(tool => tool.name));
    for (const entry of TOOL_GUIDE) {
      expect(LOCAL_TOOLS.find(tool => tool.name === entry.name)?.group, entry.name).toBe(entry.group);
    }
  });

  it('documents every tool in the README', () => {
    const readme = readFileSync(join(root, 'README.md'), 'utf8');

    for (const tool of LOCAL_TOOLS) expect(readme, tool.name).toContain(`\`${tool.name}\``);
  });

  it('writes its texts with the short dash only', () => {
    for (const tool of LOCAL_TOOLS) expect(`${tool.title} ${tool.description}`, tool.name).not.toMatch(/[\u2014\u2013]/);
  });

  it('suggests a fix for the issue codes of the command', () => {
    expect(KNOWN_FIX_CODES.length).toBeGreaterThan(50);
    expect(suggestFix({ code: 'html_element', file: 'src/a.tsx', message: '' })).toContain('list_components');
    expect(suggestFix({ code: 'never_seen', file: null, message: '' })).toBeUndefined();
    expect(suggestFix({ code: 'type_error', file: 'src/lib/a.server.ts', message: "TS2304: Cannot find name 'fetch'." })).toContain("from 'olibia/server'");
    expect(suggestFix({ code: 'type_error', file: 'src/app/pages/a/page.tsx', message: "TS2304: Cannot find name 'fetch'." })).toContain('olibia/client');
    expect(suggestFix({ code: 'type_error', file: 'src/a.tsx', message: `TS2305: Module '"olibia/client"' has no exported member 'Card'.` })).toContain('list_components');
  });
});

describe('the search', () => {
  it('ignores accents, case and plurals', () => {
    expect(normalize('Acción')).toBe('accion');
    expect(tokenize('queryRecords de un Objeto')).toEqual(['query', 'records', 'objeto']);

    const index = createSearchIndex([
      { item: 'actions', fields: [{ text: 'Acciones personalizadas', weight: 5 }] },
      { item: 'tables', fields: [{ text: 'Tablas de relación', weight: 5 }] }
    ]);

    expect(index.search('accion personalizada', 5).map(hit => hit.item)).toEqual(['actions']);
    expect(index.search('RELACIÓN', 5).map(hit => hit.item)).toEqual(['tables']);
    expect(index.search('webview', 5)).toEqual([]);
  });

  it('picks the paragraph that answers, with the heading it is under', () => {
    const markdown = ['## Resumen', 'Una acción hace algo sobre el registro.', '## Acceso', 'Quien gestiona el objeto elige quién puede ejecutar la acción.', '```ts\nconst acceso = 1;\n```'].join('\n\n');

    expect(snippetOf(markdown, 'quién puede ejecutar')).toEqual({ heading: 'Acceso', text: 'Quien gestiona el objeto elige quién puede ejecutar la acción.' });
    expect(snippetOf(markdown, 'webview')).toBeNull();
  });
});
