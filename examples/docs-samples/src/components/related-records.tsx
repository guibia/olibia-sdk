import { RelatedRecords } from 'olibia/client';

export const RelatedRecordsSample = () => (
  <RelatedRecords relationKey="company.deals" title="Negocios de la empresa" columns={['name', 'amount']} />
);
