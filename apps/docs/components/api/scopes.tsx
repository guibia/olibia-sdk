import { Inline } from '@/components/api/inline';
import { Table } from '@/components/mdx/blocks';
import { getApiIndex } from '@/lib/api/data';

/**
 * El catálogo de alcances, tal como lo declara el contrato de la API. Se usa
 * en las páginas escritas con `<ApiScopes />`: así la tabla no se copia a
 * mano y cambia sola al regenerar la referencia.
 */
export function ApiScopes() {
  const { scopes } = getApiIndex();
  return (
    <Table>
      <thead>
        <tr>
          <th>Alcance</th>
          <th>Qué deja hacer</th>
        </tr>
      </thead>
      <tbody>
        {scopes.map((scope) => (
          <tr key={scope.name}>
            <td>
              <code>{scope.name}</code>
            </td>
            <td>
              <Inline text={scope.description} />
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
