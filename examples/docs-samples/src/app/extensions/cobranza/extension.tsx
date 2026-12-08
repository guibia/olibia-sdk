import { Extensions, type RecordSurfaceProps } from 'olibia';
import { Section } from 'olibia/client';
import { ActivityFeedSample } from '../../../components/activity-feed';
import { OliBriefSample } from '../../../components/oli-brief';
import { RecordFieldsSample } from '../../../components/record-fields';
import { RelatedRecordsSample } from '../../../components/related-records';
import { StageTrackerSample } from '../../../components/stage-tracker';
import { CompanyPortfolio } from '../../../guides/data-hooks';

// Monta las muestras que solo tienen sentido dentro de un registro. No sale
// en la documentación.
const Tab = ({ recordId, object }: RecordSurfaceProps) => (
  <>
    <OliBriefSample />
    <Section title="Propiedades">
      <RecordFieldsSample />
      <StageTrackerSample />
    </Section>
    <RelatedRecordsSample />
    <ActivityFeedSample />
    <CompanyPortfolio recordId={recordId} object={object} />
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
