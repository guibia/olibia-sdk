import { z } from 'zod';
import { getActions, getApiIndex, getApiOperations, getApiSchemas } from '../data';
import type { ApiError, ApiOperation, ApiParameter } from '../data/types';
import { buildCurl, createSchemaReader, type SchemaReader } from '../lib/api-schema';
import { createSearchIndex, normalize, type SearchIndex } from '../lib/search';
import { defineTool, ToolError } from './types';

// ── Consultar la API de Olibia ──────────────────────────────────────────────

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
const RISKS = ['read', 'write', 'destructive', 'admin'] as const;

let index: SearchIndex<ApiOperation> | undefined;
let reader: SchemaReader | undefined;

const tagTitle = (slug: string): string => getApiIndex().tags.find(tag => tag.slug === slug)?.title ?? slug;

const apiSearch = (): SearchIndex<ApiOperation> => {
  index ??= createSearchIndex(
    getApiOperations().map(operation => ({
      item: operation,
      fields: [
        { text: operation.id, weight: 5 },
        { text: operation.summary, weight: 5 },
        { text: operation.path, weight: 3 },
        { text: `${operation.tag} ${tagTitle(operation.tag)}`, weight: 2 },
        { text: operation.description, weight: 1 },
        { text: `${operation.method} ${operation.auth.scopes.flat().join(' ')}`, weight: 1 }
      ]
    }))
  );
  return index;
};

const schemaReader = (): SchemaReader => {
  reader ??= createSchemaReader(getApiSchemas());
  return reader;
};

const paramsOf = (operation: ApiOperation): ApiParameter[] =>
  operation.params.flatMap(item => {
    if (typeof item !== 'number') return [item];
    const shared = getApiIndex().sharedParams[item];
    return shared ? [shared] : [];
  });

const errorsOf = (operation: ApiOperation): ApiError[] =>
  operation.errors.flatMap(item => {
    if (typeof item !== 'number') return [item];
    const shared = getApiIndex().sharedErrors[item];
    return shared ? [shared] : [];
  });

const scopesOf = (operation: ApiOperation): string[] => [...new Set(operation.auth.scopes.flat())];

const routeOf = (operation: ApiOperation): string =>
  operation.kind === 'webhook' ? `${operation.method} a la URL de tu suscripción` : `${operation.method} ${operation.path}`;

const matchesTag = (operation: ApiOperation, tag: string): boolean => {
  const wanted = normalize(tag.trim());
  return operation.tag === wanted || normalize(tagTitle(operation.tag)) === wanted;
};

const summaryShape = z.object({
  operation_id: z.string().describe('Con esto se pide el detalle en `get_api_operation`.'),
  method: z.string(),
  path: z.string(),
  summary: z.string(),
  group: z.string().describe('El grupo de la operación.'),
  scopes: z.array(z.string()).describe('Los alcances que nombra la operación.'),
  beta: z.boolean()
});

