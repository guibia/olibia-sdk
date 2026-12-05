import { Tab, Table, Tabs, recordsQuery } from 'olibia/client';

export const TabsSample = () => (
  <Tabs>
    <Tab label="Por monto">
      <Table
        query={recordsQuery({ object: 'deal', sort: [{ field: 'amount', dir: 'desc' }], limit: 10 })}
        columns={[{ field: 'name' }, { field: 'amount', format: 'currency' }]}
      />
    </Tab>
    <Tab label="Por nombre">
      <Table
        query={recordsQuery({ object: 'deal', sort: [{ field: 'name', dir: 'asc' }], limit: 10 })}
        columns={[{ field: 'name' }, { field: 'stage_id' }]}
      />
    </Tab>
  </Tabs>
);
