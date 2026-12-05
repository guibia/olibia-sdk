import { Extensions, type RecordSurfaceProps } from 'olibia';
import { ActivityFeed, OliBrief, RecordFields, RelatedRecords, Section, StageTracker, Typography, useRecord } from 'olibia/client';

const CollectionsTab = ({ recordId, object }: RecordSurfaceProps) => {
  const { record, invalidate } = useRecord({ fields: ['name', 'balance'] });
  void invalidate;
  return (
    <Section title="Collections">
      <Typography.Title>{String(record?.values.name ?? recordId)}</Typography.Title>
      <Typography.Body>{object}</Typography.Body>
      <OliBrief />
      <StageTracker />
      <RecordFields fields={['phone', 'city']} editable columns={2} />
      <RelatedRecords relationKey="company.invoices" title="Invoices" columns={['number', 'amount']} />
      <ActivityFeed limit={5} />
    </Section>
  );
};

export default Extensions.defineExtension({
  type: 'record-tab',
  id: 'collections',
  label: 'Collections',
  icon: 'rocket',
  objects: ['company'],
  Tab: CollectionsTab
});
