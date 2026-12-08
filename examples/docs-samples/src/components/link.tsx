import { Destinations, Link, OlibiaLink, Stack } from 'olibia/client';

export const LinkSample = ({ companyId }: { companyId: string }) => (
  <Stack gap="small">
    {/* Hacia afuera: solo a un host de `permittedHosts.links`. */}
    <Link href={`https://erp.example.com/empresas/${encodeURIComponent(companyId)}`}>Abrir en el ERP</Link>
    {/* Dentro de Olibia: a un destino. */}
    <OlibiaLink to={Destinations.record({ object: 'company', recordId: companyId })}>Abrir la empresa</OlibiaLink>
  </Stack>
);
