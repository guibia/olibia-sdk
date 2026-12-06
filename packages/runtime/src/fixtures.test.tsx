import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  ROOT_CONTAINER,
  parseAppMessage,
  parseHostMessage,
  type NodeId,
  type SnapshotNode,
  type TreeOp
} from '@olibia-internal/protocol';
import { Badge, Button, Chart, Section, Stack, Table, Typography } from './client/components';
import { aggregateQuery, recordsQuery } from './client/helpers';
import type { DialogProps } from './client/ui';
import { Extensions, Settings } from './shared';
import { client, startHost } from './testing/support';
import { RUNTIME_VERSION } from './version';

// A real session between the runtime and a host, recorded message by message.
// The same file is checked in olibia-web against its parser and its tree
// store. To record it again: `UPDATE_FIXTURES=1 corepack pnpm --filter @olibia-internal/runtime test`.

const FIXTURE = new URL('../fixtures/sample-session.json', import.meta.url);

const settingsSchema = Settings.defineWorkspaceSchema({ days_overdue: Settings.number() });

const Summary = () => {
  const [count, setCount] = useState(0);
  return (
    <Section title="Collections" actions={<Button onClick={() => setCount(count + 1)}>Count again</Button>}>
      <Typography.Body>{`Counted ${count} times`}</Typography.Body>
      <Table
        query={recordsQuery({
          object: 'invoice',
          filters: [{ field: 'status', operator: 'is', value: 'overdue' }],
          sort: [{ field: 'due_date', dir: 'asc' }],
          limit: 10
        })}
        columns={[{ field: 'number' }, { field: 'amount', format: 'currency' }]}
        onRowClick={row => client().navigate(client().Destinations.record({ object: 'invoice', recordId: row.id }))}
      />
      <Chart kind="bar" title="Invoices per month" query={aggregateQuery({ object: 'invoice', groupBy: { field: 'due_date', grain: 'month' }, measure: { type: 'count' } })} />
    </Section>
  );
};

const Balance = ({ recordId }: { recordId: string }) => {
  const { record } = client().useRecord({ fields: ['name', 'balance'] });
  return (
    <Stack gap="small">
      <Typography.Title>{String(record?.values.name ?? recordId)}</Typography.Title>
      <Badge tone="warning">{`Balance ${String(record?.values.balance ?? 0)}`}</Badge>
    </Stack>
  );
};

const Confirmation = ({ hideDialog }: DialogProps) => (
  <Stack>
    <Typography.Body>The collection starts today.</Typography.Body>
    <Button emphasis="primary" onClick={hideDialog}>
      Start collection
    </Button>
  </Stack>
);

const Broken = () => {
  throw new Error('This page failed to render.');
};

const app = {
  catalog: 'sample-catalog',
  pages: {
    summary: Extensions.definePage({ name: 'Collections', Page: Summary }),
    broken: Extensions.definePage({ name: 'Broken', Page: Broken })
  },
  extensions: [
    Extensions.defineExtension({ type: 'record-widget', id: 'balance', label: 'Balance', objects: ['company'], Widget: Balance }),
    Extensions.defineExtension({
      type: 'record-action',
      id: 'start-collection',
      label: 'Start collection',
      objects: ['company'],
      onTrigger: async ({ recordId, object }) => {
        const api = client();
        if (!(await api.confirm({ title: 'Start collection', confirmLabel: 'Start collection' }))) return;
        await api.showDialog({ title: 'Start collection', Dialog: Confirmation, size: 'small' });
        const overdue = await api.queryRecords({ object: 'invoice', relatedTo: { object, recordId, relation: 'invoices' }, limit: 5 });
        const totals = await api.aggregateRecords({ object: 'invoice', measure: { type: 'sum', field: 'amount' } });
        await api.updateRecord({ object, id: recordId, values: { collection_status: 'started' } });
        await api.createRecord({ object: 'task', values: { title: `Call about ${overdue.total ?? 0} invoices` } });
        await api.runAction('crm.note.create', { record_id: recordId, text: `Total ${totals.total ?? 0}` });
        await api.Settings.setSettings(settingsSchema, { days_overdue: 30 });
        await api.fetch('https://api.example.com/collections', { method: 'POST', body: { recordId } }).catch(() => undefined);
        await api.callServerFunction('src/balance.server.ts', [recordId]).catch(() => undefined);
        await api.refresh();
        await api.alert({ title: 'Collection started' });
        await api.showToast({ title: 'Collection started', variant: 'success' });
      }
    })
  ]
};

