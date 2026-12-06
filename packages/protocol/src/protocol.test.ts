import { describe, expect, it } from 'vitest';
import {
  EMPTY_TREE,
  LIMITS,
  NO_ROOT,
  ROOT_CONTAINER,
  SLOT_NODE_TYPE,
  applyTreeOps,
  diffManifests,
  isHeadlessApp,
  errorResponse,
  eventOf,
  extensionAppliesTo,
  isHostQuery,
  isPermittedHost,
  needsApproval,
  okResponse,
  opsOfSnapshot,
  parseAppMessage,
  parseHostMessage,
  parseManifest,
  parseTreeOps,
  requestOf,
  sanitizeJson,
  type AppManifest,
  type TreeOp
} from './index';

const manifestOf = (overrides: Partial<AppManifest> = {}): AppManifest => ({
  manifestVersion: 1,
  slug: 'collections',
  name: 'Collections',
  version: '1.0.0',
  sdk: { version: '0.1.0', runtime: 1, protocol: 1, catalog: 'abc' },
  scopes: ['records:read'],
  permittedHosts: { fetch: [], images: [], links: [] },
  connections: [],
  extensions: [{ type: 'record-tab', id: 'collections', label: 'Collections', objects: ['company'] }],
  pages: [],
  settings: null,
  server: null,
  bundle: { file: 'client.js', sha256: 'a'.repeat(64), bytes: 1200 },
  ...overrides
});

describe('sanitizeJson', () => {
  it('keeps plain JSON and drops undefined keys', () => {
    expect(sanitizeJson({ a: 1, b: [true, null, 'x'], c: undefined })).toEqual({
      a: 1,
      b: [true, null, 'x']
    });
  });

  it('rejects values that are not JSON', () => {
    expect(sanitizeJson({ when: new Date() })).toBeUndefined();
    expect(sanitizeJson({ run: () => 1 })).toBeUndefined();
    expect(sanitizeJson(Number.NaN)).toBeUndefined();
    expect(sanitizeJson(new Map())).toBeUndefined();
  });

  it('drops keys that reach the prototype', () => {
    const value = JSON.parse('{"__proto__":{"admin":true},"constructor":1,"ok":2}') as unknown;
    expect(sanitizeJson(value)).toEqual({ ok: 2 });
  });

  it('rejects values beyond the limits', () => {
    expect(sanitizeJson('x'.repeat(LIMITS.stringLength + 1))).toBeUndefined();
    let deep: unknown = 1;
    for (let level = 0; level <= LIMITS.valueDepth; level += 1) deep = [deep];
    expect(sanitizeJson(deep)).toBeUndefined();
  });
});

describe('messages', () => {
  it('parses what an app may send and nothing else', () => {
    expect(parseAppMessage(eventOf('ready', { protocol: 1 }))).toEqual({
      v: 1,
      t: 'evt',
      m: 'ready',
      p: { protocol: 1 }
    });
    expect(parseAppMessage(requestOf('r1', 'data.query', {}))).toMatchObject({ m: 'data.query' });
    // A host-only message coming from the app is ignored.
    expect(parseAppMessage(eventOf('dispose'))).toBeNull();
    expect(parseAppMessage(requestOf('r1', 'invoke.start'))).toBeNull();
    expect(parseHostMessage(requestOf('h1', 'invoke.start'))).toMatchObject({ m: 'invoke.start' });
  });

  it('rejects other versions, unknown methods and bad ids', () => {
    expect(parseAppMessage({ v: 2, t: 'evt', m: 'ready' })).toBeNull();
    expect(parseAppMessage({ v: 1, t: 'evt', m: 'steal.session' })).toBeNull();
    expect(parseAppMessage({ v: 1, t: 'req', id: '', m: 'ui.toast' })).toBeNull();
    expect(parseAppMessage({ v: 1, t: 'req', id: 'x'.repeat(65), m: 'ui.toast' })).toBeNull();
    expect(parseAppMessage('ready')).toBeNull();
    expect(parseAppMessage(null)).toBeNull();
  });

  it('reads responses and maps unknown error codes to internal', () => {
    expect(parseAppMessage(okResponse('h1', { accepted: true }))).toEqual({
      v: 1,
      t: 'res',
      id: 'h1',
      ok: true,
      p: { accepted: true }
    });
    expect(parseHostMessage(errorResponse('r1', 'forbidden'))).toMatchObject({ e: 'forbidden' });
    expect(parseHostMessage({ v: 1, t: 'res', id: 'r1', ok: false, e: 'raw backend text' })).toMatchObject({
      e: 'internal'
    });
  });
});

