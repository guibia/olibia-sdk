// Convierte el contrato de la API (`openapi/olibia-v1.openapi.yaml`) en el
// índice que consultan `search_api`, `get_api_operation` y `list_actions`.
//
// El índice es compacto: cada operación guarda sus parámetros ya resueltos y
// sus esquemas con las referencias sin expandir; los esquemas con nombre van
// una sola vez. `get_api_operation` los expande al responder.
//
// Nada interno pasa: las descripciones se limpian frase por frase y las claves
// `x-*` del contrato (entre ellas `x-ticket` y `x-internal-notes`) no se copian.

import { createSanitizer, firstSentence } from './sanitize.mjs';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const SCHEMA_REF = '#/components/schemas/';
/** Un ejemplo de respuesta más largo que esto no se guarda: se arma del esquema al responder. */
const MAX_RESPONSE_EXAMPLE = 1500;
const MAX_REQUEST_EXAMPLE = 4000;

/** Lo que el rol tiene que poder, dicho en palabras. Las claves son las de `x-permissions`. */
const ROLE_PERMISSIONS = {
  'apps:use': 'abrir apps publicadas',
  'apps:create': 'crear apps',
  'apps:publish': 'publicar sus propias apps sin aprobación',
  'apps:approve': 'aprobar y publicar las apps de cualquiera',
  'apps:manage': 'administrar las apps del espacio',
  'apps:develop': 'desarrollar apps del SDK',
  'apps:logs': 'ver los registros de una app',
  'api_keys:manage': 'administrar las llaves de API',
  'webhooks:manage': 'administrar webhooks',
  'connections:manage': 'administrar las conexiones del espacio'
};

/** El nombre de una etiqueta como parte de una ruta. Igual que en el sitio de documentación. */
export const slugOf = name =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-|-$/gu, '');

const stringify = value => (typeof value === 'string' ? value : JSON.stringify(value));

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Las claves de un esquema que llevan otros esquemas adentro. */
const SCHEMA_MAPS = ['properties', 'patternProperties', '$defs'];
const SCHEMA_LISTS = ['oneOf', 'anyOf', 'allOf', 'prefixItems'];
const SCHEMA_SINGLES = ['items', 'additionalProperties', 'not'];
/** La única clave `x-*` del contrato que se guarda: la descripción de cada valor de un `enum`. */
const ENUM_DESCRIPTIONS = 'x-enumDescriptions';
/** Lo que no aporta a quien consulta y solo pesa. */
const DROPPED_SCHEMA_KEYS = new Set(['examples', 'externalDocs', 'xml', 'discriminator']);

export const EVENTS_TAG = 'event-types';

