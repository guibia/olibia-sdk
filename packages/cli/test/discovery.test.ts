import { afterEach, describe, expect, it } from 'vitest';
import { sortIssues } from '../src/issues';
import { discoverProject } from '../src/project/discovery';
import { loadTypeScript } from '../src/project/typescript';
import { cleanupProjects, createProject, remove, replaceIn, write } from './helpers';

afterEach(cleanupProjects);

const ICONS = new Set(['wallet', 'play', 'chart', 'star']);

const discover = (root: string) => discoverProject(loadTypeScript(root), root, { icons: ICONS });

const START = 'src/app/extensions/start/extension.tsx';

describe('discoverProject', () => {
  it('finds extensions at any depth, pages, settings and server functions', () => {
    const discovery = discover(createProject());

    expect(discovery.issues).toEqual([]);
    expect(discovery.extensions).toEqual([
      {
        type: 'record-tab',
        id: 'collection-history',
        label: 'Cobranza',
        objects: ['company', 'deal'],
        file: 'src/app/extensions/history/extension.tsx',
        line: 8
      },
      {
        type: 'record-widget',
        id: 'balance',
        label: 'Saldo',
        objects: ['company'],
        file: 'src/app/extensions/panel/balance/extension.tsx',
        line: 14
      },
      { type: 'record-action', id: 'start-collection', label: 'Iniciar cobranza', icon: 'play', objects: ['company'], file: START, line: 6 }
    ]);
    expect(discovery.pages).toEqual([
      { slug: 'summary', name: 'Resumen de cobros', icon: 'chart', variant: 'full', file: 'src/app/pages/summary/page.tsx', line: 10 }
    ]);
    expect(discovery.settings).toEqual({
      schemaFile: 'src/app/settings/schema.ts',
      pageFile: 'src/app/settings/page.tsx',
      fields: { grace_days: 'number', notify_by_email: 'boolean', sender: 'string' }
    });
    expect(discovery.serverFunctions).toEqual([{ name: 'lib/balance', file: 'src/lib/balance.server.ts' }]);
  });

  it('reports a non literal id with its file and line', () => {
    const root = createProject();
    replaceIn(root, START, "id: 'start-collection'", 'id: ACTION_ID');

    const { issues, extensions } = discover(root);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: 'non_literal_value', severity: 'error', file: START, line: 6 });
    expect(issues[0]?.message).toContain('`id`');
    expect(extensions.map(extension => extension.id)).not.toContain('start-collection');
  });

  it('reports a definition passed through a variable', () => {
    const root = createProject();
    write(
      root,
      START,
      "import { Extensions } from 'olibia';\nconst definition = { type: 'command', id: 'go', label: 'Ir', onTrigger: () => undefined } as const;\nexport default Extensions.defineExtension(definition);\n"
    );

    expect(discover(root).issues).toMatchObject([{ code: 'non_literal_value', file: START, line: 3 }]);
  });

  it('reports ids that are not kebab-case', () => {
    const root = createProject();
    replaceIn(root, START, "id: 'start-collection'", "id: 'startCollection'");

    expect(discover(root).issues).toMatchObject([{ code: 'invalid_extension_id', file: START, line: 6 }]);
  });

  it('reports duplicate ids and names the first file', () => {
    const root = createProject();
    replaceIn(root, START, "id: 'start-collection'", "id: 'balance'");

    const { issues } = discover(root);

    expect(issues).toMatchObject([{ code: 'duplicate_extension_id', file: START, line: 6 }]);
    expect(issues[0]?.message).toContain('src/app/extensions/panel/balance/extension.tsx');
  });

  it('reports reserved record tab ids', () => {
    const root = createProject();
    replaceIn(root, 'src/app/extensions/history/extension.tsx', "id: 'collection-history'", "id: 'notes'");

    expect(discover(root).issues).toMatchObject([
      { code: 'reserved_record_tab_id', file: 'src/app/extensions/history/extension.tsx', line: 8 }
    ]);
  });

  it('accepts a reserved tab id on an extension that is not a tab', () => {
    const root = createProject();
    replaceIn(root, START, "id: 'start-collection'", "id: 'notes'");

    expect(discover(root).issues).toEqual([]);
  });

  it('reports an unknown type, an unknown icon and objects on a command', () => {
    const root = createProject();
    replaceIn(root, START, "type: 'record-action'", "type: 'record-button'");
    replaceIn(root, 'src/app/pages/summary/page.tsx', "icon: 'chart'", "icon: 'unicorn'");
    write(
      root,
      'src/app/extensions/search/extension.tsx',
      "import { Extensions } from 'olibia';\nexport default Extensions.defineExtension({\n  type: 'command',\n  id: 'search-invoice',\n  label: 'Buscar factura',\n  objects: ['company'],\n  onTrigger: () => undefined\n});\n"
    );

    expect(sortIssues(discover(root).issues).map(issue => [issue.code, issue.file, issue.line])).toEqual([
      ['command_has_no_objects', 'src/app/extensions/search/extension.tsx', 6],
      ['invalid_extension_type', START, 5],
      ['unknown_icon', 'src/app/pages/summary/page.tsx', 12]
    ]);
  });

  it('reads the group of a record action without its spare spaces', () => {
    const root = createProject();
    replaceIn(root, START, "objects: ['company'],", "objects: ['company'],\n  group: '  Cobranza   de cartera ',");

    const { issues, extensions } = discover(root);

    expect(issues).toEqual([]);
    expect(extensions.find(extension => extension.id === 'start-collection')).toMatchObject({
      type: 'record-action',
      group: 'Cobranza de cartera'
    });
    expect(extensions.filter(extension => 'group' in extension)).toHaveLength(1);
  });

  it('reports a group that is too long, blank, not literal or on another kind of extension', () => {
    const tooLong = createProject();
    replaceIn(tooLong, START, "objects: ['company'],", `objects: ['company'],\n  group: '${'x'.repeat(41)}',`);
    expect(discover(tooLong).issues).toMatchObject([{ code: 'invalid_group', severity: 'error', file: START, line: 10 }]);

    const blank = createProject();
    replaceIn(blank, START, "objects: ['company'],", "objects: ['company'],\n  group: '   ',");
    expect(discover(blank).issues).toMatchObject([{ code: 'invalid_group', file: START, line: 10 }]);

    const computed = createProject();
    replaceIn(computed, START, "objects: ['company'],", "objects: ['company'],\n  group: GROUP,");
    expect(discover(computed).issues).toMatchObject([{ code: 'non_literal_value', file: START, line: 10 }]);

    const onTab = createProject();
    replaceIn(onTab, 'src/app/extensions/history/extension.tsx', "label: 'Cobranza',", "label: 'Cobranza',\n  group: 'Cobranza',");
    const { issues, extensions } = discover(onTab);
    expect(issues).toMatchObject([{ code: 'invalid_group', file: 'src/app/extensions/history/extension.tsx', line: 10 }]);
    expect(extensions.map(extension => extension.id)).not.toContain('collection-history');
  });

  it('reports a missing default export', () => {
    const root = createProject();
    replaceIn(root, START, 'export default Extensions', 'export const action = Extensions');

    expect(discover(root).issues).toMatchObject([{ code: 'missing_default_export', file: START }]);
  });

  it('reports nested pages and page folders that are not kebab-case', () => {
    const root = createProject();
    write(root, 'src/app/pages/summary/detail/page.tsx', "export default 'nested';\n");
    write(root, 'src/app/pages/Monthly_Report/page.tsx', "export default 'bad slug';\n");
    write(root, 'src/app/pages/page.tsx', "export default 'loose';\n");

    expect(sortIssues(discover(root).issues).map(issue => [issue.code, issue.file])).toEqual([
      ['invalid_page_slug', 'src/app/pages/Monthly_Report/page.tsx'],
      ['page_outside_folder', 'src/app/pages/page.tsx'],
      ['nested_page', 'src/app/pages/summary/detail/page.tsx']
    ]);
  });

  it('reports an extension file outside a folder', () => {
    const root = createProject();
    write(root, 'src/app/extensions/extension.tsx', 'export default 1;\n');

    expect(discover(root).issues).toMatchObject([{ code: 'extension_outside_folder', file: 'src/app/extensions/extension.tsx' }]);
  });

  it('reports a settings page without its schema and a schema that is not static', () => {
    const withoutSchema = createProject();
    remove(withoutSchema, 'src/app/settings/schema.ts');
    expect(discover(withoutSchema).issues).toMatchObject([
      { code: 'settings_page_without_schema', file: 'src/app/settings/page.tsx' }
    ]);

    const dynamic = createProject();
    replaceIn(dynamic, 'src/app/settings/schema.ts', 'grace_days: Settings.number()', 'grace_days: numberField');
    expect(discover(dynamic).issues).toMatchObject([{ code: 'invalid_settings_schema', file: 'src/app/settings/schema.ts', line: 4 }]);
  });

  it('reports a server file without a default export', () => {
    const root = createProject();
    write(root, 'src/lib/rates.server.ts', 'export const getRates = async () => [];\n');

    const { issues, serverFunctions } = discover(root);

    expect(issues).toMatchObject([{ code: 'server_missing_default_export', file: 'src/lib/rates.server.ts' }]);
    expect(serverFunctions.map(fn => fn.name)).toEqual(['lib/balance']);
  });

  it('says the app is empty when it has no page and no extension', () => {
    const root = createProject();
    remove(root, 'src/app/extensions');
    remove(root, 'src/app/pages');

    expect(discover(root).issues).toMatchObject([{ code: 'app_has_no_surfaces', severity: 'error' }]);
  });
});
