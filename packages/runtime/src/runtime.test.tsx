import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { RecordRow } from '@olibia-internal/protocol';
import { Badge, Button, Section, Stack, Table, Typography } from './client/components';
import type { DialogProps } from './client/ui';
import { Extensions, OlibiaError } from './shared';
import { client, startHost, treeMessages } from './testing/support';

const pageOf = (Page: () => React.ReactNode) => ({ pages: { summary: Extensions.definePage({ name: 'Summary', Page }) } });

describe('boot', () => {
  it('reports the surfaces the app registered', async () => {
    const host = await startHost({
      app: {
        pages: { summary: Extensions.definePage({ name: 'Summary', Page: () => null }) },
        extensions: [
          Extensions.defineExtension({
            type: 'record-tab',
            id: 'collections',
            label: 'Collections',
            objects: ['company'],
            Tab: () => null
          }),
          Extensions.defineExtension({ type: 'record-action', id: 'start-collection', label: 'Start collection', onTrigger: () => undefined })
        ],
        catalog: 'compiled-catalog-hash'
      }
    });
    expect(host.ready).toEqual({
      protocol: 1,
      runtime: '1.0.0',
      react: expect.stringMatching(/^19\./),
      catalog: 'compiled-catalog-hash',
      surfaces: ['page:summary', 'record-tab:collections', 'record-action:start-collection']
    });
    expect(host.invalid).toEqual([]);
  });

  it('answers ping with pong', async () => {
    const host = await startHost({ app: pageOf(() => null) });
    await host.ping();
    expect(host.received.at(-1)).toEqual({ v: 1, t: 'evt', m: 'pong', p: { n: 1 } });
  });
});

