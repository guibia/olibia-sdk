import { Extensions } from 'olibia';
import {
  Banner,
  Button,
  Chart,
  Columns,
  Column,
  DescriptionList,
  Destinations,
  Link,
  List,
  OlibiaLink,
  Section,
  Stats,
  StatusBadge,
  Tab,
  Table,
  Tabs,
  Typography,
  aggregateQuery,
  navigate,
  recordsQuery,
  row,
  template,
  useAggregate,
  useAppContext,
  useAsyncCache,
  useRecords
} from 'olibia/client';
import balance from '../../../balance.server';

const Summary = () => {
  const context = useAppContext();
  const overdue = useRecords({
    object: 'invoice',
    filters: [{ field: 'status', operator: 'is', value: 'overdue' }],
    sort: [{ field: 'due_date', dir: 'asc' }],
    limit: 10
  });
  const totals = useAggregate({ object: 'invoice', measure: { type: 'sum', field: 'amount' } });
  const { values } = useAsyncCache({ balance: [balance, 'rec_1'], greeting: async () => `Hello ${context.user.name ?? ''}` });

  return (
    <Tabs>
      <Tab label="Summary">
        <Section
          title="Overdue invoices"
          description={values.greeting}
          actions={
            <Button emphasis="secondary" icon="rocket" onClick={() => navigate(Destinations.appSettings())}>
              Open settings
            </Button>
          }
        >
          <Stats
            items={[
              { label: 'Overdue invoices', value: overdue.total },
              { label: 'Balance in COP', value: totals.total, format: 'currency' },
              { label: 'Cached', value: values.balance.cached }
            ]}
          />
          <Columns>
            <Column>
              <Chart
                kind="bar"
                title="Invoices per month"
                query={aggregateQuery({
                  object: 'invoice',
                  groupBy: { field: 'due_date', grain: 'month' },
                  measure: { type: 'count' }
                })}
              />
            </Column>
            <Column>
              <List
                rows={overdue.rows.map(invoice => ({ id: invoice.id, number: String(invoice.values.number ?? '') }))}
                title={row('number')}
                subtitle={template('Due {{row.due_date}}')}
                onRowClick={invoice => navigate(Destinations.record({ object: 'invoice', recordId: invoice.id }))}
              />
            </Column>
          </Columns>
          <Table
            query={recordsQuery({ object: 'invoice', limit: 25 })}
            columns={[{ field: 'number' }, { field: 'amount', format: 'currency' }]}
            emptyTitle="No invoices"
          />
        </Section>
      </Tab>
      <Tab label="Help">
        <Banner tone="info" title="Collections">
          Follow up every overdue invoice.
        </Banner>
        <DescriptionList>
          <DescriptionList.Item label="Person">{context.user.name ?? 'Unknown'}</DescriptionList.Item>
          <DescriptionList.Item label="Status">
            <StatusBadge tone="success">Up to date</StatusBadge>
          </DescriptionList.Item>
        </DescriptionList>
        <Typography.Caption>Read more in the guide.</Typography.Caption>
        <Link href="https://docs.example.com/collections">Open the guide</Link>
        <OlibiaLink to={Destinations.appPage('summary')}>Back to the summary</OlibiaLink>
        {/* @ts-expect-error the app has no page with this slug */}
        <OlibiaLink to={Destinations.appPage('missing')}>Missing</OlibiaLink>
        {/* @ts-expect-error `kind` is required */}
        <Chart points={[{ label: 'May', value: 3 }]} />
        {/* @ts-expect-error the tone is not one of the catalog */}
        <Banner tone="purple">Not a tone</Banner>
        {/* @ts-expect-error the operator is not one of the views */}
        <Table columns={[{ field: 'number' }]} query={recordsQuery({ object: 'invoice', filters: [{ field: 'a', operator: 'like' }] })} />
      </Tab>
    </Tabs>
  );
};

export default Extensions.definePage({ name: 'Collections', icon: 'rocket', variant: 'full', Page: Summary });
