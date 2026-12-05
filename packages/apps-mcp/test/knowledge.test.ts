import { afterEach, describe, expect, it } from 'vitest';
import { KNOWLEDGE_TOOLS, createSession } from '../src/index';
import { cleanup, connect, VERSION } from './helpers';

afterEach(cleanup);

/** A connection whose agent already called `learn_olibia_apps`: results carry no reminder. */
const learned = () => connect(KNOWLEDGE_TOOLS, { session: createSession(true) });

describe('learn_olibia_apps', () => {
  it('returns the instruction pack with the tools in the order to use them', async () => {
    const { call } = await connect(KNOWLEDGE_TOOLS);

    const result = await call('learn_olibia_apps');

    expect(result.isError).toBe(false);
    expect(result.data.version).toBe(VERSION);
    const instructions = result.data.instructions as string;
    for (const heading of ['## Arquitectura, en diez líneas', '## Carpetas', '## Reglas del código del cliente', '## El ciclo de trabajo', '## Las herramientas']) {
      expect(instructions).toContain(heading);
    }
    // The ten lines of the architecture.
    expect(instructions.split('## Carpetas')[0]?.match(/^\d+\. /gm)).toHaveLength(10);
    // Server files import their platform from the SDK, never from globals.
    expect(instructions).toContain("import { fetch, process } from 'olibia/server'");
    expect((result.data.tools as { name: string }[]).map(tool => tool.name)).toEqual(KNOWLEDGE_TOOLS.map(tool => tool.name));
    expect(result.text).toContain('# Apps de Olibia');
    expect(result.data.next).toContain('get_build_ways');
  });

  it('explains how to scaffold, validate and build with the command when the server has no project tools', async () => {
    const { call } = await connect(KNOWLEDGE_TOOLS);

    const instructions = (await call('learn_olibia_apps')).data.instructions as string;

    expect(instructions).toContain('npx olibia validate --json');
    expect(instructions).toContain('npx olibia mcp');
    expect(instructions).not.toContain('`validate_app` después de cada tanda');
  });
});

describe('the learn-first reminder', () => {
  it('is on every other tool until `learn_olibia_apps` is called', async () => {
    const { call, session } = await connect(KNOWLEDGE_TOOLS);

    const before = await call('list_components');
    expect(before.data.reminder).toContain('learn_olibia_apps');
    expect(before.text).toContain('Todavía no llamaste a `learn_olibia_apps`');

    const learn = await call('learn_olibia_apps');
    expect(learn.data.reminder).toBeUndefined();
    expect(session.learned).toBe(true);

    const after = await call('list_components');
    expect(after.data.reminder).toBeUndefined();
    expect(after.text).not.toContain('learn_olibia_apps` en esta');
  });

  it('is conditional when the server cannot know whether it was called', async () => {
    const { call } = await connect(KNOWLEDGE_TOOLS, { session: createSession(null) });

    const result = await call('get_build_ways');

    expect(result.data.reminder).toMatch(/^Si todavía no llamaste a `learn_olibia_apps`/);
  });
});

describe('get_build_ways', () => {
  it('lists the five ways, from the simplest to the one with code', async () => {
    const { call } = await learned();

    const result = await call('get_build_ways');
    const ways = result.data.ways as { key: string; needs_code: boolean; doc_path: string }[];

    expect(ways.map(way => way.key)).toEqual(['custom-action', 'relation-table', 'webview', 'app-with-oli', 'sdk-app']);
    expect(ways.filter(way => way.needs_code).map(way => way.key)).toEqual(['sdk-app']);
    expect(result.data.how_to_choose).toHaveLength(5);
    expect(result.data.next).toContain('sin código');
  });

  it('points every way to a page that exists', async () => {
    const { call } = await learned();
    const ways = (await call('get_build_ways')).data.ways as { doc_path: string }[];

    for (const way of ways) {
      const page = await call('fetch_doc', { path: way.doc_path });
      expect(page.isError, way.doc_path).toBe(false);
    }
  });
});

