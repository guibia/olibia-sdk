import { useState } from 'react';
import { Extensions, isOlibiaError, type RecordSurfaceProps } from 'olibia';
import { ActivityFeed, Banner, Forms, OliBrief, RecordFields, Section, Settings, Table, Typography, useForm } from 'olibia/client';
import buildPaymentPlan, { type PaymentPlan } from '../../../lib/payment-plan.server';
import settingsSchema from '../../settings/schema';

// Una pestaña en la ficha de una empresa: una columna de secciones.

const DEFAULT_INSTALLMENTS = 3;

const planSchema = {
  amount: Forms.currency().min(1),
  installments: Forms.number().min(1).max(24),
  first_due_date: Forms.plainDate()
};

type PlanState =
  | { status: 'empty' }
  | { status: 'ready'; plan: PaymentPlan }
  /** Las funciones de servidor todavía no corren en una app subida. */
  | { status: 'unavailable' }
  | { status: 'failed' };

const PaymentPlanSection = ({ recordId }: { recordId: string }) => {
  const settings = Settings.useSettings(settingsSchema);
  const [state, setState] = useState<PlanState>({ status: 'empty' });
  const { Form, CurrencyInput, NumberInput, PlainDateInput, SubmitButton } = useForm(planSchema, {
    installments: settings.default_installments ?? DEFAULT_INSTALLMENTS
  });

  return (
    <Section title="Plan de pagos" description="Reparte un saldo en cuotas mensuales.">
      <Form
        onSubmit={async values => {
          try {
            // Parece una función cualquiera, pero corre en el servidor.
            const plan = await buildPaymentPlan({
              recordId,
              amount: values.amount,
              installments: values.installments,
              firstDueDate: values.first_due_date
            });
            setState({ status: 'ready', plan });
          } catch (error) {
            const unavailable = isOlibiaError(error) && error.code === 'server_functions_unavailable';
            setState({ status: unavailable ? 'unavailable' : 'failed' });
          }
        }}
      >
        <CurrencyInput name="amount" label="Saldo a repartir" />
        <NumberInput name="installments" label="Número de cuotas" />
        <PlainDateInput name="first_due_date" label="Fecha de la primera cuota" />
        <SubmitButton label="Calcular plan" />
      </Form>

      {state.status === 'ready' && (
        <>
          <Table
            rows={state.plan.installments.map(installment => ({ id: String(installment.number), ...installment }))}
            columns={[
              { field: 'number', label: 'Cuota' },
              { field: 'dueDate', label: 'Vence', format: 'date' },
              { field: 'amount', label: 'Monto', format: 'currency' }
            ]}
          />
          <Typography.Caption>{`Calculado por ${state.plan.preparedBy}.`}</Typography.Caption>
        </>
      )}
      {state.status === 'unavailable' && (
        <Banner tone="info" title="El plan de pagos todavía no está disponible">
          Se calcula en el servidor, que llega con una próxima versión de Olibia.
        </Banner>
      )}
      {state.status === 'failed' && (
        <Banner tone="error" title="No se pudo calcular el plan">
          Revisa el saldo y la fecha, y vuelve a intentarlo.
        </Banner>
      )}
    </Section>
  );
};

const Tab = ({ recordId }: RecordSurfaceProps) => (
  <>
    <OliBrief />
    <Section title="Empresa">
      <RecordFields fields={['name']} />
    </Section>
    <PaymentPlanSection recordId={recordId} />
    <Section title="Actividad reciente" collapsible>
      <ActivityFeed limit={5} />
    </Section>
  </>
);

export default Extensions.defineExtension({
  type: 'record-tab',
  id: 'cobranza',
  label: 'Cobranza',
  icon: 'wallet',
  objects: ['company'],
  Tab
});
