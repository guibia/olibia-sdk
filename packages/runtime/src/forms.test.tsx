import { describe, expect, it } from 'vitest';
import { Forms, parseForm } from './client/formSchema';
import { Section, Typography } from './client/components';
import { Extensions, Settings } from './shared';
import { client, startHost, treeMessages } from './testing/support';

const pageOf = (Page: () => React.ReactNode) => ({ pages: { summary: Extensions.definePage({ name: 'Summary', Page }) } });

const schema = {
  reason: Forms.string().multiline(),
  amount: Forms.currency().min(1),
  due: Forms.plainDate().optional(),
  notify: Forms.boolean(),
  owner: Forms.user().optional(),
  website: Forms.string().url().optional()
};

describe('parseForm', () => {
  it('keeps valid values and leaves empty optional fields out', () => {
    expect(parseForm(schema, { reason: 'Late payment', amount: 1200, due: '', notify: true }, 'es')).toEqual({
      values: { reason: 'Late payment', amount: 1200, notify: true },
      errors: {}
    });
  });

  it('reports what is missing or out of range in the language of the person', () => {
    expect(parseForm(schema, { amount: 0, due: 'tomorrow', website: 'acme' }, 'es').errors).toEqual({
      reason: 'Completa este campo.',
      amount: 'El mínimo es 1.',
      due: 'Elige una fecha válida.',
      website: 'Escribe una dirección que empiece por https://.'
    });
    expect(parseForm(schema, { amount: 5 }, 'en-US').errors).toEqual({ reason: 'Fill in this field.' });
  });

  it('reads an untouched boolean as false', () => {
    expect(parseForm({ notify: Forms.boolean() }, {}, 'es')).toEqual({ values: { notify: false }, errors: {} });
  });
});

describe('useForm', () => {
  const formPage = (onSubmit: (values: unknown) => void | Promise<void>, expose?: (api: { submit: () => Promise<void>; change: (name: 'reason' | 'amount', value: string | number | null) => void }) => void) => {
    const Page = () => {
      const form = client().useForm(schema, { amount: 500 }, values =>
        values.reason === 'forbidden' ? { reason: 'Choose another reason.' } : undefined
      );
      expose?.({ submit: form.submit, change: form.change });
      const { Form, SubmitButton, TextArea, CurrencyInput, PlainDateInput, Toggle, UserCombobox, TextInput } = form;
      return (
        <Form title="Start collection" onSubmit={onSubmit}>
          <TextArea name="reason" label="Reason" />
          <CurrencyInput name="amount" label="Amount" />
          <PlainDateInput name="due" label="Due date" />
          <Toggle name="notify" label="Notify the owner" />
          <UserCombobox name="owner" label="Owner" />
          <TextInput name="website" label="Website" />
          <SubmitButton label="Start collection" />
        </Form>
      );
    };
    return Page;
  };

  it('describes the form and its fields with the catalog props', async () => {
    const host = await startHost({ app: pageOf(formPage(() => undefined)) });
    const root = await host.openPage('summary');

    expect(root.toJSON()).toEqual([
      {
        type: 'form',
        props: { title: 'Start collection', submitLabel: 'Start collection' },
        events: ['onSubmit'],
        children: [
          { type: 'field', props: { key: 'reason', label: 'Reason', required: true, input: 'long_text' }, events: ['onChange'] },
          {
            type: 'field',
            props: { key: 'amount', label: 'Amount', required: true, input: 'currency', min: 1, defaultValue: 500 },
            events: ['onChange']
          },
          { type: 'field', props: { key: 'due', label: 'Due date', required: false, input: 'date' }, events: ['onChange'] },
          { type: 'field', props: { key: 'notify', label: 'Notify the owner', required: false, input: 'switch' }, events: ['onChange'] },
          { type: 'field', props: { key: 'owner', label: 'Owner', required: false, input: 'user' }, events: ['onChange'] },
          {
            type: 'field',
            props: { key: 'website', label: 'Website', required: false, input: 'text', format: 'url' },
            events: ['onChange']
          }
        ]
      }
    ]);
  });

  it('validates on submit, shows the errors on the fields and clears them when the person edits', async () => {
    const submitted: unknown[] = [];
    const host = await startHost({ app: pageOf(formPage(values => void submitted.push(values))) });
    const root = await host.openPage('summary');
    const form = root.byType('form');
    const reason = root.find(node => node.props.key === 'reason');
    if (!form || !reason) throw new Error('The form was not rendered.');

    await root.submit(form, { amount: 500 });
    await root.waitFor(current => current.find(node => node.props.key === 'reason')?.props.error);
    expect(submitted).toEqual([]);
    expect(treeMessages(host, 'tree.commit').at(-1)?.ops).toEqual([
      ['u', reason.id, { error: 'Completa este campo.' }, [], null]
    ]);

    await root.change(reason, 'Late payment');
    await root.waitFor(current => current.find(node => node.props.key === 'reason')?.props.error === undefined);

    await root.submit(form, { reason: 'Late payment', amount: 500, notify: true, due: '' });
    expect(submitted).toEqual([{ reason: 'Late payment', amount: 500, notify: true }]);
  });

  it('applies the validation of the app after the one of the schema', async () => {
    const submitted: unknown[] = [];
    const host = await startHost({ app: pageOf(formPage(values => void submitted.push(values))) });
    const root = await host.openPage('summary');
    const form = root.byType('form');
    if (!form) throw new Error('The form was not rendered.');

    await root.submit(form, { reason: 'forbidden', amount: 500 });
    await root.waitFor(current => current.byText('Choose another reason.'));

    expect(submitted).toEqual([]);
  });

  it('sets a value from code and submits from code', async () => {
    const submitted: unknown[] = [];
    let api: { submit: () => Promise<void>; change: (name: 'reason' | 'amount', value: string | number | null) => void } | undefined;
    const host = await startHost({
      app: pageOf(
        formPage(
          values => void submitted.push(values),
          exposed => {
            api = exposed;
          }
        )
      )
    });
    const root = await host.openPage('summary');
    const reason = root.find(node => node.props.key === 'reason');

    api?.change('reason', 'Set by the app');
    await root.waitFor(current => current.find(node => node.props.key === 'reason')?.props.assign);
    expect(treeMessages(host, 'tree.commit').at(-1)?.ops).toEqual([
      ['u', reason?.id, { assign: { rev: 1, value: 'Set by the app' } }, [], null]
    ]);

    await api?.submit();
    expect(submitted).toEqual([{ reason: 'Set by the app', amount: 500, notify: false }]);

    // What the person types afterwards wins over what the app had set.
    const form = root.byType('form');
    if (!form || !reason) throw new Error('The form was not rendered.');
    await root.change(reason, 'Typed by the person');
    await root.submit(form, { reason: 'Typed by the person', amount: 500 });
    expect(submitted.at(-1)).toEqual({ reason: 'Typed by the person', amount: 500, notify: false });
  });
});