describe('tree', () => {
  const build: TreeOp[] = [
    ['c', 1, 'section', { title: 'Invoices' }, []],
    ['c', 2, 'button', { label: 'Start' }, ['onClick']],
    ['a', 1, 2],
    ['a', ROOT_CONTAINER, 1]
  ];

  it('applies a whole commit and reports what changed', () => {
    const result = applyTreeOps(EMPTY_TREE, 1, build);
    if (!result.ok) throw new Error(result.error);
    expect(result.tree.children).toEqual([1]);
    expect(result.tree.nodes.get(1)?.children).toEqual([2]);
    expect(result.tree.nodes.get(2)).toMatchObject({ parent: 1, events: ['onClick'] });
    expect([...result.changed].sort()).toEqual([1, 2]);
    expect(result.rootChanged).toBe(true);
    // The input tree is not mutated.
    expect(EMPTY_TREE.nodes.size).toBe(0);
  });

  it('updates props, keeps untouched nodes identical and removes subtrees', () => {
    const first = applyTreeOps(EMPTY_TREE, 1, build);
    if (!first.ok) throw new Error(first.error);
    const second = applyTreeOps(first.tree, 2, [['u', 2, { label: 'Send' }, [], null]]);
    if (!second.ok) throw new Error(second.error);
    expect(second.tree.nodes.get(2)?.props).toEqual({ label: 'Send' });
    expect(second.tree.nodes.get(2)?.events).toEqual(['onClick']);
    expect(second.tree.nodes.get(1)).toBe(first.tree.nodes.get(1));
    expect(second.rootChanged).toBe(false);

    const third = applyTreeOps(second.tree, 3, [['r', ROOT_CONTAINER, 1]]);
    if (!third.ok) throw new Error(third.error);
    expect(third.tree.nodes.size).toBe(0);
    expect(third.tree.children).toEqual([]);
  });

  it('inserts before a sibling', () => {
    const first = applyTreeOps(EMPTY_TREE, 1, build);
    if (!first.ok) throw new Error(first.error);
    const second = applyTreeOps(first.tree, 2, [
      ['c', 3, 'text', { content: 'Hello' }, []],
      ['i', 1, 3, 2]
    ]);
    if (!second.ok) throw new Error(second.error);
    expect(second.tree.nodes.get(1)?.children).toEqual([3, 2]);
  });

  it('rejects a commit as a whole', () => {
    const first = applyTreeOps(EMPTY_TREE, 1, build);
    if (!first.ok) throw new Error(first.error);
    expect(applyTreeOps(first.tree, 3, [])).toEqual({ ok: false, error: 'sequence_gap' });
    expect(applyTreeOps(first.tree, 2, [['c', 1, 'text', {}, []]])).toEqual({
      ok: false,
      error: 'duplicate_node'
    });
    expect(applyTreeOps(first.tree, 2, [['a', 2, 1]])).toEqual({ ok: false, error: 'already_attached' });
    expect(applyTreeOps(first.tree, 2, [['u', 99, {}, [], null]])).toEqual({
      ok: false,
      error: 'unknown_node'
    });
  });

  it('refuses a node attached inside itself', () => {
    const result = applyTreeOps(EMPTY_TREE, 1, [
      ['c', 1, 'section', {}, []],
      ['c', 2, 'section', {}, []],
      ['a', 1, 2],
      ['a', 2, 1]
    ]);
    expect(result).toEqual({ ok: false, error: 'cycle' });
  });

  it('validates operations coming from the app', () => {
    expect(parseTreeOps(build)).toEqual(build);
    expect(parseTreeOps([['c', 1, 'text', { content: new Date() }, []]])).toBeNull();
    expect(parseTreeOps([['c', -1, 'text', {}, []]])).toBeNull();
    expect(parseTreeOps([['x', 1]])).toBeNull();
    expect(parseTreeOps([['a', 0, 0]])).toBeNull();
    expect(parseTreeOps('nope')).toBeNull();
    expect(parseTreeOps([['u', 1, { a: 1 }, ['b'], ['onClick']]])).toEqual([
      ['u', 1, { a: 1 }, ['b'], ['onClick']]
    ]);
  });

  it('rebuilds a tree from a snapshot', () => {
    const ops = opsOfSnapshot([
      {
        id: 1,
        type: 'section',
        props: {},
        events: [],
        children: [{ id: 2, type: 'text', props: { content: 'Hi' }, events: [], children: [] }]
      }
    ]);
    const result = applyTreeOps(EMPTY_TREE, 1, ops);
    if (!result.ok) throw new Error(result.error);
    expect(result.tree.nodes.get(1)?.children).toEqual([2]);
    expect(result.tree.children).toEqual([1]);
  });
});