describe('search_docs and fetch_doc', () => {
  it('finds the page that explains a topic, with a snippet', async () => {
    const { call } = await learned();

    const result = await call('search_docs', { query: 'acción personalizada formulario' });
    const results = result.data.results as { path: string; title: string; snippet: string | null }[];

    expect(results[0]?.path).toBe('no-code/custom-actions');
    expect(results[0]?.snippet).toBeTruthy();
    expect(result.data.next).toContain('fetch_doc');
  });

  it('narrows the search to a section', async () => {
    const { call } = await learned();

    const result = await call('search_docs', { query: 'webhooks', section: 'api/reference', limit: 3 });
    const results = result.data.results as { path: string }[];

    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(3);
    for (const item of results) expect(item.path.startsWith('api/reference')).toBe(true);
  });

  it('returns a whole page as Markdown, whatever the shape of the path', async () => {
    const { call } = await connect(KNOWLEDGE_TOOLS, { session: createSession(true), siteUrl: 'https://docs.example.com/' });

    const plain = await call('fetch_doc', { path: 'start-guide/ways-to-build' });
    const decorated = await call('fetch_doc', { path: '/start-guide/ways-to-build.md#resumen' });

    expect(plain.data).toMatchObject({ path: 'start-guide/ways-to-build', title: 'Formas de construir', pending: false, truncated: false });
    expect(plain.data.url).toBe('https://docs.example.com/start-guide/ways-to-build');
    expect(plain.data.markdown as string).toMatch(/^# Formas de construir\n\n/);
    // The pieces of the site are translated: nothing of MDX is left.
    expect(plain.data.markdown as string).not.toMatch(/<\/?[A-Z][A-Za-z]*[\s>/]/);
    expect(decorated.data.markdown).toBe(plain.data.markdown);
    expect(plain.text).toContain('## Cómo elegir');
  });

  it('lists the operations of a reference page in one line each', async () => {
    const { call } = await learned();

    const page = await call('fetch_doc', { path: 'api/reference/records' });

    expect(page.data.markdown as string).toContain('- `createRecord`: `POST /v1/objects/{object}/records`.');
    expect(page.data.next).toContain('get_api_operation');
  });

  it('says which pages are close when the path does not exist', async () => {
    const { call } = await learned();

    const result = await call('fetch_doc', { path: 'no-code/custom-action' });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Error `doc_not_found`');
    expect(result.text).toContain('no-code/custom-actions');
  });
});

describe('list_components and get_component', () => {
  it('lists the catalog with the shortcuts, the form controls and the design rules', async () => {
    const { call } = await learned();

    const result = await call('list_components');
    const names = (result.data.components as { name: string }[]).map(component => component.name);

    expect(names).toEqual(expect.arrayContaining(['Section', 'Table', 'Chart', 'Button', 'Stack', 'RecordFields']));
    expect((result.data.shortcuts as { name: string }[]).map(shortcut => shortcut.name)).toContain('Typography.Title');
    expect((result.data.form_controls as { name: string }[]).map(control => control.name)).toEqual(
      expect.arrayContaining(['TextInput', 'CurrencyInput', 'PropertyInput'])
    );
    expect((result.data.design_rules as string[]).length).toBeGreaterThan(5);
    expect(result.data.icons).toBeUndefined();
  });

  it('filters by place and brings the icons when asked', async () => {
    const { call } = await learned();

    const widget = await call('list_components', { place: 'record_widget', include_icons: true });
    const names = (widget.data.components as { name: string }[]).map(component => component.name);

    // A widget has no sections or tabs.
    expect(names).not.toContain('Section');
    expect(names).not.toContain('Tabs');
    expect(names).toContain('Stats');
    expect(widget.data.icons).toEqual(expect.arrayContaining(['wallet', 'building']));
  });

  it('returns the props with their types, the events and a sample', async () => {
    const { call } = await learned();

    const result = await call('get_component', { name: 'table' });

    expect(result.data).toMatchObject({ name: 'Table', node_type: 'table', import: "import { Table } from 'olibia/client';" });
    expect(result.data.props).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'columns', type: 'TableColumn[]', required: true })])
    );
    expect(result.data.events).toEqual([expect.objectContaining({ name: 'onRowClick' })]);
    expect(result.data.types).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'TableColumn' })]));
    expect(result.data.sample as string).toContain("from 'olibia/client'");
    expect(result.text).toContain('## Muestra');
  });

  it('resolves a shortcut and a form control to their component', async () => {
    const { call } = await learned();

    const title = await call('get_component', { name: 'Typography.Title' });
    const input = await call('get_component', { name: 'TextInput' });

    expect(title.data).toMatchObject({ name: 'Typography.Title', node_type: 'text', import: "import { Typography } from 'olibia/client';" });
    expect(input.data).toMatchObject({ name: 'TextInput', node_type: 'field', import: null });
    expect((input.data.notes as string[]).join(' ')).toContain('useForm');
  });

  it('has a sample for every component of the catalog', async () => {
    const { call } = await learned();
    const components = (await call('list_components')).data.components as { name: string }[];

    for (const component of components) {
      const result = await call('get_component', { name: component.name });
      expect(result.isError, component.name).toBe(false);
      expect(result.data.sample as string, component.name).toContain('export const Sample');
    }
  });

  it('suggests names when the component does not exist', async () => {
    const { call } = await learned();

    const result = await call('get_component', { name: 'Tabl' });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Error `component_not_found`');
    expect(result.text).toContain('`Table`');
  });
});