export const searchApi = defineTool({
  name: 'search_api',
  title: 'Buscar en la API',
  description:
    'Busca operaciones de la API de Olibia por tema, por ruta o por nombre, y devuelve su método, su ruta, su resumen y sus alcances. Sin `query`, lista los grupos de la API (registros, objetos, pipelines, webhooks y los demás) o, con `group`, todas las operaciones de un grupo. Úsala cuando una app, una función de servidor o una integración tenga que llamar a la API; el detalle de una operación sale con `get_api_operation`. Dentro de una app, leer y escribir registros no pasa por la API: se hace con los hooks y las funciones de `olibia/client`.',
  group: 'lookup',
  fileSystem: false,
  readOnly: true,
  input: {
    query: z.string().max(200).optional().describe('Las palabras del tema, como «crear registro», «mover de etapa» o «webhooks». Sin esto, lista los grupos.'),
    group: z.string().max(80).optional().describe('Solo las operaciones de un grupo, por su clave (`records`) o por su nombre («Registros»).'),
    method: z.enum(METHODS).optional().describe('Solo las de un método HTTP.'),
    limit: z.number().int().min(1).max(60).default(12).describe('Cuántas operaciones devolver. Por defecto, 12.')
  },
  output: {
    results: z.array(summaryShape),
    groups: z
      .array(z.object({ key: z.string(), title: z.string(), description: z.string(), operations: z.number().int() }))
      .describe('Los grupos de la API. Viene cuando no se pasó `query` ni `group`.'),
    total_operations: z.number().int(),
    base_url: z.string().describe('La dirección base de la API.'),
    next: z.string()
  },
  run: ({ query, group, method, limit }) => {
    const api = getApiIndex();
    const operations = getApiOperations();
    const filter = (operation: ApiOperation): boolean =>
      (group === undefined || matchesTag(operation, group)) && (method === undefined || operation.method === method);

    const hasQuery = query !== undefined && query.trim() !== '';
    const found = hasQuery
      ? apiSearch()
          .search(query, operations.length)
          .map(hit => hit.item)
          .filter(filter)
      : group !== undefined || method !== undefined
        ? operations.filter(filter)
        : [];
    const results = found.slice(0, limit).map(operation => ({
      operation_id: operation.id,
      method: operation.method,
      path: operation.path,
      summary: operation.summary,
      group: tagTitle(operation.tag),
      scopes: scopesOf(operation),
      beta: operation.beta === true
    }));
    const groups =
      hasQuery || group !== undefined
        ? []
        : api.tags.map(tag => ({
            key: tag.slug,
            title: tag.title,
            description: tag.description,
            operations: operations.filter(operation => operation.tag === tag.slug).length
          }));

    const more = found.length > results.length ? ` Hay ${found.length - results.length} más: sube \`limit\` o acota con \`group\`.` : '';
    const next =
      results.length > 0
        ? `Pide el detalle de la operación con \`get_api_operation\` y su \`operation_id\`.${more}`
        : groups.length > 0
          ? 'Elige un grupo y vuelve a llamar con `group`, o busca con `query`.'
          : 'Ninguna operación responde a esa búsqueda. Prueba con otras palabras, o llama sin `query` para ver los grupos.';

    const text = [
      ...(results.length > 0
        ? [`${results.length} de ${found.length} operaciones:`, results.map(result => `- \`${result.operation_id}\`: \`${result.method} ${result.path}\`. ${result.summary}${result.beta ? ' (beta)' : ''}`).join('\n')]
        : []),
      ...(groups.length > 0 ? ['Grupos de la API:', groups.map(item => `- \`${item.key}\` (${item.title}, ${item.operations}): ${item.description}`).join('\n')] : []),
      ...(results.length === 0 && groups.length === 0 ? ['Sin resultados.'] : []),
      `Base: \`${api.server}\`.`
    ].join('\n\n');

    return { data: { results, groups, total_operations: operations.length, base_url: api.server, next }, text };
  }
});

const SAMPLE_UUID = 'a3f1c2d4-5b6e-4f70-8a91-b2c3d4e5f607';

/** El valor que se usa en el ejemplo cuando el parámetro no trae uno. */
const sampleOfParameter = (parameter: ApiParameter): string => {
  if (parameter.example !== undefined) return parameter.example;
  if (parameter.default !== undefined) return parameter.default;
  const [first] = parameter.enum ?? [];
  if (first !== undefined) return first;
  if (parameter.format === 'uuid' || parameter.name === 'Idempotency-Key') return SAMPLE_UUID;
  if (parameter.format === 'date-time') return '2026-11-20T14:12:09Z';
  if (parameter.format === 'date') return '2026-11-20';
  if (parameter.type === 'integer' || parameter.type === 'number') return '1';
  if (parameter.type === 'boolean') return 'true';
  return 'valor';
};

/** La ruta con el ejemplo de cada parámetro. Sin ejemplo, la llave queda a la vista. */
const fillPath = (path: string, parameters: readonly ApiParameter[]): string =>
  path.replace(/\{([^}]+)\}/g, (match, name: string) => {
    const parameter = parameters.find(item => item.in === 'path' && item.name === name);
    return parameter?.example !== undefined ? encodeURIComponent(parameter.example) : match;
  });

