import { Settings } from 'olibia';
import { Section, Settings as ClientSettings } from 'olibia/client';
import schema from './schema';

const SettingsPage = () => {
  const { Form, TextInput, NumberInput, Toggle } = ClientSettings.useForm(schema);
  return (
    <Section title="Collections">
      <Form>
        <TextInput name="api_host" label="API host" />
        <NumberInput name="days_overdue" label="Days overdue" />
        <Toggle name="notify" label="Notify the owner" />
        {/* @ts-expect-error `notify` is not a text setting */}
        <TextInput name="notify" label="Notify" />
      </Form>
    </Section>
  );
};

export default Settings.defineWorkspacePage(schema, SettingsPage);
