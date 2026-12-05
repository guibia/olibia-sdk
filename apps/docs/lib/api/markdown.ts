import type { ApiAuth, ApiOperation, ApiParameter, ApiTagData, SchemaNode } from '@/lib/api/types';

/**
 * La versión en Markdown de una página de la referencia, para los agentes y
 * para «Copiar página»: cada operación es un título con su método, su ruta,
 * sus parámetros, sus esquemas y sus ejemplos en bloques de código.
 */

const cell = (text: string) => text.replace(/\|/gu, '\\|').replace(/\n/gu, ' ');

function accessLine(auth: ApiAuth): string[] {
  const lines: string[] = [];
  if (auth.mode === 'token' && auth.alternatives.length > 0) {
    const sets = auth.alternatives.map((scopes) => scopes.map((scope) => `\`${scope}\``).join(' y '));
    lines.push(`**${sets.length > 1 ? 'Uno de estos alcances' : 'Alcances'}:** ${sets.join(', o ')}`);
  }
  if (auth.mode === 'token' && auth.alternatives.length === 0) lines.push('**Alcances:** cualquier llave o token válido.');
  if (auth.mode === 'session') lines.push('**Acceso:** solo con la sesión de una persona en Olibia. No acepta una llave de API ni un token de OAuth.');
  if (auth.mode === 'public') lines.push('**Acceso:** no lleva llave ni token.');
  if (auth.role) lines.push(`**Permiso del rol:** ${auth.role}`);
  return lines;
}

function parameterTable(title: string, items: ApiParameter[]): string[] {
  if (items.length === 0) return [];
  const rows = items.map((item) => {
    const facts = [
      item.description,
      item.enum ? `Valores: ${item.enum.map((value) => `\`${value}\``).join(', ')}.` : '',
      item.default !== undefined ? `Por defecto: \`${item.default}\`.` : '',
      item.example !== undefined ? `Ejemplo: \`${item.example}\`.` : '',
    ].filter(Boolean);
    return `| \`${item.name}\` | ${item.format ? `${item.type} (${item.format})` : item.type} | ${item.required ? 'Sí' : 'No'} | ${cell(facts.join(' '))} |`;
  });
  return [`**${title}**`, ['| Nombre | Tipo | Obligatorio | Descripción |', '| --- | --- | --- | --- |', ...rows].join('\n')];
}

function typeText(node: SchemaNode): string {
  const parts = [node.type];
  if (node.ref && !node.type.includes(node.ref)) parts.push(node.ref);
  if (node.format) parts.push(node.format);
  if (node.nullable) parts.push('o null');
  return parts.join(', ');
}

function factsOf(node: SchemaNode): string {
  return [
    node.description ?? '',
    node.enum ? `Valores: ${node.enum.map((value) => `\`${value}\``).join(', ')}.` : '',
    node.const !== undefined ? `Siempre \`${node.const}\`.` : '',
    node.default !== undefined ? `Por defecto: \`${node.default}\`.` : '',
    node.constraints ? `Límites: ${node.constraints.join(', ')}.` : '',
    node.recursive ? `Tiene la misma forma que \`${node.ref}\`, que ya aparece más arriba.` : '',
    node.truncated ? 'El contrato define más niveles.' : '',
    node.open ? 'Admite otros campos.' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** El árbol de un esquema como una lista anidada. */
function schemaList(node: SchemaNode, depth = 0): string[] {
  const indent = '  '.repeat(depth);
  const lines: string[] = [];
  for (const child of node.children ?? []) {
    const facts = factsOf(child);
    lines.push(`${indent}- \`${child.name}\` (${typeText(child)}${child.required ? ', obligatorio' : ''})${facts ? `: ${facts}` : ''}`);
    lines.push(...schemaList(child, depth + 1));
  }
  for (const variant of node.variants ?? []) {
    const facts = factsOf(variant.node);
    lines.push(`${indent}- Forma \`${variant.label}\` (${typeText({ ...variant.node, ref: undefined })})${facts ? `: ${facts}` : ''}`);
    lines.push(...schemaList(variant.node, depth + 1));
  }
  return lines;
}

function schemaBlock(title: string, meta: string, description: string | undefined, schema: SchemaNode | undefined): string[] {
  const blocks = [`**${title}**${meta ? ` (${meta})` : ''}`];
  const intro = [description, schema ? `Tipo: ${typeText(schema)}.` : '', schema?.description].filter(Boolean).join(' ');
  if (intro) blocks.push(intro);
  const list = schema ? schemaList(schema) : [];
  if (list.length > 0) blocks.push(list.join('\n'));
  return blocks;
}

function operationToMarkdown(operation: ApiOperation): string {
  const isWebhook = operation.kind === 'webhook';
  const route = isWebhook ? `\`${operation.method}\` a la URL de tu suscripción` : `\`${operation.method} ${operation.path}\``;
  const blocks: string[] = [
    `## ${operation.summary}`,
    `${route} · \`${operation.id}\`${operation.beta ? ' · Beta' : ''}`,
    operation.description,
    ...(isWebhook ? [] : [accessLine(operation.auth).join('  \n')]),
    ...parameterTable('Parámetros de ruta', operation.parameters.path),
    ...parameterTable('Parámetros de consulta', operation.parameters.query),
    ...parameterTable('Encabezados', operation.parameters.header),
  ];

  if (operation.requestBody) {
    const { contentType, required, description, schema } = operation.requestBody;
    const meta = [contentType ? `\`${contentType}\`` : '', required ? 'obligatorio' : 'opcional'].filter(Boolean).join(', ');
    blocks.push(...schemaBlock(isWebhook ? 'Cuerpo de la entrega' : 'Cuerpo del pedido', meta, description, schema));
  }
  if (operation.response) {
    const { status, contentType, description, schema } = operation.response;
    const meta = [`\`${status}\``, contentType ? `\`${contentType}\`` : ''].filter(Boolean).join(', ');
    blocks.push(...schemaBlock('Respuesta', meta, description, schema));
    if (operation.otherResponses.length > 0) {
      blocks.push(operation.otherResponses.map((response) => `- \`${response.status}\`: ${response.description}`).join('\n'));
    }
  }
  if (operation.errors.length > 0) {
    blocks.push(
      '**Errores**',
      operation.errors.map((error) => `- \`${error.status}\`${error.code ? ` \`${error.code}\`` : ''}: ${error.description}`).join('\n'),
    );
  }

  for (const example of operation.examples.request) {
    blocks.push(`**${isWebhook ? 'Lo que recibes' : 'Pedido'}**${example.caption ? ` (${example.caption})` : ''}`, `\`\`\`${example.lang}\n${example.code}\n\`\`\``);
  }
  for (const example of operation.examples.response) {
    blocks.push(
      `**Respuesta \`${example.label}\`**${example.generated ? ' (ejemplo armado a partir del esquema)' : ''}`,
      `\`\`\`${example.lang}\n${example.code}\n\`\`\``,
    );
  }
  return blocks.filter(Boolean).join('\n\n');
}

/** Las operaciones de una página de la referencia, una tras otra. */
export function operationsToMarkdown(tag: ApiTagData): string {
  return tag.operations.map(operationToMarkdown).join('\n\n');
}
