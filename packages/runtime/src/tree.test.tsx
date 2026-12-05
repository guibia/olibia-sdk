import { Suspense, createElement, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Badge, Button, DescriptionList, LoadingState, OlibiaLink, Link, Stack, Typography } from './client/components';
import { Destinations } from './client/helpers';
import { Extensions } from './shared';
import { startHost, treeMessages } from './testing/support';

const pageOf = (Page: () => React.ReactNode) => ({ pages: { summary: Extensions.definePage({ name: 'Summary', Page }) } });

describe('text children', () => {
  it('folds string children into the prop the catalog expects', async () => {
    const Page = () => (
      <Stack>
        <Typography.Title>Invoices of {'Acme'}</Typography.Title>
        <Button>Start collection</Button>
        <Link href="https://docs.example.com/help">Read the guide</Link>
        <OlibiaLink to={Destinations.appSettings()}>Open settings</OlibiaLink>
        <DescriptionList>
          <DescriptionList.Item label="Balance">1200</DescriptionList.Item>
          <DescriptionList.Item label="Status">
            <Badge tone="success">Up to date</Badge>
          </DescriptionList.Item>
        </DescriptionList>
      </Stack>
    );
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');

    expect(root.toJSON()).toEqual([
      {
        type: 'stack',
        props: {},
        children: [
          { type: 'text', props: { variant: 'title', content: 'Invoices of Acme' } },
          { type: 'button', props: { label: 'Start collection' } },
          { type: 'link', props: { href: 'https://docs.example.com/help', label: 'Read the guide' } },
          { type: 'link', props: { to: { kind: 'appSettings' }, label: 'Open settings' } },
          {
            type: 'descriptionList',
            props: {},
            children: [
              { type: 'descriptionItem', props: { label: 'Balance', value: '1200' } },
              {
                type: 'descriptionItem',
                props: { label: 'Status' },
                children: [{ type: 'badge', props: { tone: 'success', label: 'Up to date' } }]
              }
            ]
          }
        ]
      }
    ]);
  });

  it('folds the text of a host element and turns loose text into a text node', async () => {
    let setLabel: (label: string) => void = () => undefined;
    const Page = () => {
      const [label, set] = useState('Direct');
      setLabel = set;
      return (
        <Stack>
          {createElement('badge', { tone: 'info' }, label)}
          Loose text
        </Stack>
      );
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');

    expect(root.toJSON()).toEqual([
      {
        type: 'stack',
        props: {},
        children: [
          { type: 'badge', props: { tone: 'info', label: 'Direct' } },
          { type: 'text', props: { content: 'Loose text' } }
        ]
      }
    ]);

    setLabel('Changed');
    await root.waitFor(current => current.byText('Changed'));
    expect(treeMessages(host, 'tree.commit')[1]?.ops).toEqual([['u', root.byType('badge')?.id, { label: 'Changed' }, [], null]]);
  });
});

describe('props', () => {
  it('never sends functions, drops values that are not JSON and warns in development', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const Page = () =>
      createElement('badge', {
        label: 'Status',
        tone: null,
        when: new Date(),
        render: () => 'no',
        onClick: () => undefined
      });
    const host = await startHost({ app: pageOf(Page), dev: true });
    const root = await host.openPage('summary');

    expect(root.toJSON()).toEqual([{ type: 'badge', props: { label: 'Status' }, events: ['onClick'] }]);
    expect(host.invalid).toEqual([]);
    expect(warn.mock.calls.map(call => String(call[0]))).toEqual([
      '[olibia] La propiedad `when` de `badge` no es JSON (o pasa un tope): no viaja.',
      '[olibia] La propiedad `render` de `badge` es una función y no es un evento: no viaja.'
    ]);
    warn.mockRestore();
  });

  it('sends the new list of events when a node starts or stops listening', async () => {
    let setEnabled: (enabled: boolean) => void = () => undefined;
    const Page = () => {
      const [enabled, set] = useState(false);
      setEnabled = set;
      return <Button {...(enabled ? { onClick: () => undefined } : {})}>Save</Button>;
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');
    const button = root.byType('button');

    setEnabled(true);
    await root.waitFor(current => current.seq === 2);
    setEnabled(false);
    await root.waitFor(current => current.seq === 3);

    expect(treeMessages(host, 'tree.commit').slice(1).map(commit => commit.ops)).toEqual([
      [['u', button?.id, {}, [], ['onClick']]],
      [['u', button?.id, {}, [], []]]
    ]);
  });
});

describe('children', () => {
  it('reorders keyed children with ops the reducer accepts', async () => {
    let setOrder: (order: string[]) => void = () => undefined;
    const Page = () => {
      const [order, set] = useState(['a', 'b', 'c']);
      setOrder = set;
      return (
        <Stack>
          {order.map(key => (
            <Badge key={key}>{key}</Badge>
          ))}
        </Stack>
      );
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');
    const labels = () => root.allByType('badge').map(node => node.props.label);

    setOrder(['c', 'a', 'b', 'd']);
    await root.waitFor(current => current.seq === 2);
    expect(labels()).toEqual(['c', 'a', 'b', 'd']);

    setOrder(['d', 'b']);
    await root.waitFor(current => current.seq === 3);
    expect(labels()).toEqual(['d', 'b']);
    expect(root.treeErrors).toEqual([]);
  });

  it('removes what a suspended boundary hides and creates it again when it resolves', async () => {
    interface Resource {
      done: boolean;
      promise: Promise<void>;
      resolve: () => void;
    }
    const resources = new Map<string, Resource>();
    const resourceOf = (key: string): Resource => {
      const found = resources.get(key);
      if (found) return found;
      const created: Resource = { done: false, promise: Promise.resolve(), resolve: () => undefined };
      created.promise = new Promise<void>(done => {
        created.resolve = () => {
          created.done = true;
          done();
        };
      });
      resources.set(key, created);
      return created;
    };
    resourceOf('first').resolve();
    await resourceOf('first').promise;

    const Content = ({ id }: { id: string }) => {
      const resource = resourceOf(id);
      if (!resource.done) throw resource.promise;
      return <Typography.Body>{`Loaded ${id}`}</Typography.Body>;
    };
    let setId: (id: string) => void = () => undefined;
    const Page = () => {
      const [id, set] = useState('first');
      setId = set;
      return (
        <Stack>
          <Typography.Title>Header</Typography.Title>
          <Suspense fallback={<LoadingState label="Loading" />}>
            <Content id={id} />
          </Suspense>
        </Stack>
      );
    };
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');
    expect(root.text()).toContain('Loaded first');

    setId('second');
    await root.waitFor(current => current.byType('loading'));
    expect(root.byText('Loaded first')).toBeUndefined();
    expect(root.toJSON()).toEqual([
      {
        type: 'stack',
        props: {},
        children: [
          { type: 'text', props: { variant: 'title', content: 'Header' } },
          { type: 'loading', props: { label: 'Loading' } }
        ]
      }
    ]);

    resourceOf('second').resolve();
    await root.waitFor(current => current.byText('Loaded second'));
    expect(root.byType('loading')).toBeUndefined();
    expect(root.toJSON()).toEqual([
      {
        type: 'stack',
        props: {},
        children: [
          { type: 'text', props: { variant: 'title', content: 'Header' } },
          { type: 'text', props: { variant: 'body', content: 'Loaded second' } }
        ]
      }
    ]);
    expect(root.treeErrors).toEqual([]);
  });
});

describe('visibility', () => {
  const counterPage = () => {
    const handle: { bump: () => void } = { bump: () => undefined };
    const Page = () => {
      const [count, set] = useState(0);
      handle.bump = () => set(value => value + 1);
      return <Typography.Body>{`Count: ${count}`}</Typography.Body>;
    };
    return { Page, handle };
  };

  it('buffers commits while the root is hidden and sends them together on resume', async () => {
    const { Page, handle } = counterPage();
    const host = await startHost({ app: pageOf(Page) });
    const root = await host.openPage('summary');
    const text = root.byType('text');

    root.setVisible(false);
    await host.settle();
    handle.bump();
    await host.settle();
    handle.bump();
    await host.settle();
    expect(treeMessages(host, 'tree.commit')).toHaveLength(1);

    root.setVisible(true);
    await root.waitFor(current => current.seq === 2);

    expect(treeMessages(host, 'tree.commit')[1]).toEqual({
      root: root.id,
      seq: 2,
      ops: [
        ['u', text?.id, { content: 'Count: 1' }, [], null],
        ['u', text?.id, { content: 'Count: 2' }, [], null]
      ]
    });
    expect(treeMessages(host, 'tree.snapshot')).toEqual([]);
    expect(root.byText('Count: 2')).toBeDefined();
  });

  it('sends a snapshot on resume when the buffer passed its cap', async () => {
    const { Page, handle } = counterPage();
    const host = await startHost({ app: pageOf(Page), hiddenBufferOps: 2 });
    const root = await host.openPage('summary');

    root.setVisible(false);
    await host.settle();
    for (let round = 0; round < 3; round += 1) {
      handle.bump();
      await host.settle();
    }
    root.setVisible(true);
    await root.waitFor(current => current.snapshots === 1);

    expect(treeMessages(host, 'tree.commit')).toHaveLength(1);
    expect(treeMessages(host, 'tree.snapshot')).toEqual([
      {
        root: root.id,
        seq: 2,
        nodes: [{ id: 1, type: 'text', props: { variant: 'body', content: 'Count: 3' }, events: [], children: [] }]
      }
    ]);

    handle.bump();
    await root.waitFor(current => current.seq === 3);
    expect(root.byText('Count: 4')).toBeDefined();
    expect(root.treeErrors).toEqual([]);
  });
});