const record = { object: 'company', recordId: 'rec_1' };

interface Session {
  messages: { from: 'app' | 'host'; message: unknown }[];
}

interface Envelope {
  m?: string;
  p?: { root?: string; ops?: TreeOp[]; nodes?: SnapshotNode[]; node?: NodeId };
}

/** Every node id of the session (commits, snapshots and dispatched events), passed through `idOf`. */
const mapNodeIds = (session: Session, idOf: (root: string, id: NodeId) => NodeId): Session => {
  const opOf = (root: string, op: TreeOp): TreeOp => {
    switch (op[0]) {
      case 'c':
        return ['c', idOf(root, op[1]), op[2], op[3], op[4]];
      case 'u':
        return ['u', idOf(root, op[1]), op[2], op[3], op[4]];
      case 'a':
        return ['a', idOf(root, op[1]), idOf(root, op[2])];
      case 'r':
        return ['r', idOf(root, op[1]), idOf(root, op[2])];
      case 'i':
        return ['i', idOf(root, op[1]), idOf(root, op[2]), idOf(root, op[3])];
    }
  };
  const nodeOf = (root: string, node: SnapshotNode): SnapshotNode => ({
    ...node,
    id: idOf(root, node.id),
    children: node.children.map(child => nodeOf(root, child))
  });
  const messageOf = (message: unknown): unknown => {
    const { m, p } = message as Envelope;
    const root = p?.root;
    if (!p || root === undefined) return message;
    const withPayload = (changes: object): unknown => ({ ...(message as object), p: { ...p, ...changes } });
    if (m === 'tree.commit' && p.ops) return withPayload({ ops: p.ops.map(op => opOf(root, op)) });
    if (m === 'tree.snapshot' && p.nodes) return withPayload({ nodes: p.nodes.map(node => nodeOf(root, node)) });
    if (m === 'event.dispatch' && p.node !== undefined) return withPayload({ node: idOf(root, p.node) });
    return message;
  };
  return { ...session, messages: session.messages.map(entry => ({ ...entry, message: messageOf(entry.message) })) };
};

/**
 * Node ids, renumbered per root in order of first appearance. React may throw
 * away a render that already created nodes (a suspended tree is prerendered and
 * a ping restarts it), so on a slower machine the same session can skip ids.
 * Everything else, the tree included, still has to match exactly.
 */
const withCanonicalNodeIds = (session: Session): Session => {
  const byRoot = new Map<string, Map<NodeId, NodeId>>();
  return mapNodeIds(session, (root, id) => {
    if (id === ROOT_CONTAINER) return id;
    const ids = byRoot.get(root) ?? new Map<NodeId, NodeId>();
    byRoot.set(root, ids);
    const known = ids.get(id);
    if (known !== undefined) return known;
    const next = ids.size + 1;
    ids.set(id, next);
    return next;
  });
};

const readFixture = (): Session => JSON.parse(readFileSync(FIXTURE, 'utf8')) as Session;

