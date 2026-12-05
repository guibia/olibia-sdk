import { describe, expect, it } from 'vitest';
import {
  CHECK_KEYS,
  ISSUE_CODES,
  ISSUE_CODE_LIST,
  isIssueCode,
  issueCodesOf,
  issueSpecOf,
  manifestIssueCodeOf,
  type IssueCode
} from './issues';
import { parseManifest } from './manifest';

const validManifest = () => ({
  manifestVersion: 1,
  slug: 'cobranza',
  name: 'Cobranza',
  version: '1.0.0',
  sdk: { version: '0.1.0', runtime: 1, protocol: 1, catalog: 'abc' },
  scopes: ['records:read'],
  permittedHosts: { fetch: [] as string[], images: [], links: [] },
  connections: [],
  extensions: [{ type: 'command', id: 'open', label: 'Abrir' }] as Record<string, unknown>[],
  pages: [{ slug: 'resumen', name: 'Resumen' }],
  settings: null,
  server: null,
  bundle: { file: 'client.js', sha256: 'a'.repeat(64), bytes: 10 }
});

const codesOf = (manifest: unknown): string[] => {
  const result = parseManifest(manifest);
  return result.ok ? [] : result.issues.map(issue => issue.code);
};

describe('issue codes', () => {
  it('are snake_case, described in one line and tied to a check of the publication lifecycle', () => {
    expect(ISSUE_CODE_LIST.length).toBeGreaterThan(60);
    for (const code of ISSUE_CODE_LIST) {
      const spec = issueSpecOf(code);
      expect(code, code).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);
      expect(CHECK_KEYS, code).toContain(spec.check);
      expect(['error', 'warning'], code).toContain(spec.severity);
      expect(spec.description, code).toMatch(/^[A-ZÁÉÍÓÚÑ`].*\.$/u);
      expect(spec.description, code).not.toMatch(/\n|[\u2014\u2013]/);
    }
  });

  it('are listed by check, in the order the checks run', () => {
    const order = ISSUE_CODE_LIST.map(code => CHECK_KEYS.indexOf(ISSUE_CODES[code].check));

    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const check of CHECK_KEYS) expect(issueCodesOf(check).length, check).toBeGreaterThan(0);
    expect(CHECK_KEYS.flatMap(issueCodesOf)).toEqual(ISSUE_CODE_LIST);
  });

  it('only warn about design rules, an ignored option and a compiler warning', () => {
    const warnings = ISSUE_CODE_LIST.filter(code => ISSUE_CODES[code].severity === 'warning');

    expect(warnings).toEqual([
      'config_unknown_key',
      'type_warning',
      'internal_name_visible',
      'long_dash',
      'all_caps_label',
      'vague_action_label'
    ]);
    expect(issueCodesOf('design_rules').every(code => ISSUE_CODES[code].severity === 'warning')).toBe(true);
  });

  it('use one name for what the command and the upload review both check', () => {
    const shared: IssueCode[] = [
      'react_in_bundle',
      'reserved_record_tab_id',
      'bundle_too_large',
      'invalid_slug',
      'eval_used',
      'function_constructor_used',
      'manifest_too_large',
      'package_too_large',
      'too_many_surfaces'
    ];

    for (const code of shared) expect(isIssueCode(code)).toBe(true);
    // The names the upload review used before the list existed.
    for (const old of ['react_bundled', 'reserved_tab_id', 'client_too_large', 'slug_length']) {
      expect(isIssueCode(old), old).toBe(false);
    }
    expect(isIssueCode('toString')).toBe(false);
    expect(isIssueCode(42)).toBe(false);
  });

  it('gives every problem of the manifest schema a canonical code', () => {
    const duplicated = validManifest();
    duplicated.extensions.push({ type: 'command', id: 'open', label: 'Abrir otra vez' });
    expect(codesOf(duplicated).map(manifestIssueCodeOf)).toEqual(['duplicate_extension_id']);

    const scoped = validManifest();
    scoped.extensions = [{ type: 'command', id: 'open', label: 'Abrir', objects: ['company'] }];
    expect(codesOf(scoped).map(manifestIssueCodeOf)).toEqual(['command_has_no_objects']);

    const grouped = validManifest();
    grouped.extensions = [{ type: 'command', id: 'open', label: 'Abrir', group: 'Cobranza' }];
    expect(codesOf(grouped).map(manifestIssueCodeOf)).toEqual(['invalid_group']);

    const samePage = validManifest();
    samePage.pages.push({ slug: 'resumen', name: 'Otro resumen' });
    expect(codesOf(samePage).map(manifestIssueCodeOf)).toEqual(['duplicate_page_slug']);

    const empty = { ...validManifest(), extensions: [], pages: [] };
    expect(codesOf(empty).map(manifestIssueCodeOf)).toEqual(['app_has_no_surfaces']);

    const host = validManifest();
    host.permittedHosts.fetch = ['http://localhost:3000'];
    expect(codesOf(host).map(manifestIssueCodeOf)).toEqual(['invalid_host']);

    // The vocabulary of the schema validator is not part of the list.
    const malformed = { ...validManifest(), name: '', version: 'one', extra: true };
    const raw = codesOf(malformed);
    expect(raw.length).toBeGreaterThan(0);
    expect(raw.some(code => !isIssueCode(code))).toBe(true);
    expect([...new Set(raw.map(manifestIssueCodeOf))]).toEqual(['manifest_invalid']);
  });

  it('never passes along a code of another check as a manifest problem', () => {
    expect(manifestIssueCodeOf('react_in_bundle')).toBe('manifest_invalid');
    expect(manifestIssueCodeOf('whatever')).toBe('manifest_invalid');
    expect(manifestIssueCodeOf('invalid_host')).toBe('invalid_host');
  });
});