const queryString = (parameters: readonly ApiParameter[]): string => {
  const pairs = parameters
    .filter(parameter => parameter.in === 'query' && parameter.required)
    .map(parameter => `${encodeURIComponent(parameter.name)}=${encodeURIComponent(sampleOfParameter(parameter))}`);
  return pairs.length > 0 ? `?${pairs.join('&')}` : '';
};

const pretty = (value: unknown): string => JSON.stringify(value, null, 2);

const accessText = (operation: ApiOperation): string => {
  const { auth } = operation;
  const lines: string[] = [];
  if (auth.mode === 'token' && auth.scopes.length > 0) {
    const sets = auth.scopes.map(scopes => scopes.map(scope => `\`${scope}\``).join(' y '));
    lines.push(`${sets.length > 1 ? 'Uno de estos alcances' : 'Alcances'}: ${sets.join(', o ')}.`);
  }
  if (auth.mode === 'token' && auth.scopes.length === 0) lines.push('Sirve cualquier llave o token válido: no exige un alcance.');
  if (auth.mode === 'session') lines.push('Solo con la sesión de una persona en Olibia. No acepta una llave de API ni un token de OAuth.');
  if (auth.mode === 'public') lines.push('No lleva llave ni token.');
  if (auth.role) lines.push(auth.role);
  return lines.join(' ');
};