describe('get_extension_schema', () => {
  it('describes a place with its fields and a complete sample', async () => {
    const { call } = await learned();

    const result = await call('get_extension_schema', { type: 'record-tab' });
    const fields = result.data.fields as { name: string; required: boolean }[];
    const example = result.data.example as { path: string; content: string }[];

    expect(result.data).toMatchObject({ type: 'record-tab', file: 'src/app/extensions/<carpeta>/extension.tsx', defined_with: 'Extensions.defineExtension' });
    expect(fields.filter(field => field.required).map(field => field.name)).toEqual(['type', 'id', 'label', 'Tab']);
    expect(fields.filter(field => !field.required).map(field => field.name)).toEqual(['icon', 'objects']);
    expect(result.data.reserved_ids).toContain('overview');
    expect(example[0]?.path).toMatch(/^src\/app\/extensions\/[^/]+\/extension\.tsx$/);
    expect(example[0]?.content).toContain("type: 'record-tab'");
    expect(result.data.starter).toEqual([]);
  });

  it('returns what `add_extension` creates when asked for the starter', async () => {
    const { call } = await learned();

    for (const type of ['record-action', 'bulk-record-action', 'record-widget', 'object-action', 'command', 'page', 'settings']) {
      const result = await call('get_extension_schema', { type, sample: 'both' });
      expect(result.isError, type).toBe(false);
      expect((result.data.starter as unknown[]).length, type).toBeGreaterThan(0);
      expect((result.data.example as unknown[]).length, type).toBeGreaterThan(0);
    }
  });
});

describe('search_api, get_api_operation and list_actions', () => {
  it('lists the groups of the API when there is nothing to search', async () => {
    const { call } = await learned();

    const result = await call('search_api');
    const groups = result.data.groups as { key: string; operations: number }[];

    expect(groups.map(group => group.key)).toEqual(expect.arrayContaining(['records', 'objects', 'webhooks', 'actions']));
    expect(groups.every(group => group.operations > 0)).toBe(true);
    expect(result.data.results).toEqual([]);
  });

  it('finds an operation by what it does', async () => {
    const { call } = await learned();

    const result = await call('search_api', { query: 'buscar registros de un objeto' });
    const results = result.data.results as { operation_id: string; method: string; path: string; scopes: string[] }[];

    expect(results[0]).toMatchObject({ operation_id: 'queryRecords', method: 'POST', path: '/v1/objects/{object}/records/query', scopes: ['records:read'] });
  });

  it('lists the operations of a group', async () => {
    const { call } = await learned();

    const result = await call('search_api', { group: 'relations', limit: 60 });
    const results = result.data.results as { operation_id: string; group: string }[];

    expect(results.length).toBeGreaterThan(1);
    expect(new Set(results.map(item => item.group)).size).toBe(1);
  });

  it('returns the method, the path, the body, the responses, the scopes and an example', async () => {
    const { call } = await learned();

    const result = await call('get_api_operation', { operation_id: 'queryRecords' });

    expect(result.data).toMatchObject({
      operation_id: 'queryRecords',
      kind: 'operation',
      method: 'POST',
      path: '/v1/objects/{object}/records/query',
      doc_path: 'api/reference/records',
      access: { mode: 'token', scopes: [['records:read']] }
    });
    expect(result.data.parameters).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'object', in: 'path', required: true })]));
    const body = result.data.request_body as { schema: string; example: string };
    expect(body.schema).toMatch(/^Tipo: object/);
    expect(JSON.parse(body.example)).toBeTypeOf('object');
    const responses = result.data.responses as { status: string; schema: string | null }[];
    expect(responses[0]?.status).toBe('200');
    expect((result.data.errors as unknown[]).length).toBeGreaterThan(0);
    // The path parameters take their example from the contract.
    expect(result.data.example as string).toMatch(/^curl -X POST 'https:\/\/[^']+\/v1\/objects\/[a-z_]+\/records\/query'/);
    expect(result.data.example as string).toContain('Authorization: Bearer');
  });

  it('expands the schemas as deep as asked', async () => {
    const { call } = await learned();

    const shallow = (await call('get_api_operation', { operation_id: 'queryRecords', depth: 1 })).data.request_body as { schema: string };
    const deep = (await call('get_api_operation', { operation_id: 'queryRecords', depth: 4 })).data.request_body as { schema: string };

    expect(deep.schema.length).toBeGreaterThan(shallow.schema.length);
  });

  it('suggests operations when the id does not exist', async () => {
    const { call } = await learned();

    const result = await call('get_api_operation', { operation_id: 'queryRecord' });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Error `operation_not_found`');
    expect(result.text).toContain('queryRecords');
  });

  it('lists the business actions and says the list is not the whole catalog of a workspace', async () => {
    const { call } = await learned();

    const all = await call('list_actions');
    const writes = await call('list_actions', { risk: 'destructive' });
    const keys = (all.data.actions as { key: string }[]).map(action => action.key);

    expect(keys).toEqual(expect.arrayContaining(['crm.record.move_stage', 'crm.note.create', 'crm.email.send']));
    expect(all.data.complete).toBe(false);
    expect((all.data.workspace_keys as { pattern: string }[]).map(item => item.pattern)).toEqual(['custom.{id}', 'app.{slug}.{id}']);
    expect((all.data.how_to_run as { from_an_app: string }).from_an_app).toContain('runAction');
    expect((writes.data.actions as { risk: string }[]).every(action => action.risk === 'destructive')).toBe(true);
  });
});
