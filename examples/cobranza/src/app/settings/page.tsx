import { Settings } from 'olibia';
import { Section, Settings as AppSettings } from 'olibia/client';
import schema from './schema';

// La página de ajustes. Cada cambio se guarda solo: no hay botón.
const Page = () => {
  const { Form, NumberInput, Toggle, TextInput } = AppSettings.useForm(schema);
  return (
    <Section title="Acuerdos de pago" description="Valen para todo el espacio.">
      <Form>
        <NumberInput name="default_installments" label="Cuotas que se proponen en un plan" />
        <Toggle name="notify_owner" label="Avisar al responsable cuando se registra un acuerdo" />
        <TextInput name="erp_account" label="Cuenta del ERP" />
      </Form>
    </Section>
  );
};

export default Settings.defineWorkspacePage(schema, Page);
