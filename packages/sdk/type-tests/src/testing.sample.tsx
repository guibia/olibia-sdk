// What a test of an app looks like. It is only type-checked here.
import { Typography } from 'olibia/client';
import { createTestHost, render, type TestRoot } from 'olibia/testing';
import collections from './app/extensions/collections/extension';
import summary from './app/pages/summary/page';

export const run = async (): Promise<TestRoot> => {
  const host = await createTestHost({
    app: { extensions: [collections], pages: { summary } },
    handlers: {
      'data.get': payload => ({ record: { id: payload.recordId, values: { name: 'Acme' } } }),
      'data.query': () => ({ rows: [], total: 0, page: 1, pageSize: 25 })
    },
    settings: { days_overdue: 30 }
  });
  const tab = await host.openExtension('collections', { record: { object: 'company', recordId: 'rec_1' } });
  await tab.waitFor(root => root.byText('Acme'));
  const button = tab.byType('button');
  if (button) await tab.click(button);
  await host.dispose();

  const { root, dispose } = await render(() => <Typography.Title>Balance in COP</Typography.Title>);
  await dispose();
  return root;
};
