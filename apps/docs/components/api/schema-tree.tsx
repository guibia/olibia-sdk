import { Inline } from '@/components/api/inline';
import type { SchemaNode } from '@/lib/api/types';

/** El tipo de un campo, con su formato y el esquema del que sale. */
function typeText(node: SchemaNode): string {
  const parts = [node.type];
  if (node.ref && !node.type.includes(node.ref)) parts.push(node.ref);
  if (node.format) parts.push(node.format);
  if (node.nullable) parts.push('o null');
  return parts.join(' · ');
}

function Values({ label, values }: { label: string; values: string[] }) {
  return (
    <p className="api-field-fact">
      {label}{' '}
      {values.map((value, index) => (
        <span key={value}>
          {index > 0 ? ', ' : null}
          <code>{value}</code>
        </span>
      ))}
    </p>
  );
}

/** Lo que se sabe de un campo además de su nombre y su tipo. */
function Facts({ node }: { node: SchemaNode }) {
  return (
    <>
      {node.description ? (
        <p className="api-field-text">
          <Inline text={node.description} />
        </p>
      ) : null}
      {node.enum ? <Values label="Valores:" values={node.enum} /> : null}
      {node.const !== undefined ? <Values label="Siempre" values={[node.const]} /> : null}
      {node.default !== undefined ? <Values label="Por defecto:" values={[node.default]} /> : null}
      {node.constraints ? <p className="api-field-fact">{`Límites: ${node.constraints.join(', ')}.`}</p> : null}
      {node.readOnly ? <p className="api-field-fact">Solo se lee: no se manda al escribir.</p> : null}
      {node.writeOnly ? <p className="api-field-fact">Solo se escribe: no vuelve en las respuestas.</p> : null}
      {node.open ? <p className="api-field-fact">Admite otros campos además de los listados.</p> : null}
      {node.recursive ? (
        <p className="api-field-fact">
          Tiene la misma forma que <code>{node.ref}</code>, que ya aparece más arriba.
        </p>
      ) : null}
      {node.truncated ? <p className="api-field-fact">El contrato define más niveles de los que se muestran aquí.</p> : null}
    </>
  );
}

/** Los hijos de un campo: sus propiedades o sus formas posibles. */
function Nested({ node }: { node: SchemaNode }) {
  if (node.children) {
    return (
      <ul className="api-fields">
        {node.children.map((child) => (
          <Field key={child.name} node={child} />
        ))}
      </ul>
    );
  }
  if (node.variants) {
    return (
      <ul className="api-fields">
        {node.variants.map((variant) => (
          <li key={variant.label} className="api-field">
            <div className="api-field-head">
              <span className="api-field-name">{variant.label}</span>
              <span className="api-field-type">{typeText({ ...variant.node, ref: undefined })}</span>
            </div>
            <Facts node={variant.node} />
            <Collapsible node={variant.node} />
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

/** Los niveles de adentro arrancan plegados. */
function Collapsible({ node }: { node: SchemaNode }) {
  const count = node.children?.length ?? node.variants?.length ?? 0;
  if (count === 0) return null;
  const noun = node.variants ? (count === 1 ? 'forma' : 'formas') : count === 1 ? 'campo' : 'campos';
  return (
    <details className="api-field-nested">
      <summary>
        <span className="api-field-toggle" aria-hidden />
        <span className="when-closed">{`Mostrar ${count} ${noun}`}</span>
        <span className="when-open">{`Ocultar ${count} ${noun}`}</span>
      </summary>
      <Nested node={node} />
    </details>
  );
}

function Field({ node }: { node: SchemaNode }) {
  return (
    <li className="api-field">
      <div className="api-field-head">
        <code className="api-field-name">{node.name}</code>
        <span className="api-field-type">{typeText(node)}</span>
        {node.required ? <span className="api-field-flag">obligatorio</span> : null}
      </div>
      <Facts node={node} />
      <Collapsible node={node} />
    </li>
  );
}

/**
 * El árbol de un esquema: el primer nivel a la vista y los de adentro
 * plegados. Los datos ya vienen resueltos del generador.
 */
export function SchemaTree({ node }: { node: SchemaNode }) {
  const hasNested = Boolean(node.children ?? node.variants);
  return (
    <div className="api-schema">
      <p className="api-schema-root">
        <span className="api-field-type">{typeText(node)}</span>
        {node.description ? (
          <>
            {' '}
            <Inline text={node.description} />
          </>
        ) : null}
      </p>
      {hasNested ? <Nested node={node} /> : <Facts node={{ ...node, description: undefined }} />}
    </div>
  );
}
