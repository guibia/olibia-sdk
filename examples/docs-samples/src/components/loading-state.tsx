import { LoadingState } from 'olibia/client';

export const LoadingStateSample = ({ calculating }: { calculating: boolean }) =>
  calculating ? <LoadingState label="Calculando el plan de pagos" /> : <LoadingState variant="skeleton" />;