describe('settings', () => {
  const settingsSchema = Settings.defineWorkspaceSchema({
    api_host: Settings.string(),
    days_overdue: Settings.number(),
    notify: Settings.boolean()
  });

  it('reads the settings of the workspace and repaints when they change', async () => {
    const Page = () => {
      const settings = client().Settings.useSettings(settingsSchema);
      return <Typography.Body>{`${settings.api_host ?? 'none'} / ${settings.days_overdue ?? 'none'} / ${String(settings.notify)}`}</Typography.Body>;
    };
    const host = await startHost({ app: pageOf(Page), settings: { api_host: 'api.example.com' } });
    const root = await host.openPage('summary');
    await root.waitFor(current => current.byText('api.example.com / none / null'));

    await client().Settings.setSettings(settingsSchema, { days_overdue: 30, notify: true });
    await root.waitFor(current => current.byText('api.example.com / 30 / true'));

    expect(host.requestsOf('settings.set')).toEqual([
      { key: 'days_overdue', value: 30 },
      { key: 'notify', value: true }
    ]);
    await expect(client().Settings.getSettings(settingsSchema)).resolves.toEqual({
      api_host: 'api.example.com',
      days_overdue: 30,
      notify: true
    });
  });

  it('saves each change of the settings page by itself', async () => {
    const SettingsPage = () => {
      const { Form, TextInput, NumberInput, Toggle } = client().Settings.useForm(settingsSchema);
      return (
        <Section title="Collections">
          <Form>
            <TextInput name="api_host" label="API host" />
            <NumberInput name="days_overdue" label="Days overdue" />
            <Toggle name="notify" label="Notify the owner" />
          </Form>
        </Section>
      );
    };
    const host = await startHost({
      app: {
        pages: { summary: Extensions.definePage({ name: 'Summary', Page: () => null }) },
        settings: { page: Settings.defineWorkspacePage(settingsSchema, SettingsPage) }
      },
      settings: { days_overdue: 15 }
    });
    const root = await host.openSettings();
    await root.waitFor(current => current.byType('form'));

    expect(root.toJSON()).toEqual([
      {
        type: 'section',
        props: { title: 'Collections' },
        children: [
          {
            type: 'form',
            props: { autosave: true },
            children: [
              { type: 'field', props: { key: 'api_host', label: 'API host', required: false, input: 'text' }, events: ['onChange'] },
              {
                type: 'field',
                props: { key: 'days_overdue', label: 'Days overdue', required: false, input: 'number', defaultValue: 15 },
                events: ['onChange']
              },
              { type: 'field', props: { key: 'notify', label: 'Notify the owner', required: false, input: 'switch' }, events: ['onChange'] }
            ]
          }
        ]
      }
    ]);

    const field = root.find(node => node.props.key === 'days_overdue');
    if (!field) throw new Error('The field was not rendered.');
    await root.change(field, 45);
    await host.waitFor(() => host.storedSettings.days_overdue === 45);

    expect(host.requestsOf('settings.set')).toEqual([{ key: 'days_overdue', value: 45 }]);
  });
});