describe('sample session', () => {
  it('matches the recorded messages, and every message is valid for the protocol', async () => {
    const host = await startHost({
      app,
      settings: { days_overdue: 15 },
      handlers: {
        'data.get': payload => ({
          record: { id: payload.recordId, values: { name: payload.recordId === 'rec_1' ? 'Acme' : 'Globex', balance: 1200 } }
        }),
        'data.query': () => ({ rows: [{ id: 'inv_1', values: { number: 'F-001' } }], total: 1, page: 1, pageSize: 5 }),
        'data.aggregate': () => ({ points: [], total: 1200 }),
        'data.update': payload => ({ record: { id: payload.recordId, values: payload.values } }),
        'data.create': payload => ({ record: { id: 'task_1', values: payload.values } }),
        'action.run': () => ({ status: 'done', result: { id: 'note_1' } })
      }
    });

    // A page: first paint, a click that updates it and a row click that navigates.
    const page = await host.openPage('summary');
    const button = page.byType('button');
    const table = page.byType('table');
    if (!button || !table) throw new Error('The page was not rendered.');
    await page.click(button);
    await page.waitFor(current => current.byText('Counted 1 times'));
    await page.rowClick(table, { id: 'inv_1', values: { number: 'F-001' } });

    // A widget with a data hook: loading, then the record; then another record.
    const widget = await host.openExtension('balance', { record });
    await widget.waitFor(current => current.byText('Acme'));
    widget.setContext({ record: { object: 'company', recordId: 'rec_2' } });
    await widget.waitFor(current => current.byText('Globex'));

    // A hidden root buffers its commits; a resync answers with a snapshot.
    page.setVisible(false);
    await page.click(button);
    page.setVisible(true);
    await page.waitFor(current => current.byText('Counted 2 times'));
    page.resync();
    await page.waitFor(current => current.snapshots === 1);

    // An action with a confirmation, a dialog, reads, writes and messages.
    const invocation = host.invoke('start-collection', { record }, 'inv_1');
    const dialog = await host.nextDialog();
    await dialog.click(dialog.byType('button')?.id ?? 0);
    await invocation;

    // A page that fails to render, the environment, the watchdog and the end.
    const broken = host.open({ kind: 'page', slug: 'broken' });
    await broken.waitFor(current => current.errors.length > 0);
    host.setEnvironment({ theme: 'dark', locale: 'en' });
    widget.close();
    await host.ping();
    await host.dispose();

    expect(host.invalid).toEqual([]);
    for (const root of [page, widget, dialog, broken]) expect(root.treeErrors).toEqual([]);
    for (const { from, message } of host.transcript) {
      const parsed = from === 'app' ? parseAppMessage(message) : parseHostMessage(message);
      expect(parsed, JSON.stringify(message)).not.toBeNull();
    }

    const session = {
      about:
        'Una sesión real entre el runtime del SDK y un anfitrión, mensaje por mensaje. Se graba con la prueba fixtures.test.tsx del runtime y se revisa también en olibia-web.',
      protocol: PROTOCOL_VERSION,
      runtime: RUNTIME_VERSION,
      messages: host.transcript
    };
    const recorded = `${JSON.stringify(session, null, 2)}\n`;
    if (process.env.UPDATE_FIXTURES === '1' || !existsSync(FIXTURE)) writeFileSync(FIXTURE, recorded);

    expect(withCanonicalNodeIds(JSON.parse(recorded) as Session)).toEqual(withCanonicalNodeIds(readFixture()));
  });

  it('ignores gaps in node ids, and nothing else', () => {
    const fixture = readFixture();
    // What CI once recorded: a discarded render took ids 2 to 4, so the same nodes came three ids later.
    const shifted = mapNodeIds(fixture, (_root, id) => (id < 2 ? id : id + 3));
    expect(shifted).not.toEqual(fixture);
    expect(withCanonicalNodeIds(shifted)).toEqual(withCanonicalNodeIds(fixture));

    const changed = JSON.parse(JSON.stringify(fixture).replace('Counted 1 times', 'Counted 9 times')) as Session;
    expect(withCanonicalNodeIds(changed)).not.toEqual(withCanonicalNodeIds(fixture));
  });
});
