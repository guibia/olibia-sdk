import { Destinations, List, navigate, recordsQuery, row, template } from 'olibia/client';

export const ListSample = () => (
  <List
    query={recordsQuery({ object: 'deal', sort: [{ field: 'amount', dir: 'desc' }], limit: 5 })}
    title={row('name')}
    subtitle={template('Saldo de {{row.amount}}')}
    meta={row('amount', { format: 'currency' })}
    badge={row('stage_id')}
    emptyTitle="Todavía no hay negocios"
    onRowClick={item => navigate(Destinations.record({ object: 'deal', recordId: item.id }))}
  />
);
