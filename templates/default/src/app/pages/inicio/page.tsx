import { Extensions } from 'olibia';
import { Destinations, Section, Stats, Table, navigate, recordsQuery, useAggregate } from 'olibia/client';

// Una página de la app: aparece en la pantalla Apps. Su dirección termina con el
// nombre de esta carpeta.
const Page = () => {
  // Un conteo que pide la app. El lugar muestra la carga mientras llega.
  const companies = useAggregate({ object: 'company', measure: { type: 'count' } });

  return (
    <Section title="Empresas">
      <Stats items={[{ label: 'Empresas en el espacio', value: companies.total, format: 'number' }]} />
      {/* La consulta la corre Olibia: las filas se pintan sin pasar por el código de la app. */}
      <Table
        query={recordsQuery({ object: 'company', sort: [{ field: 'name', dir: 'asc' }], limit: 20 })}
        columns={[{ field: 'name' }]}
        emptyTitle="Todavía no hay empresas"
        onRowClick={row => navigate(Destinations.record({ object: 'company', recordId: row.id }))}
      />
    </Section>
  );
};

export default Extensions.definePage({
  name: '__APP_NAME__',
  icon: 'building',
  Page
});
