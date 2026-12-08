import { Destinations, Table, navigate, recordsQuery } from 'olibia/client';

// Con una consulta: Olibia trae las filas, las pagina y las pinta.
export const DealsTable = () => (
  <Table
    query={recordsQuery({ object: 'deal', sort: [{ field: 'amount', dir: 'desc' }], limit: 15 })}
    columns={[{ field: 'name' }, { field: 'amount', format: 'currency' }, { field: 'stage_id' }]}
    emptyTitle="Todavía no hay negocios"
    onRowClick={row => navigate(Destinations.record({ object: 'deal', recordId: row.id }))}
  />
);

const installments = [
  { id: '1', number: 1, dueDate: '2027-01-15', amount: 400000 },
  { id: '2', number: 2, dueDate: '2027-02-15', amount: 400000 },
  { id: '3', number: 3, dueDate: '2027-03-15', amount: 450000 }
];

// Con filas propias: cada una lleva su `id`.
export const InstallmentsTable = () => (
  <Table
    rows={installments}
    columns={[
      { field: 'number', label: 'Cuota' },
      { field: 'dueDate', label: 'Vence', format: 'date' },
      { field: 'amount', label: 'Monto', format: 'currency' }
    ]}
  />
);