export const buildApi = document => {
  const sanitizer = createSanitizer();
  const { clean } = sanitizer;
  const warnings = [];

  const lookup = ref => {
    if (!ref.startsWith('#/')) throw new Error(`Referencia externa no admitida: ${ref}`);
    let node = document;
    for (const part of ref.slice(2).split('/')) {
      node = node?.[part.replace(/~1/gu, '/').replace(/~0/gu, '~')];
    }
    if (node === undefined) throw new Error(`Referencia rota: ${ref}`);
    return node;
  };

  /** Sigue un `$ref` hasta su valor. Las claves que lo acompañan ganan sobre las del referido. */
  const deref = node => {
    let current = node;
    const overrides = {};
    const seen = new Set();
    while (isObject(current) && typeof current.$ref === 'string') {
      if (seen.has(current.$ref)) throw new Error(`Referencia circular directa: ${current.$ref}`);
      seen.add(current.$ref);
      const { $ref, ...siblings } = current;
      for (const [key, sibling] of Object.entries(siblings)) if (!(key in overrides)) overrides[key] = sibling;
      current = lookup($ref);
    }
    return isObject(current) ? { ...current, ...overrides } : current;
  };

  /** Un esquema listo para guardar: sin claves internas y con sus textos limpios. */
  const cleanSchema = (schema, where) => {
    if (!isObject(schema)) return schema;
    const result = {};
    for (const [key, value] of Object.entries(schema)) {
      if (key === ENUM_DESCRIPTIONS && isObject(value)) {
        // Lo que significa cada valor de una lista cerrada: es público y se guarda.
        const described = Object.entries(value).flatMap(([name, text]) => {
          const description = clean(text, where);
          return description ? [[name, description]] : [];
        });
        if (described.length > 0) result.enumDescriptions = Object.fromEntries(described);
        continue;
      }
      if (key.startsWith('x-') || DROPPED_SCHEMA_KEYS.has(key)) continue;
      if (key === 'description') {
        const description = clean(value, where);
        if (description) result.description = description;
      } else if (key === '$ref') {
        if (typeof value === 'string' && !value.startsWith(SCHEMA_REF)) {
          // Una referencia a otra parte del contrato se resuelve acá mismo.
          Object.assign(result, cleanSchema(lookup(value), where));
        } else {
          result.$ref = value;
        }
      } else if (SCHEMA_MAPS.includes(key) && isObject(value)) {
        result[key] = Object.fromEntries(Object.entries(value).map(([name, child]) => [name, cleanSchema(child, where)]));
      } else if (SCHEMA_LISTS.includes(key) && Array.isArray(value)) {
        result[key] = value.map(child => cleanSchema(child, where));
      } else if (SCHEMA_SINGLES.includes(key) && isObject(value)) {
        result[key] = cleanSchema(value, where);
      } else {
        result[key] = value;
      }
    }
    return result;
  };

  const server = list => {
    const first = (list ?? [])[0];
    if (!first) return '';
    return first.url.replace(/\{([^}]+)\}/gu, (_match, name) => first.variables?.[name]?.default ?? `{${name}}`);
  };
  const defaultServer = server(document.servers);

  const roleSentence = (permissions, where) => {
    if (!Array.isArray(permissions) || permissions.length === 0) return undefined;
    const phrases = permissions.map(key => {
      if (typeof key === 'string' && ROLE_PERMISSIONS[key]) return ROLE_PERMISSIONS[key];
      warnings.push(`${where}: permiso de rol sin traducción (${stringify(key)})`);
      return undefined;
    });
    if (phrases.some(phrase => phrase === undefined)) return 'El rol de quien llama tiene que tener el permiso que esta operación exige.';
    const list = phrases.length > 1 ? `${phrases.slice(0, -1).join(', ')} o ${phrases.at(-1)}` : phrases[0];
    return `El rol de quien llama tiene que poder ${list}${phrases.length > 1 ? ', según el caso' : ''}.`;
  };

  const authOf = (operation, where) => {
    const security = operation.security ?? document.security ?? [];
    const role = roleSentence(operation['x-permissions'], where);
    if (security.length === 0) return { mode: 'public', scopes: [], ...(role ? { role } : {}) };

    const tokenRequirements = security.filter(requirement => !('userSession' in requirement));
    const seen = new Set();
    const alternatives = [];
    for (const requirement of tokenRequirements) {
      const scopes = [...new Set(Object.values(requirement).flat())];
      const key = scopes.join(' ');
      if (seen.has(key)) continue;
      seen.add(key);
      alternatives.push(scopes);
    }
    return {
      mode: tokenRequirements.length === 0 ? 'session' : 'token',
      scopes: alternatives.filter(scopes => scopes.length > 0),
      ...(role ? { role } : {})
    };
  };

  const parameterOf = (input, where) => {
    const parameter = deref(input);
    const schema = deref(parameter.schema ?? {}) ?? {};
    const types = Array.isArray(schema.type) ? schema.type.filter(type => type !== 'null') : [schema.type ?? 'string'];
    const item = {
      name: parameter.name,
      in: parameter.in,
      type: schema.type === 'array' ? `array de ${deref(schema.items ?? {})?.type ?? 'string'}` : types.join(' | '),
      required: parameter.required === true,
      description: clean(parameter.description, where)
    };
    if (schema.format) item.format = schema.format;
    if (schema.enum) item.enum = schema.enum.map(stringify);
    if (schema.default !== undefined) item.default = stringify(schema.default);
    const example = parameter.example ?? schema.example;
    if (example !== undefined) item.example = stringify(example);
    return item;
  };

  const mediaOf = content => {
    const entries = Object.entries(content ?? {});
    if (entries.length === 0) return undefined;
    const [contentType, media] = entries.find(([type]) => type.includes('json')) ?? entries[0];
    return { contentType, media };
  };

  /** El primer ejemplo que trae el contrato para un cuerpo, si trae alguno. */
  const exampleOf = media => {
    if (!media) return undefined;
    if (media.example !== undefined) return media.example;
    const [first] = Object.values(media.examples ?? {});
    return first === undefined ? undefined : deref(first)?.value;
  };

  const fits = (value, limit) => value !== undefined && JSON.stringify(value).length <= limit;

  const operationOf = ({ method, path, operation, kind, tag }) => {
    const where = operation.operationId;
    const params = (operation.parameters ?? []).map(parameter => parameterOf(parameter, where));
    const auth = authOf(operation, where);

    const body = operation.requestBody ? deref(operation.requestBody) : undefined;
    const bodyMedia = mediaOf(body?.content);

    const responses = Object.entries(operation.responses ?? {}).map(([status, input]) => {
      const response = deref(input);
      const found = mediaOf(response.content);
      return { status, description: clean(response.description, where), contentType: found?.contentType, media: found?.media };
    });
    const successes = responses.filter(response => /^[23]/u.test(response.status));
    const errors = responses
      .filter(response => /^[45]/u.test(response.status))
      .map(response => {
        const description = firstSentence(response.description);
        // El código del ejemplo se guarda solo si es el único posible: cuando la
        // frase nombra varios códigos, ya los dice ella.
        const example = response.media?.example?.error?.code;
        const named = (description.match(/`[a-z]+(?:_[a-z]+)+`/gu) ?? []).map(token => token.slice(1, -1));
        const code = example && named.every(token => token === example) ? example : undefined;
        return { status: response.status, ...(code ? { code } : {}), description };
      });

    // Lo que la descripción repite del acceso ya lo dice el bloque de acceso de la operación.
    const description = clean(operation.description, where)
      .replace(/(?:^|\s)Solo con la sesión de una persona: no acepta[^.]*\./u, '')
      .replace(/(?:^|\s)No exige ningún alcance: sirve cualquier token válido\./u, '')
      .trim();

    const result = {
      id: operation.operationId,
      kind,
      method,
      path,
      tag,
      summary: clean(operation.summary, where),
      description,
      ...(operation['x-beta'] === true ? { beta: true } : {}),
      ...(operation.deprecated ? { deprecated: true } : {}),
      auth,
      params,
      responses: successes.map(response => {
        const example = exampleOf(response.media);
        return {
          status: response.status,
          description: response.description,
          ...(response.contentType ? { contentType: response.contentType } : {}),
          ...(response.media?.schema ? { schema: cleanSchema(response.media.schema, where) } : {}),
          ...(fits(example, MAX_RESPONSE_EXAMPLE) ? { example } : {})
        };
      }),
      errors
    };
    if (body) {
      const example = exampleOf(bodyMedia?.media);
      const bodyDescription = clean(body.description, where);
      result.body = {
        required: body.required === true,
        contentType: bodyMedia?.contentType ?? '',
        ...(bodyDescription ? { description: bodyDescription } : {}),
        ...(bodyMedia?.media?.schema ? { schema: cleanSchema(bodyMedia.media.schema, where) } : {}),
        ...(fits(example, MAX_REQUEST_EXAMPLE) ? { example } : {})
      };
    }
    return result;
  };

  // Las operaciones, en el orden del contrato.
  const operations = [];
  const tagNames = new Set();
  for (const [path, item] of Object.entries(document.paths ?? {})) {
    for (const method of METHODS) {
      const operation = item[method];
      if (!operation) continue;
      if (!operation.operationId) throw new Error(`Operación sin operationId: ${method.toUpperCase()} ${path}`);
      const tagName = operation.tags?.[0];
      if (!tagName) throw new Error(`Operación sin etiqueta: ${operation.operationId}`);
      tagNames.add(tagName);
      operations.push(
        operationOf({
          method: method.toUpperCase(),
          path,
          operation: { ...operation, parameters: [...(item.parameters ?? []), ...(operation.parameters ?? [])] },
          kind: 'operation',
          tag: slugOf(tagName)
        })
      );
    }
  }

  // La entrega de un evento a la URL de quien se suscribe (sección `webhooks`).
  for (const item of Object.values(document.webhooks ?? {})) {
    for (const method of METHODS) {
      if (!item[method]) continue;
      operations.push(operationOf({ method: method.toUpperCase(), path: '', operation: item[method], kind: 'webhook', tag: EVENTS_TAG }));
    }
  }

  const ids = new Set();
  for (const operation of operations) {
    if (ids.has(operation.id)) throw new Error(`operationId repetido: ${operation.id}`);
    ids.add(operation.id);
  }

  const declared = (document.tags ?? []).map(tag => tag.name);
  const tags = [...declared, ...[...tagNames].filter(name => !declared.includes(name))]
    .filter(name => tagNames.has(name))
    .map(name => {
      const tag = (document.tags ?? []).find(item => item.name === name) ?? { name };
      return {
        slug: slugOf(name),
        name,
        title: tag['x-displayName'] ?? name,
        description: clean(tag.description, `tag ${name}`)
      };
    });
  if (operations.some(operation => operation.kind === 'webhook')) {
    tags.push({
      slug: EVENTS_TAG,
      name: 'Event types',
      title: 'Tipos de evento',
      description: 'La entrega de un evento a la URL de una suscripción. No la llamas: Olibia la manda.'
    });
  }

  const eventTypeSchema = document.components?.schemas?.EventType;
  const eventTypeNames =
    eventTypeSchema?.enum ??
    [...new Set((eventTypeSchema?.description ?? '').match(/`[a-z_]+(?:\.[a-z_]+)+`/gu) ?? [])].map(token => token.slice(1, -1));
  const eventTypes = eventTypeNames.map(name => {
    const description = clean(eventTypeSchema?.[ENUM_DESCRIPTIONS]?.[name], `event ${name}`);
    return { name, ...(description ? { description } : {}) };
  });

  const oauthFlows = document.components?.securitySchemes?.oauth2?.flows ?? {};
  const scopes = Object.entries(Object.values(oauthFlows)[0]?.scopes ?? {}).map(([name, description]) => ({
    name,
    description: clean(description, `scope ${name}`)
  }));

  const schemas = Object.fromEntries(
    Object.entries(document.components?.schemas ?? {}).map(([name, schema]) => [name, cleanSchema(schema, `schema ${name}`)])
  );

  // Los mismos parámetros y los mismos errores se repiten en cientos de
  // operaciones: van una vez en una tabla y cada operación guarda su posición.
  const share = key => {
    const counts = new Map();
    for (const operation of operations) {
      for (const item of operation[key]) {
        const text = JSON.stringify(item);
        counts.set(text, (counts.get(text) ?? 0) + 1);
      }
    }
    const table = [...counts].filter(([, count]) => count > 1).map(([text]) => text);
    const position = new Map(table.map((text, index) => [text, index]));
    for (const operation of operations) {
      operation[key] = operation[key].map(item => position.get(JSON.stringify(item)) ?? item);
    }
    return table.map(text => JSON.parse(text));
  };
  const sharedParams = share('params');
  const sharedErrors = share('errors');

  return {
    data: {
      info: { title: clean(document.info?.title ?? '', 'info'), version: document.info?.version ?? '' },
      server: defaultServer,
      tags,
      scopes,
      eventTypes,
      sharedParams,
      sharedErrors,
      operations,
      schemas
    },
    dropped: sanitizer.dropped,
    warnings
  };
};
