import { Forms, showToast, useForm } from 'olibia/client';

// Un campo por cada tipo. Lo que no lleva `.optional()` es obligatorio.
const schema = {
  title: Forms.string(),
  notes: Forms.string().multiline().optional(),
  contact_email: Forms.string().email().optional(),
  amount: Forms.currency().min(1),
  installments: Forms.number().min(1).max(24).default(3),
  first_due_date: Forms.plainDate(),
  remind_at: Forms.dateTime().optional(),
  frequency: Forms.string().default('monthly'),
  channel: Forms.string().default('email'),
  notify_owner: Forms.boolean().default(true),
  owner: Forms.user().optional(),
  company: Forms.record().object('company'),
  stage: Forms.property('stage_id')
};

export const AgreementForm = () => {
  const {
    Form,
    TextInput,
    TextArea,
    CurrencyInput,
    NumberInput,
    PlainDateInput,
    DateTimeInput,
    Combobox,
    RadioGroup,
    Toggle,
    UserCombobox,
    RecordCombobox,
    PropertyInput,
    SubmitButton
  } = useForm(schema);

  return (
    <Form
      title="Acuerdo de pago"
      onSubmit={async values => {
        // `values` llega validado y con el tipo de cada campo.
        await showToast({ title: `Acuerdo de ${values.installments} cuotas registrado`, variant: 'success' });
      }}
    >
      <TextInput name="title" label="Nombre del acuerdo" />
      <TextArea name="notes" label="Notas" />
      <TextInput name="contact_email" label="Correo de contacto" type="email" />
      <CurrencyInput name="amount" label="Monto acordado" />
      <NumberInput name="installments" label="Número de cuotas" />
      <PlainDateInput name="first_due_date" label="Fecha de la primera cuota" />
      <DateTimeInput name="remind_at" label="Recordatorio" />
      <Combobox
        name="frequency"
        label="Frecuencia de pago"
        options={[
          { value: 'monthly', label: 'Mensual' },
          { value: 'biweekly', label: 'Quincenal' }
        ]}
      />
      <RadioGroup
        name="channel"
        label="Canal del recordatorio"
        options={[
          { value: 'email', label: 'Correo' },
          { value: 'whatsapp', label: 'WhatsApp' }
        ]}
      />
      <Toggle name="notify_owner" label="Avisar al responsable" />
      <UserCombobox name="owner" label="Responsable del seguimiento" />
      <RecordCombobox name="company" label="Empresa" />
      <PropertyInput name="stage" label="Etapa" />
      <SubmitButton label="Registrar acuerdo" />
    </Form>
  );
};
