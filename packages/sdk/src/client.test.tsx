import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { FakeHost, sdkGlobal, type ClientApi } from '@olibia-internal/runtime';
import * as client from './client';
import { Extensions, Settings as SharedSettings, UnavailableError, isOlibiaError } from './index';

const hosts: FakeHost[] = [];

afterEach(async () => {
  await Promise.all(hosts.splice(0).map(host => host.dispose()));
});

const startHost = async (options: Parameters<typeof FakeHost.start>[0]): Promise<FakeHost> => {
  const host = await FakeHost.start(options);
  hosts.push(host);
  return host;
};

const pageOf = (Page: () => React.ReactNode) => ({ pages: { summary: Extensions.definePage({ name: 'Summary', Page }) } });

const keysOf = (value: object): string[] => Object.keys(value).sort();

describe('olibia/client outside Olibia', () => {
  it('fails with the unavailable error for what needs the runtime', () => {
    expect(sdkGlobal()).toBeUndefined();
    expect(() => client.useAppContext()).toThrowError(UnavailableError);
    expect(() => client.Typography.Title({ children: 'Title' })).toThrowError(UnavailableError);
    expect(() => client.showToast({ title: 'Saved' })).toThrowError(/olibia\/testing/);
    expect(() => client.Settings.getSettings(SharedSettings.defineWorkspaceSchema({}))).toThrowError(UnavailableError);
  });

  it('keeps working for what only builds values', () => {
    expect(client.recordsQuery({ object: 'invoice', limit: 5 })).toEqual({ $query: 'records', spec: { object: 'invoice', limit: 5 } });
    expect(client.aggregateQuery({ object: 'invoice', measure: { type: 'count' } })).toEqual({
      $query: 'aggregate',
      spec: { object: 'invoice', measure: { type: 'count' } }
    });
    expect(client.row('amount', { format: 'currency', fallback: '0' })).toEqual({ $ref: 'row.amount', format: 'currency', fallback: '0' });
    expect(client.template('{{row.name}}')).toEqual({ $tpl: '{{row.name}}' });
    expect(client.Destinations.record({ object: 'company', recordId: 'rec_1' }, { tab: 'collections' })).toEqual({
      kind: 'record',
      object: 'company',
      recordId: 'rec_1',
      tab: 'collections'
    });
    expect(client.Destinations.appSettings()).toEqual({ kind: 'appSettings' });
    expect(client.Forms.string().optional().multiline().def).toEqual({ kind: 'string', optional: true, multiline: true });
    expect(client.Forms.record().object('invoice').def).toMatchObject({ kind: 'record', object: 'invoice' });
  });
});

describe('olibia/client inside Olibia', () => {
  it('exports exactly what the runtime puts in its global', async () => {
    await startHost({ app: pageOf(() => null) });
    const real: ClientApi | undefined = sdkGlobal()?.client;
    if (!real) throw new Error('The runtime did not set its global.');

    expect(keysOf(client)).toEqual(keysOf(real));
    expect(keysOf(client.Typography)).toEqual(keysOf(real.Typography));
    expect(keysOf(client.Settings)).toEqual(keysOf(real.Settings));
    expect(keysOf(client.Destinations)).toEqual(keysOf(real.Destinations));
    expect(keysOf(client.Forms)).toEqual(keysOf(real.Forms));
    expect(typeof client.DescriptionList.Item).toBe('function');
  });

  it('renders an app written against the proxies', async () => {
    const { Section, Typography, Button, Badge, useRecord, showToast, useForm, Forms } = client;
    const submitted: unknown[] = [];
    const schema = { reason: Forms.string() };
    const Tab = ({ recordId }: { recordId: string }) => {
      const { record } = useRecord({ fields: ['name'] });
      const { Form, SubmitButton, TextInput } = useForm(schema);
      return (
        <Section title="Collections" actions={<Button onClick={() => showToast({ title: 'Started', variant: 'success' })}>Start</Button>}>
          <Typography.Title>{`${String(record?.values.name)} (${recordId})`}</Typography.Title>
          <Badge tone="warning">At risk</Badge>
          <Form onSubmit={values => void submitted.push(values)}>
            <TextInput name="reason" label="Reason" />
            <SubmitButton label="Save reason" />
          </Form>
        </Section>
      );
    };
    const host = await startHost({
      app: { extensions: [Extensions.defineExtension({ type: 'record-tab', id: 'collections', label: 'Collections', Tab })] },
      handlers: { 'data.get': payload => ({ record: { id: payload.recordId, values: { name: 'Acme' } } }) }
    });
    const root = await host.openExtension('collections', { record: { object: 'company', recordId: 'rec_1' } });
    await root.waitFor(current => current.byText('Acme (rec_1)'));

    const button = root.byType('button');
    const form = root.byType('form');
    if (!button || !form) throw new Error('The tab was not rendered.');
    await root.click(button);
    await root.submit(form, { reason: 'Late payment' });

    expect(host.toasts).toEqual([{ title: 'Started', variant: 'success' }]);
    expect(submitted).toEqual([{ reason: 'Late payment' }]);
    expect(root.treeErrors).toEqual([]);
    expect(root.toJSON()).toEqual([
      {
        type: 'section',
        props: { title: 'Collections' },
        children: [
          { type: 'text', props: { variant: 'title', content: 'Acme (rec_1)' } },
          { type: 'badge', props: { tone: 'warning', label: 'At risk' } },
          {
            type: 'form',
            props: { submitLabel: 'Save reason' },
            events: ['onSubmit'],
            children: [{ type: 'field', props: { key: 'reason', label: 'Reason', required: true, input: 'text' }, events: ['onChange'] }]
          },
          { type: '#slot', props: { name: 'actions' }, children: [{ type: 'button', props: { label: 'Start' }, events: ['onClick'] }] }
        ]
      }
    ]);
  });

  it('passes the error code of a request through the proxies', async () => {
    await startHost({ app: pageOf(() => null) });

    const error: unknown = await client.fetch('https://api.example.com/invoices').then(
      () => null,
      (reason: unknown) => reason
    );

    expect(isOlibiaError(error) && error.code).toBe('unavailable');
    expect(error).toBeInstanceOf(UnavailableError);
  });

  it('gives every form control the catalog lists', async () => {
    const components = JSON.parse(readFileSync(new URL('../components.json', import.meta.url), 'utf8')) as {
      exports: Record<string, { type: string; from?: string }>;
    };
    let formKeys: string[] = [];
    const Page = () => {
      formKeys = Object.keys(client.useForm({ reason: client.Forms.string() }));
      return null;
    };
    const host = await startHost({ app: pageOf(Page) });
    await host.openPage('summary');

    const fromForm = Object.entries(components.exports)
      .filter(([, target]) => target.from === 'useForm')
      .map(([name]) => name);
    const topLevel = Object.entries(components.exports)
      .filter(([, target]) => target.from === undefined)
      .map(([name]) => name);

    expect(formKeys.sort()).toEqual([...fromForm, 'Form', 'change', 'submit'].sort());
    for (const name of topLevel) {
      const [group, member] = name.split('.');
      const exported = (client as Record<string, unknown>)[group ?? ''];
      expect(member ? (exported as Record<string, unknown>)[member] : exported, name).toBeTypeOf('function');
    }
  });
});