export const getApiOperation = defineTool({
  name: 'get_api_operation',
  title: 'Ver una operación de la API',
  description:
    'Devuelve el detalle de una operación de la API de Olibia por su `operation_id` (el que da `search_api`): método, ruta, parámetros, el esquema del cuerpo, las respuestas con su esquema, los errores, los alcances que exige y un ejemplo con `curl`. Llámala antes de escribir una llamada a la API: no adivines rutas ni campos.',
  group: 'lookup',
  fileSystem: false,
  readOnly: true,
  input: {
    operation_id: z.string().min(1).max(120).describe('El identificador de la operación, como `createRecord` o `queryRecords`.'),
    depth: z.number().int().min(1).max(6).default(3).describe('Cuántos niveles de los esquemas se expanden. Por defecto, 3.')
  },
  output: {
    operation_id: z.string(),
    kind: z.enum(['operation', 'webhook']).describe('`webhook`: no la llamas; Olibia la manda a la URL de una suscripción.'),
    method: z.string(),
    path: z.string(),
    url: z.string().describe('La dirección completa, con la base de la API.'),
    group: z.string(),
    summary: z.string(),
    description: z.string(),
    beta: z.boolean(),
    deprecated: z.boolean(),
    access: z.object({
      mode: z.enum(['token', 'session', 'public']),
      scopes: z.array(z.array(z.string())).describe('Cada lista es una forma de cumplir: sus alcances van todos juntos.'),
      role: z.string().nullable().describe('Lo que el rol de quien llama tiene que poder.'),
      text: z.string()
    }),
    parameters: z.array(
      z.object({
        name: z.string(),
        in: z.string().describe('`path`, `query` o `header`.'),
        type: z.string(),
        required: z.boolean(),
        description: z.string(),
        values: z.array(z.string()).nullable().describe('Los valores posibles, si es una lista cerrada.'),
        default: z.string().nullable(),
        example: z.string().nullable()
      })
    ),
    request_body: z
      .object({
        required: z.boolean(),
        content_type: z.string(),
        description: z.string().nullable(),
        schema: z.string().nullable().describe('El esquema como una lista anidada de campos.'),
        example: z.string().nullable().describe('Un cuerpo de ejemplo, en JSON.')
      })
      .nullable(),
    responses: z.array(
      z.object({
        status: z.string(),
        description: z.string(),
        content_type: z.string().nullable(),
        schema: z.string().nullable(),
        example: z.string().nullable(),
        example_from_schema: z.boolean().describe('El contrato no trae ejemplo: se armó a partir del esquema.')
      })
    ),
    errors: z.array(z.object({ status: z.string(), code: z.string().nullable(), description: z.string() })),
    example: z.string().describe('El pedido de ejemplo: un `curl` o, en un webhook, lo que recibe tu URL.'),
    doc_path: z.string().describe('La página de la referencia donde está: se lee con `fetch_doc`.'),
    next: z.string()
  },
  run: ({ operation_id: operationId, depth }) => {
    const operations = getApiOperations();
    const wanted = normalize(operationId.trim());
    const operation = operations.find(item => normalize(item.id) === wanted);
    if (!operation) {
      const close = apiSearch()
        .search(operationId, 5)
        .map(hit => `\`${hit.item.id}\``);
      throw new ToolError(
        'operation_not_found',
        `No hay una operación \`${operationId}\` en la API de Olibia.`,
        close.length > 0 ? `¿Quisiste decir ${close.join(', ')}? Busca con \`search_api\`.` : 'Busca la operación con `search_api`.'
      );
    }
    const api = getApiIndex();
    const schemas = schemaReader();
    const parameters = paramsOf(operation);
    const errors = errorsOf(operation);
    const isWebhook = operation.kind === 'webhook';

    const bodyExample = operation.body
      ? (operation.body.example ?? (operation.body.schema ? schemas.sample(operation.body.schema, 'request') : undefined))
      : undefined;
    const shownHeaders = parameters
      .filter(parameter => parameter.in === 'header' && (parameter.required || parameter.name === 'Idempotency-Key'))
      .map(parameter => ({ name: parameter.name, value: sampleOfParameter(parameter) }));

    const url = `${api.server}${operation.path}`;
    const example = isWebhook
      ? [`${operation.method} /tu-ruta HTTP/1.1`, 'Content-Type: application/json', ...shownHeaders.map(header => `${header.name}: ${header.value}`), '', pretty(bodyExample ?? {})].join('\n')
      : buildCurl({
          method: operation.method,
          url: `${api.server}${fillPath(operation.path, parameters)}${queryString(parameters)}`,
          token: operation.auth.mode === 'public' ? null : operation.auth.mode === 'session' ? 'session' : 'key',
          headers: shownHeaders,
          body: operation.body && operation.body.contentType !== '' ? { contentType: operation.body.contentType, value: bodyExample } : null
        });

    const requestBody = operation.body
      ? {
          required: operation.body.required,
          content_type: operation.body.contentType,
          description: operation.body.description ?? null,
          schema: operation.body.schema ? schemas.describe(operation.body.schema, depth) : null,
          example: bodyExample === undefined ? null : pretty(bodyExample)
        }
      : null;

    const responses = operation.responses.map(response => {
      const generated = response.example === undefined && response.schema !== undefined && (response.contentType ?? '').includes('json');
      const value = response.example ?? (generated && response.schema ? schemas.sample(response.schema, 'response') : undefined);
      return {
        status: response.status,
        description: response.description,
        content_type: response.contentType ?? null,
        schema: response.schema ? schemas.describe(response.schema, depth) : null,
        example: value === undefined ? null : pretty(value),
        example_from_schema: generated && value !== undefined
      };
    });

    const access = { mode: operation.auth.mode, scopes: operation.auth.scopes, role: operation.auth.role ?? null, text: accessText(operation) };
    const docPath = `api/reference/${operation.tag}`;
    const next = isWebhook
      ? 'Esta operación no se llama: es lo que Olibia le manda a la URL de una suscripción. La página `api/webhooks-and-events` explica cómo recibirla y cómo revisar su firma.'
      : 'Escribe la llamada con este método, esta ruta y este cuerpo. Las convenciones que valen para toda la API (paginación, errores, idempotencia) están en `api/conventions`, con `fetch_doc`.';

    const parameterGroup = (title: string, place: string): string[] => {
      const items = parameters.filter(parameter => parameter.in === place);
      if (items.length === 0) return [];
      return [
        `**${title}**\n${items
          .map(item => {
            const facts = [
              item.description,
              item.enum ? `Valores: ${item.enum.map(value => `\`${value}\``).join(', ')}.` : '',
              item.default !== undefined ? `Por defecto: \`${item.default}\`.` : '',
              item.example !== undefined ? `Ejemplo: \`${item.example}\`.` : ''
            ].filter(fact => fact !== '');
            return `- \`${item.name}\` (${item.format ? `${item.type}, ${item.format}` : item.type}${item.required ? ', obligatorio' : ''})${facts.length > 0 ? `: ${facts.join(' ')}` : ''}`;
          })
          .join('\n')}`
      ];
    };

    const text = [
      `# ${operation.summary}`,
      `\`${routeOf(operation)}\` · \`${operation.id}\` · ${tagTitle(operation.tag)}${operation.beta ? ' · beta' : ''}${operation.deprecated ? ' · en retiro' : ''}`,
      operation.description,
      ...(isWebhook ? [] : [`**Acceso.** ${access.text}`]),
      ...parameterGroup('Parámetros de ruta', 'path'),
      ...parameterGroup('Parámetros de consulta', 'query'),
      ...parameterGroup('Encabezados', 'header'),
      ...(requestBody
        ? [
            `**${isWebhook ? 'Cuerpo de la entrega' : 'Cuerpo del pedido'}** (\`${requestBody.content_type}\`, ${requestBody.required ? 'obligatorio' : 'opcional'})${requestBody.description ? `\n${requestBody.description}` : ''}`,
            ...(requestBody.schema ? [requestBody.schema] : [])
          ]
        : []),
      ...responses.flatMap(response => [
        `**Respuesta \`${response.status}\`**${response.content_type ? ` (\`${response.content_type}\`)` : ''}: ${response.description}`,
        ...(response.schema ? [response.schema] : []),
        ...(response.example ? [`${response.example_from_schema ? 'Ejemplo armado a partir del esquema:' : 'Ejemplo:'}\n\`\`\`json\n${response.example}\n\`\`\``] : [])
      ]),
      ...(errors.length > 0 ? [`**Errores**\n${errors.map(error => `- \`${error.status}\`${error.code ? ` \`${error.code}\`` : ''}: ${error.description}`).join('\n')}`] : []),
      `**${isWebhook ? 'Lo que recibes' : 'Pedido de ejemplo'}**\n\`\`\`${isWebhook ? 'http' : 'bash'}\n${example}\n\`\`\``
    ]
      .filter(block => block !== '')
      .join('\n\n');

    return {
      data: {
        operation_id: operation.id,
        kind: operation.kind,
        method: operation.method,
        path: operation.path,
        url,
        group: tagTitle(operation.tag),
        summary: operation.summary,
        description: operation.description,
        beta: operation.beta === true,
        deprecated: operation.deprecated === true,
        access,
        parameters: parameters.map(parameter => ({
          name: parameter.name,
          in: parameter.in,
          type: parameter.format ? `${parameter.type} (${parameter.format})` : parameter.type,
          required: parameter.required,
          description: parameter.description,
          values: parameter.enum ?? null,
          default: parameter.default ?? null,
          example: parameter.example ?? null
        })),
        request_body: requestBody,
        responses,
        errors: errors.map(error => ({ status: error.status, code: error.code ?? null, description: error.description })),
        example,
        doc_path: docPath,
        next
      },
      text
    };
  }
});

