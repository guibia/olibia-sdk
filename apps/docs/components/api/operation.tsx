import type { ReactNode } from 'react';
import { ExampleTabs, type ExampleTab } from '@/components/api/example-tabs';
import { Inline } from '@/components/api/inline';
import { SchemaTree } from '@/components/api/schema-tree';
import { getApiOperation } from '@/lib/api/data';
import { highlightCode } from '@/lib/api/highlight';
import { splitSentences } from '@/lib/api/text';
import type { ApiAuth, ApiExample, ApiOperation as Operation, ApiParameter } from '@/lib/api/types';

/** El método, en una cajita neutra con un tinte leve por método. */
export function MethodChip({ method }: { method: string }) {
  return (
    <span className="api-method" data-method={method}>
      {method}
    </span>
  );
}

/** La ruta en monoespaciada, con los parámetros destacados. */
function Path({ path }: { path: string }) {
  return (
    <code className="api-path">
      {path.split(/(\{[^}]+\})/u).map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="api-path-param">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </code>
  );
}

function Scopes({ scopes }: { scopes: string[] }) {
  return (
    <>
      {scopes.map((scope, index) => (
        <span key={scope}>
          {index > 0 ? ' y ' : null}
          <code>{scope}</code>
        </span>
      ))}
    </>
  );
}

/** Con qué se puede llamar la operación: alcances, sesión o nada, y lo que pide del rol. */
function Access({ auth }: { auth: ApiAuth }) {
  return (
    <dl className="api-access">
      {auth.mode === 'token' && auth.alternatives.length > 0 ? (
        <div>
          <dt>{auth.alternatives.length > 1 ? 'Uno de estos alcances' : 'Alcances'}</dt>
          <dd>
            {auth.alternatives.map((scopes, index) => (
              <span key={scopes.join(' ')}>
                {index > 0 ? ', o ' : null}
                <Scopes scopes={scopes} />
              </span>
            ))}
          </dd>
        </div>
      ) : null}
      {auth.mode === 'token' && auth.alternatives.length === 0 ? (
        <div>
          <dt>Alcances</dt>
          <dd>Cualquier llave o token válido.</dd>
        </div>
      ) : null}
      {auth.mode === 'session' ? (
        <div>
          <dt>Acceso</dt>
          <dd>Solo con la sesión de una persona en Olibia. No acepta una llave de API ni un token de OAuth.</dd>
        </div>
      ) : null}
      {auth.mode === 'public' ? (
        <div>
          <dt>Acceso</dt>
          <dd>No lleva llave ni token.</dd>
        </div>
      ) : null}
      {auth.role ? (
        <div>
          <dt>Permiso del rol</dt>
          <dd>{auth.role}</dd>
        </div>
      ) : null}
    </dl>
  );
}

