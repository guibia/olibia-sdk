import { ActivityFeed, Section } from 'olibia/client';

export const ActivityFeedSample = () => (
  <Section title="Actividad reciente" collapsible>
    <ActivityFeed limit={5} />
  </Section>
);
