import type { RecordSurfaceProps } from 'olibia';
import { Button, Chart, Section, Table, Typography, useAggregate, useRecord, useRecords } from 'olibia/client';

// Cada lectura va en su componente: así las tres cargan a la vez.

const CompanyName = () => {
  // Sin argumentos lee el registro abierto. Solo trae los campos pedidos.
  const { record } = useRecord({ fields: ['name'] });
  return <Typography.Title>{String(record?.values.name ?? 'Empresa sin nombre')}</Typography.Title>;
};

const DealsWithBalance = ({ recordId }: { recordId: string }) => {
  const { rows, total, invalidate } = useRecords({
    object: 'deal',
    relatedTo: { object: 'company', recordId, relation: 'deals' },
    filters: [{ field: 'amount', operator: 'greater_than', value: 0 }],
    sort: [{ field: 'amount', dir: 'desc' }],
    fields: ['name', 'amount'],
    limit: 10
  });

  return (
    <Section title="Negocios con saldo" count={total} actions={<Button onClick={invalidate}>Actualizar negocios</Button>}>
      <Table
        rows={rows.map(row => ({ id: row.id, ...row.values }))}
        columns={[
          { field: 'name', label: 'Negocio' },
          { field: 'amount', label: 'Saldo', format: 'currency' }
        ]}
        emptyTitle="Esta empresa no tiene negocios con saldo"
      />
    </Section>
  );
};

const PortfolioByStage = () => {
  const { points } = useAggregate({
    object: 'deal',
    groupBy: { field: 'stage_id' },
    measure: { type: 'sum', field: 'amount' }
  });
  return <Chart kind="bar" title="Cartera por etapa" points={points} />;
};

export const CompanyPortfolio = ({ recordId }: RecordSurfaceProps) => (
  <>
    <CompanyName />
    <DealsWithBalance recordId={recordId} />
    <PortfolioByStage />
  </>
);