function Parameters({ title, items }: { title: string; items: ApiParameter[] }) {
  if (items.length === 0) return null;
  return (
    <>
      <h3 className="api-heading">{title}</h3>
      <div className="table-wrap">
        <table className="api-params">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Tipo</th>
              <th>Descripción</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.name}>
                <td>
                  <code className="api-field-name">{item.name}</code>
                  {item.required ? <span className="api-field-flag">obligatorio</span> : null}
                </td>
                <td>
                  <span className="api-field-type">{item.format ? `${item.type} · ${item.format}` : item.type}</span>
                </td>
                <td>
                  <Inline text={item.description} />
                  {item.enum ? (
                    <span className="api-param-fact">
                      Valores:{' '}
                      {item.enum.map((value, index) => (
                        <span key={value}>
                          {index > 0 ? ', ' : null}
                          <code>{value}</code>
                        </span>
                      ))}
                    </span>
                  ) : null}
                  {item.default !== undefined ? (
                    <span className="api-param-fact">
                      Por defecto: <code>{item.default}</code>
                    </span>
                  ) : null}
                  {item.example !== undefined ? (
                    <span className="api-param-fact">
                      Ejemplo: <code>{item.example}</code>
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

async function toTabs(examples: ApiExample[]): Promise<ExampleTab[]> {
  return Promise.all(
    examples.map(async (example) => ({
      label: example.label,
      caption: example.caption,
      generated: example.generated,
      html: await highlightCode(example.code, example.lang),
    })),
  );
}

/** Los dos paneles de ejemplo: el pedido y la respuesta. */
async function Examples({ operation }: { operation: Operation }) {
  const [request, response] = await Promise.all([toTabs(operation.examples.request), toTabs(operation.examples.response)]);
  const isWebhook = operation.kind === 'webhook';
  return (
    <aside className="api-op-aside" aria-label="Ejemplo">
      <ExampleTabs title={isWebhook ? 'Lo que recibes' : 'Pedido'} tabs={request} />
      {response.length > 0 ? (
        <ExampleTabs title={isWebhook ? 'Lo que respondes' : 'Respuesta'} tabs={response} />
      ) : operation.response ? (
        <div className="api-example">
          <div className="api-example-head">
            <span className="api-example-title">{isWebhook ? 'Lo que respondes' : 'Respuesta'}</span>
            <span className="api-example-tab" data-active>
              {operation.response.status}
            </span>
          </div>
          <p className="api-example-empty">
            <Inline text={operation.response.description} />
          </p>
        </div>
      ) : null}
    </aside>
  );
}

interface ApiOperationProps {
  /** El `operationId` del contrato. Es también el ancla de la operación. */
  id: string;
  /** El título de la operación, que viene del MDX para que entre al índice de la página. */
  children?: ReactNode;
}

/**
 * Una operación de la referencia: ruta, descripción, acceso, parámetros,
 * cuerpo, respuesta, errores y ejemplo. Los datos salen de lo que genera
 * `pnpm --filter docs gen:api`; en el MDX solo va el título.
 */
export async function ApiOperation({ id, children }: ApiOperationProps) {
  const operation = getApiOperation(id);
  if (!operation) throw new Error(`La referencia no tiene la operación «${id}». Corre \`pnpm --filter docs gen:api\`.`);
  const isWebhook = operation.kind === 'webhook';

  return (
    <section className="api-op">
      <div className="api-op-main">
        {children}
        <p className="api-route">
          <MethodChip method={operation.method} />
          {isWebhook ? <span className="api-path">la URL de tu suscripción</span> : <Path path={operation.path} />}
          {operation.beta ? <span className="api-beta">Beta</span> : null}
        </p>
        {operation.description
          ? splitParagraphs(operation.description).map((paragraph) => (
              <p key={paragraph}>
                <Inline text={paragraph} />
              </p>
            ))
          : null}
        {operation.beta ? (
          <p className="api-field-fact">Esta operación está en beta: puede cambiar con 30 días de aviso.</p>
        ) : null}
        {isWebhook ? null : <Access auth={operation.auth} />}

        <Parameters title="Parámetros de ruta" items={operation.parameters.path} />
        <Parameters title="Parámetros de consulta" items={operation.parameters.query} />
        <Parameters title="Encabezados" items={operation.parameters.header} />

        {operation.requestBody ? (
          <>
            <h3 className="api-heading">
              {isWebhook ? 'Cuerpo de la entrega' : 'Cuerpo del pedido'}
              <span className="api-heading-meta">
                {[operation.requestBody.contentType, operation.requestBody.required ? 'obligatorio' : 'opcional'].filter(Boolean).join(' · ')}
              </span>
            </h3>
            {operation.requestBody.description ? (
              <p>
                <Inline text={operation.requestBody.description} />
              </p>
            ) : null}
            {operation.requestBody.schema ? <SchemaTree node={operation.requestBody.schema} /> : null}
          </>
        ) : null}

        {operation.response ? (
          <>
            <h3 className="api-heading">
              Respuesta
              <span className="api-heading-meta">
                {[operation.response.status, operation.response.contentType].filter(Boolean).join(' · ')}
              </span>
            </h3>
            {operation.response.description ? (
              <p>
                <Inline text={operation.response.description} />
              </p>
            ) : null}
            {operation.response.schema ? <SchemaTree node={operation.response.schema} /> : null}
            {operation.otherResponses.length > 0 ? (
              <ul className="api-errors">
                {operation.otherResponses.map((response) => (
                  <li key={response.status}>
                    <code>{response.status}</code>
                    <span>
                      <Inline text={response.description} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}

        {operation.errors.length > 0 ? (
          <>
            <h3 className="api-heading">Errores</h3>
            <ul className="api-errors">
              {operation.errors.map((error) => (
                <li key={error.status}>
                  <code>{error.status}</code>
                  <span>
                    {error.code ? (
                      <>
                        <code>{error.code}</code>{' '}
                      </>
                    ) : null}
                    <Inline text={error.description} />
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
      <Examples operation={operation} />
    </section>
  );
}

/** Las descripciones largas se parten en párrafos de hasta tres frases, para que se lean. */
function splitParagraphs(text: string): string[] {
  const sentences = splitSentences(text);
  if (sentences.length <= 3) return [text];
  const paragraphs: string[] = [];
  for (let index = 0; index < sentences.length; index += 3) paragraphs.push(sentences.slice(index, index + 3).join(' '));
  return paragraphs;
}
