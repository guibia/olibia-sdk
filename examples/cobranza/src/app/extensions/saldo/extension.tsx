import { Extensions, type RecordSurfaceProps } from 'olibia';
import { Banner, Link, Stack, Stats, useAsyncCache } from 'olibia/client';
import { ERP_SITE, getErpBalance } from '../../../lib/erp';

// Un widget del resumen de la ficha de una empresa: hasta 360 px de alto, sin
// secciones ni pestañas. Trae el saldo con una llamada firmada al ERP.
const Widget = ({ recordId }: RecordSurfaceProps) => {
  const { values } = useAsyncCache({ erp: [getErpBalance, recordId] });
  const result = values.erp;

  if (result.status === 'unavailable') {
    return (
      <Banner tone="info" title="Saldo del ERP">
        Todavía no está disponible en una app publicada. En el modo desarrollador ya funciona.
      </Banner>
    );
  }
  if (result.status === 'failed') {
    return (
      <Banner tone="warning" title="No se pudo leer el saldo">
        El ERP no respondió. Vuelve a intentarlo en unos minutos.
      </Banner>
    );
  }
  return (
    <Stack gap="small">
      <Stats
        items={[
          { label: 'Saldo pendiente', value: result.balance.balance, format: 'currency' },
          { label: 'Facturas vencidas', value: result.balance.overdueInvoices, format: 'number' }
        ]}
      />
      <Link href={`${ERP_SITE}/empresas/${encodeURIComponent(recordId)}`}>Abrir en el ERP</Link>
    </Stack>
  );
};

export default Extensions.defineExtension({
  type: 'record-widget',
  id: 'saldo',
  label: 'Saldo',
  icon: 'coins',
  objects: ['company'],
  Widget
});