describe('manifest', () => {
  it('accepts a valid manifest', () => {
    expect(parseManifest(manifestOf())).toMatchObject({ ok: true });
  });

  it('reports what is wrong with its path', () => {
    const duplicated = manifestOf({
      extensions: [
        { type: 'record-tab', id: 'same', label: 'One' },
        { type: 'record-action', id: 'same', label: 'Two' }
      ]
    });
    expect(parseManifest(duplicated)).toEqual({
      ok: false,
      issues: [{ path: 'extensions.1.id', code: 'duplicate_extension_id' }]
    });
    const empty = parseManifest(manifestOf({ extensions: [], pages: [] }));
    expect(empty).toMatchObject({ ok: false, issues: [{ code: 'app_has_no_surfaces' }] });
    expect(parseManifest({ ...manifestOf(), extra: true })).toMatchObject({ ok: false });
  });

  it('lets a record action name the group it appears under, and nothing else', () => {
    const grouped = parseManifest(
      manifestOf({
        extensions: [{ type: 'record-action', id: 'start', label: 'Start collection', group: '  Collections ' }]
      })
    );
    if (!grouped.ok) throw new Error('the manifest should be valid');
    // The schema trims it: the manifest that is written carries the clean name.
    expect(grouped.manifest.extensions[0]?.group).toBe('Collections');

    const tab = manifestOf({
      extensions: [{ type: 'record-tab', id: 'collections', label: 'Collections', group: 'Collections' }]
    });
    expect(parseManifest(tab)).toEqual({
      ok: false,
      issues: [{ path: 'extensions.0.group', code: 'invalid_group' }]
    });

    const long = manifestOf({
      extensions: [{ type: 'record-action', id: 'start', label: 'Start collection', group: 'x'.repeat(41) }]
    });
    expect(parseManifest(long)).toMatchObject({ ok: false, issues: [{ path: 'extensions.0.group' }] });
    const blank = manifestOf({
      extensions: [{ type: 'record-action', id: 'start', label: 'Start collection', group: '   ' }]
    });
    expect(parseManifest(blank)).toMatchObject({ ok: false, issues: [{ path: 'extensions.0.group' }] });
  });

  it('only allows plain https destinations', () => {
    expect(isPermittedHost('https://erp.example.com')).toBe(true);
    expect(isPermittedHost('https://erp.example.com/api/v1')).toBe(true);
    expect(isPermittedHost('http://erp.example.com')).toBe(false);
    expect(isPermittedHost('https://*.example.com')).toBe(false);
    expect(isPermittedHost('https://user:pass@example.com')).toBe(false);
    expect(isPermittedHost('https://localhost')).toBe(false);
    expect(isPermittedHost('https://example.com/?q=1')).toBe(false);
  });

  it('tells where an extension appears', () => {
    const [tab] = manifestOf().extensions;
    if (!tab) throw new Error('missing extension');
    expect(extensionAppliesTo(tab, 'company')).toBe(true);
    expect(extensionAppliesTo(tab, 'deal')).toBe(false);
    expect(extensionAppliesTo({ type: 'record-action', id: 'any', label: 'Any' }, 'deal')).toBe(true);
    expect(extensionAppliesTo({ type: 'command', id: 'cmd', label: 'Cmd' }, 'deal')).toBe(false);
  });

  it('asks for approval only when a version adds permissions, hosts or objects', () => {
    const before = manifestOf();
    const same = diffManifests(before, manifestOf({ version: '1.0.1' }));
    expect(needsApproval(same)).toBe(false);

    const wider = diffManifests(
      before,
      manifestOf({
        scopes: ['records:read', 'records:write'],
        permittedHosts: { fetch: ['https://erp.example.com'], images: [], links: [] }
      })
    );
    expect(wider.addedScopes).toEqual(['records:write']);
    expect(wider.addedHosts).toEqual(['https://erp.example.com']);
    expect(needsApproval(wider)).toBe(true);

    // The first version always shows everything it asks for.
    const first = diffManifests(null, before);
    expect(first.addedScopes).toEqual(['records:read']);
    expect(first.addedSurfaces).toEqual(['record-tab:collections']);
    expect(needsApproval(first)).toBe(true);
  });

  it('accepts an app with no surfaces when it uses the API on its own', () => {
    const headless = manifestOf({ extensions: [], pages: [], appToken: true, bundle: null });
    const parsed = parseManifest(headless);
    expect(parsed).toMatchObject({ ok: true });
    if (parsed.ok) expect(isHeadlessApp(parsed.manifest)).toBe(true);

    // Without the app token there is nothing the app can do.
    expect(parseManifest(manifestOf({ extensions: [], pages: [], bundle: null }))).toMatchObject({
      ok: false,
      issues: [{ code: 'app_has_no_surfaces' }]
    });
    expect(
      parseManifest(manifestOf({ extensions: [], pages: [], appToken: false, bundle: null }))
    ).toMatchObject({ ok: false, issues: [{ code: 'app_has_no_surfaces' }] });
  });

  it('rejects an app token without scopes and a surface without client code', () => {
    const noScopes = manifestOf({ extensions: [], pages: [], appToken: true, scopes: [], bundle: null });
    expect(parseManifest(noScopes)).toEqual({
      ok: false,
      issues: [{ path: 'scopes', code: 'app_token_without_scopes' }]
    });
    expect(parseManifest(manifestOf({ bundle: null }))).toEqual({
      ok: false,
      issues: [{ path: 'bundle', code: 'bundle_missing' }]
    });
    // An app with surfaces can also use the API on its own.
    const both = parseManifest(manifestOf({ appToken: true }));
    expect(both).toMatchObject({ ok: true });
    if (both.ok) expect(isHeadlessApp(both.manifest)).toBe(false);
  });

  it('asks for approval when a version starts using the API without a person', () => {
    const before = manifestOf();
    const after = diffManifests(before, manifestOf({ appToken: true }));
    expect(after.addedAppToken).toBe(true);
    expect(needsApproval(after)).toBe(true);
    const kept = diffManifests(manifestOf({ appToken: true }), manifestOf({ appToken: true }));
    expect(kept.addedAppToken).toBe(false);
    expect(needsApproval(kept)).toBe(false);
  });
});

describe('tree conventions', () => {
  it('recognizes a host-run query and rejects other shapes', () => {
    expect(isHostQuery({ $query: 'records', spec: { object: 'invoice', limit: 10 } })).toBe(true);
    expect(isHostQuery({ $query: 'aggregate', spec: { object: 'deal', measure: { type: 'count' } } })).toBe(true);
    expect(isHostQuery({ $query: 'sql', spec: { object: 'invoice' } })).toBe(false);
    expect(isHostQuery({ $query: 'records', spec: {} })).toBe(false);
    expect(isHostQuery('invoices')).toBe(false);
  });

  it('accepts a slot node as a regular tree node', () => {
    const ops = parseTreeOps([
      ['c', 1, 'section', { title: 'Invoices' }, []],
      ['c', 2, SLOT_NODE_TYPE, { name: 'actions' }, []],
      ['c', 3, 'button', { label: 'New invoice' }, ['onClick']],
      ['a', 2, 3],
      ['a', 1, 2],
      ['a', ROOT_CONTAINER, 1]
    ]);
    expect(ops).not.toBeNull();
    const result = applyTreeOps(EMPTY_TREE, 1, ops ?? []);
    expect(result.ok).toBe(true);
    expect(NO_ROOT).toBe('');
  });
});