/** Las claves que no son de Olibia: dependen del espacio. */
const KEY_PATTERNS = [
  { pattern: 'custom.{id}', what: 'Una acción personalizada del espacio. Se configura sin código, en la Apariencia de un objeto.' },
  { pattern: 'app.{slug}.{id}', what: 'Una acción que aporta una app del SDK instalada en el espacio.' }
] as const;

const operationAt = (method: string, path: string): ApiOperation | undefined =>
  getApiOperations().find(operation => operation.method === method && operation.path === path);

export const listActions = defineTool({
  name: 'list_actions',
  title: 'Listar las acciones de negocio',
  description:
    'Lista las acciones de negocio de Olibia: verbos como mover de etapa, crear una nota o enviar un correo, cada uno con su clave, lo que hace y su riesgo. Una app las corre con `runAction(key, input)` de `olibia/client`, y una integración, por la API. Úsala antes de escribir un `runAction`: la clave tiene que existir. La lista trae las acciones de Olibia que la documentación publica; las personalizadas y las de otras apps dependen de cada espacio.',
  group: 'lookup',
  fileSystem: false,
  readOnly: true,
  input: {
    risk: z.enum(RISKS).optional().describe('Solo las de un riesgo: `read`, `write`, `destructive` o `admin`.'),
    query: z.string().max(120).optional().describe('Un texto para acotar, como «tarea» o «etapa».')
  },
  output: {
    actions: z.array(
      z.object({
        key: z.string().describe('La clave: es el primer argumento de `runAction`.'),
        description: z.string(),
        risk: z.enum(RISKS),
        requires_confirmation: z.boolean().describe('Pide confirmación aunque su riesgo no la exija.')
      })
    ),
    workspace_keys: z.array(z.object({ pattern: z.string(), what: z.string() })).describe('Claves que no son de Olibia: dependen del espacio.'),
    how_to_run: z.object({ from_an_app: z.string(), from_the_api: z.string() }),
    complete: z.literal(false).describe('La lista no es el catálogo completo de un espacio.'),
    note: z.string(),
    next: z.string()
  },
  run: ({ risk, query }) => {
    const wanted = query === undefined ? '' : normalize(query.trim());
    const actions = getActions()
      .filter(action => (risk === undefined || action.risk === risk) && (wanted === '' || normalize(`${action.key} ${action.description}`).includes(wanted)))
      .map(action => ({ key: action.key, description: action.description, risk: action.risk, requires_confirmation: action.requiresConfirmation }));

    const list = operationAt('GET', '/v1/actions');
    const get = operationAt('GET', '/v1/actions/{key}');
    const run = operationAt('POST', '/v1/actions/{key}/runs');
    const named = (operation: ApiOperation | undefined, fallback: string): string =>
      operation ? `\`${operation.method} ${operation.path}\` (\`${operation.id}\`)` : `\`${fallback}\``;

    const howToRun = {
      from_an_app:
        '`await runAction(key, input)` de `olibia/client`. Corre como quien mira la app, con sus permisos. `runAction(key, input, { dryRun: true })` ensaya sin escribir. Una acción destructiva pide confirmación antes: usa `confirm`.',
      from_the_api: `${named(run, 'POST /v1/actions/{key}/runs')}, con la entrada en \`input\`. Exige el alcance \`actions:run\` y los que declara la acción.`
    };
    const note = `Esta lista trae las acciones de Olibia que la documentación publica. El catálogo completo de un espacio, con sus acciones personalizadas y las de sus apps, se lee con ${named(list, 'GET /v1/actions')}, y el esquema de entrada de una acción (\`input_schema\`), con ${named(get, 'GET /v1/actions/{key}')}.`;
    const next =
      actions.length > 0
        ? 'Usa la clave tal cual en `runAction`. La entrada de cada acción la define su `input_schema`: si no la conoces, pídesela a la persona o léela del catálogo del espacio. La página `api/actions` (`fetch_doc`) explica el riesgo y la confirmación.'
        : 'Ninguna acción de la lista responde a ese filtro. Llama sin filtros para verlas todas. Si la acción es del espacio (personalizada o de otra app), pídele la clave a la persona.';

    const text = [
      actions.length > 0 ? `${actions.length} ${actions.length === 1 ? 'acción' : 'acciones'}:` : 'Sin acciones para ese filtro.',
      ...(actions.length > 0
        ? [actions.map(action => `- \`${action.key}\` (${action.risk}${action.requires_confirmation ? ', con confirmación' : ''}): ${action.description}`).join('\n')]
        : []),
      `Claves que dependen del espacio:\n${KEY_PATTERNS.map(item => `- \`${item.pattern}\`: ${item.what}`).join('\n')}`,
      `Desde una app: ${howToRun.from_an_app}`,
      `Por la API: ${howToRun.from_the_api}`,
      note
    ].join('\n\n');

    return {
      data: { actions, workspace_keys: KEY_PATTERNS.map(item => ({ ...item })), how_to_run: howToRun, complete: false as const, note, next },
      text
    };
  }
});
