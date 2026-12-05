import { TextBlock } from 'olibia/client';

export const TextBlockSample = ({ overdue }: { overdue: boolean }) => (
  <TextBlock variant={overdue ? 'body' : 'note'}>
    {overdue ? 'Esta empresa tiene facturas vencidas.' : 'Esta empresa está al día.'}
  </TextBlock>
);
