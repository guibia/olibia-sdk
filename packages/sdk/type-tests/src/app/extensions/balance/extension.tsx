import { Extensions } from 'olibia';
import { Progress, Stack, Stats } from 'olibia/client';

export default Extensions.defineExtension({
  type: 'record-widget',
  id: 'balance',
  label: 'Balance',
  objects: 'company',
  Widget: ({ recordId }) => (
    <Stack gap="small">
      <Stats items={[{ label: 'Record', value: recordId }]} />
      <Progress label="Collected" value={40} max={100} shape="circle" />
    </Stack>
  )
});

Extensions.defineExtension({
  type: 'record-widget',
  id: 'broken',
  label: 'Broken',
  // @ts-expect-error a widget needs `Widget`, not `Tab`
  Tab: () => null
});