describe('tree commits', () => {
  it('sends the ops of a rendered component in one commit', async () => {
    const Page = () => (
      <Section title="Invoices" actions={<Button onClick={() => undefined}>New invoice</Button>}>
        <Typography.Body>Overdue: {3}</Typography.Body>
        <Badge tone="warning">At risk</Badge>
      </Section>
    );
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');

    expect(treeMessages(host, 'tree.commit')).toEqual([
      {
        root: root.id,
        seq: 1,
        ops: [
          ['c', 5, 'section', { title: 'Invoices' }, []],
          ['c', 1, 'text', { variant: 'body', content: 'Overdue: 3' }, []],
          ['a', 5, 1],
          ['c', 2, 'badge', { tone: 'warning', label: 'At risk' }, []],
          ['a', 5, 2],
          ['c', 4, '#slot', { name: 'actions' }, []],
          ['c', 3, 'button', { label: 'New invoice' }, ['onClick']],
          ['a', 4, 3],
          ['a', 5, 4],
          ['a', 0, 5]
        ]
      }
    ]);
    expect(root.treeErrors).toEqual([]);
    expect(root.toJSON()).toEqual([
      {
        type: 'section',
        props: { title: 'Invoices' },
        children: [
          { type: 'text', props: { variant: 'body', content: 'Overdue: 3' } },
          { type: 'badge', props: { tone: 'warning', label: 'At risk' } },
          {
            type: '#slot',
            props: { name: 'actions' },
            children: [{ type: 'button', props: { label: 'New invoice' }, events: ['onClick'] }]
          }
        ]
      }
    ]);
  });

  it('sends only what changed when a prop updates', async () => {
    let setTone: (tone: 'warning' | 'success') => void = () => undefined;
    const Page = () => {
      const [tone, set] = useState<'warning' | 'success'>('warning');
      setTone = set;
      return (
        <Stack>
          <Badge tone={tone}>{tone === 'warning' ? 'At risk' : 'Up to date'}</Badge>
          <Typography.Caption>Unchanged</Typography.Caption>
        </Stack>
      );
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');
    const badge = root.byType('badge');

    setTone('success');
    await root.waitFor(current => current.seq === 2);

    expect(treeMessages(host, 'tree.commit')[1]).toEqual({
      root: root.id,
      seq: 2,
      ops: [['u', badge?.id, { tone: 'success', label: 'Up to date' }, [], null]]
    });
    expect(root.byType('badge')?.props).toEqual({ tone: 'success', label: 'Up to date' });
    expect(root.treeErrors).toEqual([]);
  });

  it('removes a prop that is no longer set and a node that is no longer rendered', async () => {
    let setCompact: (compact: boolean) => void = () => undefined;
    const Page = () => {
      const [compact, set] = useState(false);
      setCompact = set;
      return (
        <Stack>
          <Badge label="Status" {...(compact ? {} : { tone: 'info' as const })} />
          {compact ? null : <Typography.Body>Details</Typography.Body>}
        </Stack>
      );
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');
    const badge = root.byType('badge');
    const stack = root.byType('stack');
    const text = root.byType('text');

    setCompact(true);
    await root.waitFor(current => current.seq === 2);

    expect(treeMessages(host, 'tree.commit')[1]?.ops).toEqual([
      ['r', stack?.id, text?.id],
      ['u', badge?.id, {}, ['tone'], null]
    ]);
    expect(root.toJSON()).toEqual([{ type: 'stack', props: {}, children: [{ type: 'badge', props: { label: 'Status' } }] }]);
  });

  it('does not send anything when only the identity of a handler changes', async () => {
    let rerender: () => void = () => undefined;
    const Page = () => {
      const [, set] = useState(0);
      rerender = () => set(value => value + 1);
      return <Button onClick={() => undefined}>Refresh</Button>;
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');

    rerender();
    rerender();
    await host.settle();

    expect(treeMessages(host, 'tree.commit')).toHaveLength(1);
    expect(root.seq).toBe(1);
  });

  it('keeps sequence numbers strictly increasing per root', async () => {
    const bumps: (() => void)[] = [];
    const Page = () => {
      const [count, set] = useState(0);
      const [bump] = useState(() => () => set(value => value + 1));
      if (!bumps.includes(bump)) bumps.push(bump);
      return <Typography.Body>Count: {count}</Typography.Body>;
    };
    const host = await startHost({ app: pageOf(Page) });
    const first = await host.openPage('summary');
    const second = await host.openPage('summary');

    bumps.forEach(bump => bump());
    await first.waitFor(() => first.seq === 2 && second.seq === 2);

    const sequences = (id: string) => treeMessages(host, 'tree.commit').filter(commit => commit.root === id).map(commit => commit.seq);
    expect(sequences(first.id)).toEqual([1, 2]);
    expect(sequences(second.id)).toEqual([1, 2]);
    expect(first.text()).toBe('body\nCount: 1');
  });
});

describe('events', () => {
  it('dispatches an event to the latest handler of the node', async () => {
    const clicks: number[] = [];
    const Page = () => {
      const [count, setCount] = useState(0);
      // A new function on every render: only the latest one must run.
      return (
        <Button
          onClick={() => {
            clicks.push(count);
            setCount(count + 1);
          }}
        >
          {`Clicked ${count}`}
        </Button>
      );
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');
    const button = root.byType('button');
    if (!button) throw new Error('The button was not rendered.');

    await root.click(button);
    await root.waitFor(current => current.byText('Clicked 1'));
    await root.click(button);
    await root.waitFor(current => current.byText('Clicked 2'));

    expect(clicks).toEqual([0, 1]);
    // The node keeps its id: handlers are looked up by (root, node, name).
    expect(root.byType('button')?.id).toBe(button.id);
    expect(treeMessages(host, 'tree.commit').map(commit => commit.ops)).toEqual([
      [
        ['c', button.id, 'button', { label: 'Clicked 0' }, ['onClick']],
        ['a', 0, button.id]
      ],
      [['u', button.id, { label: 'Clicked 1' }, [], null]],
      [['u', button.id, { label: 'Clicked 2' }, [], null]]
    ]);
  });

  it('resolves the dispatch only when the promise of the handler settles', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });
    const Page = () => <Button onClick={() => gate}>Save invoice</Button>;
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');

    let settled = false;
    const dispatch = root.click(root.byType('button')?.id ?? 0).then(() => {
      settled = true;
    });
    await host.settle();
    expect(settled).toBe(false);

    release();
    await dispatch;
    expect(settled).toBe(true);
  });

  it('passes the payload of a row click to the handler', async () => {
    const rows: unknown[] = [];
    const Page = () => (
      <Table
        columns={[{ field: 'number', label: 'Number' }]}
        rows={[{ id: 'inv_1', number: 'F-001' }]}
        onRowClick={row => {
          rows.push(row);
        }}
      />
    );
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');
    const table = root.byType('table');
    if (!table) throw new Error('The table was not rendered.');

    await root.rowClick(table, { id: 'inv_1', values: { number: 'F-001' } });

    expect(rows).toEqual([{ id: 'inv_1', values: { number: 'F-001' } }]);
    expect(table.props).toEqual({
      columns: [{ field: 'number', label: 'Number' }],
      rows: [{ id: 'inv_1', number: 'F-001' }]
    });
  });

  it('answers not_found for an event of a node that is gone', async () => {
    const host = await startHost({ app: pageOf(() => <Button onClick={() => undefined}>Save</Button>) });
    const root = await host.openPage('summary');

    await expect(root.fire(999, 'onClick')).rejects.toMatchObject({ code: 'not_found' });
    await expect(root.fire(root.byType('button')?.id ?? 0, 'onHover')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('answers internal when a handler throws, and keeps the root alive', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const Page = () => (
      <Button
        onClick={() => {
          throw new Error('boom');
        }}
      >
        Save
      </Button>
    );
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');

    await expect(root.click(root.byType('button')?.id ?? 0)).rejects.toMatchObject({ code: 'internal' });
    expect(root.errors).toEqual([]);
    expect(root.byType('button')).toBeDefined();
    expect(logged).toHaveBeenCalledTimes(1);
    logged.mockRestore();
  });
});

describe('actions and dialogs', () => {
  it('opens a dialog from an action and resolves the invocation when it closes', async () => {
    const steps: string[] = [];
    const Dialog = ({ hideDialog }: DialogProps) => (
      <Stack>
        <Typography.Body>Start the collection of this company?</Typography.Body>
        <Button emphasis="primary" onClick={hideDialog}>
          Start collection
        </Button>
      </Stack>
    );
    const action = Extensions.defineExtension({
      type: 'record-action',
      id: 'start-collection',
      label: 'Start collection',
      onTrigger: async ({ recordId, object }) => {
        steps.push(`triggered:${object}:${recordId}`);
        await client().showDialog({ title: 'Start collection', Dialog, size: 'small' });
        steps.push('dialog closed');
      }
    });
    const host = await startHost({ app: { extensions: [action] } });

    let finished = false;
    const invocation = host
      .invoke('start-collection', { record: { object: 'company', recordId: 'rec_1' } }, 'inv_1')
      .then(() => {
        finished = true;
      });

    const dialog = await host.nextDialog();
    expect(host.requestsOf('dialog.open')).toEqual([
      { dialog: 'd1', owner: { invocation: 'inv_1' }, title: 'Start collection', size: 'small' }
    ]);
    expect(dialog.surface).toEqual({ kind: 'dialog', dialog: 'd1' });
    expect(dialog.toJSON()).toEqual([
      {
        type: 'stack',
        props: {},
        children: [
          { type: 'text', props: { variant: 'body', content: 'Start the collection of this company?' } },
          { type: 'button', props: { emphasis: 'primary', label: 'Start collection' }, events: ['onClick'] }
        ]
      }
    ]);
    expect(finished).toBe(false);

    await dialog.click(dialog.byType('button')?.id ?? 0);
    await invocation;

    expect(steps).toEqual(['triggered:company:rec_1', 'dialog closed']);
    expect(host.requestsOf('dialog.close')).toEqual([{ dialog: 'd1' }]);
    expect(host.dialogs).toEqual([]);
    expect(dialog.treeErrors).toEqual([]);
  });

  it('resolves showDialog when the person closes the dialog', async () => {
    let closed = false;
    const command = Extensions.defineExtension({
      type: 'command',
      id: 'open-help',
      label: 'Open help',
      onTrigger: async () => {
        await client().showDialog({ title: 'Help', Dialog: () => <Typography.Body>Help</Typography.Body> });
        closed = true;
      }
    });
    const host = await startHost({ app: { extensions: [command] } });
    const invocation = host.invoke('open-help');
    const dialog = await host.nextDialog();

    host.closeDialog(dialog);
    await invocation;

    expect(closed).toBe(true);
  });

  it('passes the selection to a bulk action and the object to an object action', async () => {
    const triggers: unknown[] = [];
    const host = await startHost({
      app: {
        extensions: [
          Extensions.defineExtension({
            type: 'bulk-record-action',
            id: 'send-batch',
            label: 'Send batch',
            onTrigger: ({ recordIds, object }) => {
              triggers.push({ recordIds, object });
            }
          }),
          Extensions.defineExtension({
            type: 'object-action',
            id: 'import-invoices',
            label: 'Import invoices',
            onTrigger: ({ object }) => {
              triggers.push({ object });
            }
          })
        ]
      }
    });

    await host.invoke('send-batch', { selection: { object: 'invoice', recordIds: ['a', 'b'] } });
    await host.invoke('import-invoices', { object: 'invoice' });

    expect(triggers).toEqual([{ recordIds: ['a', 'b'], object: 'invoice' }, { object: 'invoice' }]);
  });

  it('answers the invocation with an error code when the action fails or does not exist', async () => {
    const host = await startHost({
      app: {
        extensions: [
          Extensions.defineExtension({
            type: 'command',
            id: 'fail',
            label: 'Fail',
            onTrigger: () => {
              throw new OlibiaError('forbidden');
            }
          }),
          Extensions.defineExtension({ type: 'record-tab', id: 'collections', label: 'Collections', Tab: () => null })
        ]
      }
    });

    await expect(host.invoke('fail')).rejects.toMatchObject({ code: 'forbidden' });
    await expect(host.invoke('missing')).rejects.toMatchObject({ code: 'not_found' });
    await expect(host.invoke('collections')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('sends toasts, confirmations and navigation through the bridge', async () => {
    const results: unknown[] = [];
    const command = Extensions.defineExtension({
      type: 'command',
      id: 'archive',
      label: 'Archive',
      onTrigger: async () => {
        const { confirm, showToast, navigate, Destinations } = client();
        results.push(await confirm({ title: 'Archive invoice', confirmLabel: 'Archive invoice', confirmVariant: 'destructive' }));
        await showToast({ title: 'Invoice archived', variant: 'success' });
        await navigate(Destinations.record({ object: 'invoice', recordId: 'inv_1' }, { tab: 'collections' }));
        await navigate(Destinations.appPage('summary'));
      }
    });
    const host = await startHost({
      app: { extensions: [command] },
      handlers: { 'ui.confirm': () => ({ accepted: false }) }
    });

    await host.invoke('archive', {}, 'inv_9');

    expect(results).toEqual([false]);
    expect(host.requestsOf('ui.confirm')).toEqual([
      { owner: { invocation: 'inv_9' }, title: 'Archive invoice', confirmLabel: 'Archive invoice', variant: 'destructive' }
    ]);
    expect(host.toasts).toEqual([{ title: 'Invoice archived', variant: 'success' }]);
    expect(host.navigations).toEqual([
      { kind: 'record', object: 'invoice', recordId: 'inv_1', tab: 'collections' },
      { kind: 'appPage', slug: 'summary' }
    ]);
  });
});

describe('data hooks', () => {
  it('suspends a data hook and paints the record when it resolves', async () => {
    let respond: (record: RecordRow) => void = () => undefined;
    const pending = new Promise<RecordRow>(resolve => {
      respond = resolve;
    });
    const Tab = () => {
      const { record } = client().useRecord({ fields: ['name'] });
      return <Typography.Title>{String(record?.values.name ?? '')}</Typography.Title>;
    };
    const host = await startHost({
      app: { extensions: [Extensions.defineExtension({ type: 'record-tab', id: 'collections', label: 'Collections', Tab })] },
      handlers: { 'data.get': async () => ({ record: await pending }) }
    });

    const root = await host.openExtension('collections', { record: { object: 'company', recordId: 'rec_1' } });
    // While the hook waits, the root shows the loading state.
    expect(root.toJSON()).toEqual([{ type: 'loading', props: {} }]);
    expect(host.requestsOf('data.get')).toEqual([{ object: 'company', recordId: 'rec_1', fields: ['name'] }]);

    respond({ id: 'rec_1', values: { name: 'Acme' } });
    await root.waitFor(current => current.byText('Acme'));

    expect(root.toJSON()).toEqual([{ type: 'text', props: { variant: 'title', content: 'Acme' } }]);
    expect(root.treeErrors).toEqual([]);
  });

  it('shares one request between components and reads again on invalidate', async () => {
    let calls = 0;
    let invalidate: () => void = () => undefined;
    const Count = () => {
      const result = client().useRecords({ object: 'invoice', filters: [{ field: 'status', operator: 'is', value: 'overdue' }] });
      invalidate = result.invalidate;
      return <Typography.Body>Total: {result.total}</Typography.Body>;
    };
    const Page = () => (
      <Stack>
        <Count />
        <Count />
      </Stack>
    );
    const host = await startHost({
      app: pageOf(Page),
      handlers: {
        'data.query': () => {
          calls += 1;
          return { rows: [], total: calls * 10, page: 1, pageSize: 25 };
        }
      }
    });
    const root = await host.openPage('summary');
    await root.waitFor(current => current.allByType('text').length === 2);
    expect(calls).toBe(1);
    expect(root.text()).toContain('Total: 10');

    invalidate();
    await root.waitFor(current => current.text().includes('Total: 20'));
    expect(calls).toBe(2);
  });

  it('reports a failed data hook as an error of its root', async () => {
    const Page = () => {
      client().useAggregate({ object: 'invoice', measure: { type: 'count' } });
      return <Typography.Body>Never painted</Typography.Body>;
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = host.open({ kind: 'page', slug: 'summary' });

    await root.waitFor(current => current.errors.length > 0);

    expect(root.errors).toEqual(['Todavía no está disponible.']);
  });

  it('loads every key of useAsyncCache at once', async () => {
    const started: string[] = [];
    const releases: (() => void)[] = [];
    const loaderOf = (name: string) => () =>
      new Promise<string>(resolve => {
        started.push(name);
        releases.push(() => resolve(`${name} done`));
      });
    const Page = () => {
      const { values } = client().useAsyncCache({ quote: loaderOf('quote'), weather: [loaderOf('weather'), 'Bogota'] });
      return <Typography.Body>{`${values.quote} / ${values.weather}`}</Typography.Body>;
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');

    expect(started).toEqual(['quote', 'weather']);
    releases.forEach(release => release());
    await root.waitFor(current => current.byText('quote done / weather done'));
  });

  it('writes through the bridge and answers unavailable until the host supports it', async () => {
    const host = await startHost({
      app: pageOf(() => null),
      handlers: {
        'data.update': payload => ({ record: { id: payload.recordId, values: payload.values } }),
        'action.run': payload => ({ status: payload.dryRun ? 'dry_run' : 'done', result: { key: payload.key } })
      }
    });
    const api = client();

    await expect(api.updateRecord({ object: 'invoice', id: 'inv_1', values: { status: 'paid' } })).resolves.toEqual({
      id: 'inv_1',
      values: { status: 'paid' }
    });
    await expect(api.runAction('crm.note.create', { text: 'Called' }, { dryRun: true })).resolves.toEqual({
      status: 'dry_run',
      result: { key: 'crm.note.create' }
    });
    await expect(api.createRecord({ object: 'invoice', values: {} })).rejects.toMatchObject({ code: 'unavailable' });
    await expect(api.fetch('https://api.example.com/invoices')).rejects.toMatchObject({ code: 'unavailable' });
    await expect(api.callServerFunction('src/balance.server.ts', [1])).rejects.toMatchObject({
      code: 'server_functions_unavailable'
    });
    // Each call is one request with the payload of the protocol, and nothing else crosses.
    expect(host.requests.map(request => request.method)).toEqual([
      'data.update',
      'action.run',
      'data.create',
      'fetch.signed',
      'server.call'
    ]);
    expect(host.requestsOf('action.run')).toEqual([{ key: 'crm.note.create', input: { text: 'Called' }, dryRun: true }]);
    expect(host.requestsOf('server.call')).toEqual([{ fn: 'src/balance.server.ts', args: [1] }]);
    expect(host.invalid).toEqual([]);
  });

  it('runs record batches of at most 250 and keeps going after a failed one', async () => {
    const host = await startHost({ app: pageOf(() => null) });
    const ids = Array.from({ length: 520 }, (_, index) => `rec_${index}`);
    const sizes: number[] = [];

    const summary = await client().runRecordBatches(ids, (batch, index) => {
      sizes.push(batch.length);
      if (index === 1) throw new Error('second batch failed');
    });

    expect(host.invalid).toEqual([]);
    expect(sizes).toEqual([250, 250, 20]);
    expect(summary).toMatchObject({ total: 520, succeeded: 270, failed: 250 });
    expect(summary.errors).toHaveLength(1);
  });
});

describe('root lifecycle', () => {
  it('answers a resync with a snapshot of the whole tree', async () => {
    const Page = () => (
      <Section title="Invoices">
        <Typography.Body>Overdue</Typography.Body>
      </Section>
    );
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');
    const before = root.toJSON();

    root.resync();
    await root.waitFor(current => current.snapshots === 1);

    expect(treeMessages(host, 'tree.snapshot')).toEqual([
      {
        root: root.id,
        seq: 2,
        nodes: [
          {
            id: 2,
            type: 'section',
            props: { title: 'Invoices' },
            events: [],
            children: [{ id: 1, type: 'text', props: { variant: 'body', content: 'Overdue' }, events: [], children: [] }]
          }
        ]
      }
    ]);
    expect(root.seq).toBe(2);
    expect(root.toJSON()).toEqual(before);
  });

  it('reports a render error as a root error and leaves other roots alone', async () => {
    const Broken = () => {
      throw new Error('This page is broken.');
    };
    const host = await startHost({
      app: {
        pages: {
          broken: Extensions.definePage({ name: 'Broken', Page: Broken }),
          summary: Extensions.definePage({ name: 'Summary', Page: () => <Typography.Body>Fine</Typography.Body> })
        }
      }
    });
    const healthy = await host.openPage('summary');
    const broken = host.open({ kind: 'page', slug: 'broken' });

    await broken.waitFor(current => current.errors.length > 0);

    expect(host.received).toContainEqual({
      v: 1,
      t: 'evt',
      m: 'root.error',
      p: { root: broken.id, code: 'render_error', message: 'This page is broken.' }
    });
    expect(broken.tree).toEqual([]);
    expect(healthy.byText('Fine')).toBeDefined();
    expect(healthy.errors).toEqual([]);
  });

  it('reports a surface the app does not have', async () => {
    const host = await startHost({ app: pageOf(() => null) });
    const root = host.open({ kind: 'page', slug: 'missing' });

    await root.waitFor(current => current.errors.length > 0);

    expect(root.errors).toEqual(['La app no tiene la página `missing`.']);
  });

  it('repaints with the new context and the new environment', async () => {
    const Tab = ({ recordId }: { recordId: string }) => {
      const context = client().useAppContext();
      return <Typography.Body>{`${recordId} ${context.theme} ${context.locale}`}</Typography.Body>;
    };
    const host = await startHost({
      app: { extensions: [Extensions.defineExtension({ type: 'record-widget', id: 'balance', label: 'Balance', Widget: Tab })] }
    });
    const root = await host.openExtension('balance', { record: { object: 'company', recordId: 'rec_1' } });
    expect(root.byText('rec_1 light es')).toBeDefined();

    root.setContext({ record: { object: 'company', recordId: 'rec_2' } });
    await root.waitFor(current => current.byText('rec_2 light es'));

    host.setEnvironment({ theme: 'dark', locale: 'en' });
    await root.waitFor(current => current.byText('rec_2 dark en'));
  });

  it('stops sending commits after a root closes', async () => {
    let bump: () => void = () => undefined;
    const Page = () => {
      const [count, set] = useState(0);
      bump = () => set(value => value + 1);
      return <Typography.Body>Count: {count}</Typography.Body>;
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');

    root.close();
    await host.settle();
    bump();
    await host.settle();

    expect(treeMessages(host, 'tree.commit')).toHaveLength(1);
  });
});

describe('empty roots', () => {
  it('sends an empty first commit when a root paints nothing, and nothing after that', async () => {
    let rerender: () => void = () => undefined;
    const Page = () => {
      const [, set] = useState(0);
      rerender = () => set(value => value + 1);
      return null;
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');

    rerender();
    await host.settle();

    expect(treeMessages(host, 'tree.commit')).toEqual([{ root: root.id, seq: 1, ops: [] }]);
    expect(root.tree).toEqual([]);
    expect(root.treeErrors).toEqual([]);
  });
});
