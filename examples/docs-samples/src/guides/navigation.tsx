import { Button, Destinations, OlibiaLink, Stack, navigate } from 'olibia/client';

export const NavigationSample = ({ companyId }: { companyId: string }) => (
  <Stack gap="small">
    {/* A un registro, en una de sus pestañas. */}
    <OlibiaLink to={Destinations.record({ object: 'company', recordId: companyId }, { tab: 'cobranza' })}>
      Ver la cobranza de la empresa
    </OlibiaLink>
    {/* A una página de la app, por el nombre de su carpeta. */}
    <OlibiaLink to={Destinations.appPage('resumen')}>Abrir el resumen de cobranza</OlibiaLink>
    {/* Desde el código, por ejemplo al terminar una acción. */}
    <Button onClick={() => navigate(Destinations.appSettings())}>Abrir ajustes</Button>
  </Stack>
);
