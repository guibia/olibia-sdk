import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ISSUE_CODES, isIssueCode, issueSpecOf } from '@olibia-internal/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import { issueOf } from '../src/issues';
import { walkFiles } from '../src/project/paths';
import { validateProject } from '../src/validate/validate';
import { cleanupProjects, createProject, replaceIn, write } from './helpers';

afterEach(cleanupProjects);

const sources = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

describe('issue codes of the command', () => {
  it('take their severity from the list of the protocol', () => {
    expect(issueOf('react_in_bundle', 'React is inside.')).toEqual({
      code: 'react_in_bundle',
      severity: 'error',
      file: null,
      line: null,
      message: 'React is inside.'
    });
    expect(issueOf('config_unknown_key', 'Ignored.', 'olibia.config.ts', 3)).toMatchObject({ severity: 'warning', file: 'olibia.config.ts', line: 3 });
    expect(issueOf('long_dash', 'A long dash.').severity).toBe(ISSUE_CODES.long_dash.severity);
  });

  it('are all in the list of the protocol', () => {
    // Every code the sources name when they create an issue, or hand to a helper that does.
    const named = new Set<string>();
    for (const file of walkFiles(sources).filter(path => path.endsWith('.ts'))) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/\b(?:issueOf|fail|failureIssues|issuesOfMessages)\(\s*(?:[a-z]+,\s*)?'([a-z_]+)'/gi)) named.add(match[1] ?? '');
      for (const match of text.matchAll(/code: '([a-z_]+)',\s*\n\s*message:/g)) named.add(match[1] ?? '');
    }

    expect(named.size).toBeGreaterThan(50);
    expect([...named].filter(code => !isIssueCode(code))).toEqual([]);
    // The names the upload review used to have for the same checks are gone.
    for (const old of ['react_bundled', 'reserved_tab_id', 'client_too_large', 'slug_length']) expect(named.has(old), old).toBe(false);
  });

  it('report a broken project only with codes and severities of the list', async () => {
    const root = createProject();
    replaceIn(root, 'src/app/extensions/start/extension.tsx', "label: 'Iniciar cobranza'", "label: 'ENVIAR AHORA'");
    replaceIn(root, 'src/app/extensions/history/extension.tsx', "id: 'collection-history'", "id: 'notes'");
    replaceIn(root, 'olibia.config.ts', 'permittedHosts:', 'permitedHosts:');
    write(root, 'src/app/pages/summary/extra.tsx', 'export const Extra = () => <div>{document.title}</div>;\n');

    const { issues } = await validateProject(root);

    expect(issues.map(issue => issue.code)).toEqual(
      expect.arrayContaining(['reserved_record_tab_id', 'config_unknown_key', 'html_element', 'dom_access'])
    );
    for (const issue of issues) {
      expect(isIssueCode(issue.code), issue.code).toBe(true);
      expect(issue.severity, issue.code).toBe(issueSpecOf(issue.code).severity);
    }
  });

  it('give a problem of the manifest schema its own code when it has one', async () => {
    const root = createProject();
    // Two pages cannot share a slug on disk, so the schema is the only place that can say it.
    const { createManifest } = await import('../src/build/manifest');
    const { loadProject, isReady } = await import('../src/project/load');
    const project = await loadProject(root);
    if (!isReady(project)) throw new Error('The fixture is not ready.');
    const [page] = project.discovery.pages;
    if (!page) throw new Error('The fixture has no page.');
    project.discovery.pages.push({ ...page });
    project.config.permittedHosts.fetch.push('http://localhost:3000');
    project.config.name = 'x'.repeat(80);

    const { manifest, issues } = createManifest(project, { sha256: 'a'.repeat(64), bytes: 10 });

    expect(manifest).toBeNull();
    expect(issues.map(issue => issue.code).sort()).toEqual(['duplicate_page_slug', 'invalid_host', 'manifest_invalid']);
    expect(issues.find(issue => issue.code === 'duplicate_page_slug')?.file).toBe('src/app/pages/summary/page.tsx');
  });
});
