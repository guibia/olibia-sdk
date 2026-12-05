import { describe, expect, it } from 'vitest';
import { Button, Stack, Typography, showDialog, useAppContext, useRecords, type DialogProps } from './client';
import { Extensions, OlibiaError } from './index';
import { createTestHost, render } from './testing';

describe('olibia/testing', () => {
  it('renders a component to a tree and fires its events', async () => {
    const clicks: string[] = [];
    const { root, dispose } = await render(
      () => {
        const context = useAppContext();
        return (
          <Stack>
            <Typography.Body>{`Hello ${context.user.name ?? ''}`}</Typography.Body>
            <Button onClick={() => void clicks.push(context.record?.recordId ?? 'none')}>Open</Button>
          </Stack>
        );
      },
      { context: { user: { id: 'user_9', name: 'Ada' } }, rootContext: { record: { object: 'company', recordId: 'rec_7' } } }
    );

    expect(root.byText('Hello Ada')).toBeDefined();
    const button = root.byType('button');
    if (!button) throw new Error('The button was not rendered.');
    await root.click(button);
    await dispose();

    expect(clicks).toEqual(['rec_7']);
  });

  it('answers data requests with the handlers of the test', async () => {
    const { root, host, dispose } = await render(
      () => {
        const { rows, total } = useRecords({ object: 'invoice', limit: 2 });
        return <Typography.Body>{`${rows.map(row => String(row.values.number)).join(', ')} of ${total}`}</Typography.Body>;
      },
      {
        handlers: {
          'data.query': payload => ({
            rows: [
              { id: 'inv_1', values: { number: 'F-001' } },
              { id: 'inv_2', values: { number: 'F-002' } }
            ],
            total: 9,
            page: 1,
            pageSize: payload.query.limit ?? 25
          })
        }
      }
    );

    await root.waitFor(current => current.byText('F-001, F-002 of 9'));
    expect(host.requestsOf('data.query')).toEqual([{ query: { object: 'invoice', limit: 2 } }]);
    await dispose();
  });

  it('runs an action, shows its dialog and reports what it could not do', async () => {
    const Dialog = ({ hideDialog }: DialogProps) => <Button onClick={hideDialog}>Close</Button>;
    const host = await createTestHost({
      app: {
        extensions: [
          Extensions.defineExtension({
            type: 'record-action',
            id: 'review',
            label: 'Review',
            onTrigger: () => showDialog({ title: 'Review', Dialog })
          }),
          Extensions.defineExtension({
            type: 'command',
            id: 'forbidden',
            label: 'Forbidden',
            onTrigger: () => {
              throw new OlibiaError('forbidden');
            }
          })
        ]
      }
    });

    expect(host.ready?.surfaces).toEqual(['record-action:review', 'command:forbidden']);

    const invocation = host.invoke('review', { record: { object: 'company', recordId: 'rec_1' } });
    const dialog = await host.nextDialog();
    const close = dialog.byType('button');
    if (!close) throw new Error('The dialog was not rendered.');
    await dialog.click(close);
    await invocation;

    await expect(host.invoke('forbidden')).rejects.toMatchObject({ code: 'forbidden' });
    await host.dispose();
  });
});
