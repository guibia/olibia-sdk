// `useAsyncCache` infers what each loader resolves to, also for the functions of `olibia/client`.
import {
  Typography,
  aggregateRecords,
  getRecord,
  queryRecords,
  runAction,
  useAsyncCache,
  type ActionResult,
  type AggregateData,
  type RecordRow,
  type RecordsPage
} from 'olibia/client';
import balance from './balance.server';

export const Cached = () => {
  const { values, invalidate } = useAsyncCache({
    record: [getRecord, { object: 'company', id: 'rec_1' }],
    invoices: [queryRecords, { object: 'invoice', limit: 5 }],
    totals: [aggregateRecords, { object: 'invoice', measure: { type: 'count' } }],
    note: [runAction, 'crm.note.create', { text: 'Called' }],
    balance: [balance, 'rec_1'],
    greeting: async () => 'Hello'
  });

  const record: RecordRow | null = values.record;
  const invoices: RecordsPage = values.invoices;
  const totals: AggregateData = values.totals;
  const note: ActionResult = values.note;
  const cached: boolean = values.balance.cached;
  const greeting: string = values.greeting;

  // @ts-expect-error a record is not a number
  const wrongRecord: number = values.record;
  // @ts-expect-error the greeting is a string
  const wrongGreeting: number = values.greeting;
  // @ts-expect-error there is no loader with this key
  const missing = values.other;

  invalidate('record');
  // @ts-expect-error there is no loader with this key
  invalidate('other');

  return (
    <Typography.Body>
      {[record?.id, invoices.total, totals.total, note.status, cached, greeting, wrongRecord, wrongGreeting, missing].join(' ')}
    </Typography.Body>
  );
};
