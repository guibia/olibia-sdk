// Convierte el contrato en el modelo que usa el sitio: etiquetas, operaciones,
// árboles de esquema y ejemplos. Todo lo que el sitio pinta sale de acá.

import { buildCurl, buildHttpRequest, fillPath, pretty, queryString } from './curl.mjs';
import { createSanitizer, firstSentence } from './sanitize.mjs';
import { createResolver, createSampler, createTreeBuilder } from './schema.mjs';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/** Lo que quien llama tiene que poder, dicho en palabras. Las claves son las de `x-permissions`. */
const ROLE_PERMISSIONS = {
  'apps:use': 'abrir apps publicadas',
  'apps:create': 'crear apps',
  'apps:publish': 'publicar sus propias apps sin aprobación',
  'apps:approve': 'aprobar y publicar las apps de cualquiera',
  'apps:manage': 'administrar las apps del espacio',
  'apps:logs': 'ver los registros de una app',
  'api_keys:manage': 'administrar las llaves de API',
  'webhooks:manage': 'administrar webhooks',
  'connections:manage': 'administrar las conexiones del espacio',
};

/** Claves que no se marcan en el rol: las decide «Quién construye apps» del espacio. */
const POLICY_PERMISSIONS = new Set(['apps:create', 'apps:publish', 'apps:approve']);

export const slugOf = (name) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-|-$/gu, '');

const stringify = (value) => (typeof value === 'string' ? value : JSON.stringify(value));

/**
 * El permiso de rol de una operación, dicho en una frase. `missing` trae las
 * claves de `x-permissions` que todavía no tienen su frase en
 * `ROLE_PERMISSIONS`. Es la misma frase en la referencia y en el contrato que
 * sirve el sitio: las claves del rol nunca salen tal cual.
 */
export function roleSentenceOf(permissions) {
  if (!Array.isArray(permissions) || permissions.length === 0) return { sentence: undefined, missing: [] };
  const phrases = permissions.map((key) => (typeof key === 'string' ? ROLE_PERMISSIONS[key] : undefined));
  const missing = permissions.filter((_key, index) => phrases[index] === undefined);
  if (missing.length > 0) return { sentence: 'El rol de quien llama tiene que tener el permiso que esta operación exige.', missing };
  const list = phrases.length > 1 ? `${phrases.slice(0, -1).join(', ')} o ${phrases.at(-1)}` : phrases[0];
  const byCase = phrases.length > 1 ? ', según el caso' : '';
  if (permissions.every((key) => POLICY_PERMISSIONS.has(key))) {
    return {
      sentence: `Quien llama tiene que poder ${list}${byCase}: lo decide «Quién construye apps» del espacio, y quien administra el espacio siempre puede.`,
      missing: [],
    };
  }
  return { sentence: `El rol de quien llama tiene que poder ${list}${byCase}.`, missing: [] };
}

export function buildModel(document) {
  const { deref } = createResolver(document);
  const sanitizer = createSanitizer();
  const { clean } = sanitizer;
  const tree = createTreeBuilder({ deref, clean });
  const sample = createSampler({ deref });
  const warnings = [];

  const server = (list) => {
    const first = (list ?? [])[0];
    if (!first) return '';
    return first.url.replace(/\{([^}]+)\}/gu, (_match, name) => first.variables?.[name]?.default ?? `{${name}}`);
  };
  const defaultServer = server(document.servers);

  function roleSentence(permissions, where) {
    const { sentence, missing } = roleSentenceOf(permissions);
    for (const key of missing) warnings.push(`${where}: permiso de rol sin traducción (${stringify(key)})`);
    return sentence;
  }

  function authOf(operation, where) {
    const security = operation.security ?? document.security ?? [];
    const role = roleSentence(operation['x-permissions'], where);
    if (security.length === 0) return { mode: 'public', alternatives: [], ...(role ? { role } : {}) };

    const tokenRequirements = security.filter((requirement) => !('userSession' in requirement));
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
      alternatives: alternatives.filter((scopes) => scopes.length > 0),
      ...(role ? { role } : {}),
    };
  }

  function parameterOf(input, where) {
    const { value: parameter } = deref(input);
    const schema = deref(parameter.schema ?? {}).value ?? {};
    const types = Array.isArray(schema.type) ? schema.type.filter((type) => type !== 'null') : [schema.type ?? 'string'];
    const item = {
      name: parameter.name,
      in: parameter.in,
      type: schema.type === 'array' ? `array de ${deref(schema.items ?? {}).value?.type ?? 'string'}` : types.join(' | '),
      required: parameter.required === true,
      description: clean(parameter.description, where),
    };
    if (schema.format) item.format = schema.format;
    if (schema.enum) item.enum = schema.enum.map(stringify);
    if (schema.default !== undefined) item.default = stringify(schema.default);
    const example = parameter.example ?? schema.example;
    if (example !== undefined) item.example = stringify(example);
    return item;
  }

  /** El valor que se usa en un ejemplo cuando el parámetro no trae uno. */
  const sampleOfParameter = (input) => {
    const { value: parameter } = deref(input);
    return parameter.example ?? sample(parameter.schema ?? {}, 'request');
  };

  function mediaOf(content) {
    const entries = Object.entries(content ?? {});
    if (entries.length === 0) return undefined;
    const [contentType, media] = entries.find(([type]) => type.includes('json')) ?? entries[0];
    return { contentType, media, others: entries.map(([type]) => type).filter((type) => type !== contentType) };
  }

  /** Los ejemplos de un cuerpo: los del contrato o, si no hay, uno fabricado del esquema. */
  function examplesOf(media, mode) {
    if (!media) return [];
    if (media.example !== undefined) return [{ label: '', value: media.example, generated: false }];
    const named = Object.entries(media.examples ?? {});
    if (named.length > 0) {
      return named.map(([key, example]) => ({
        label: key,
        caption: deref(example).value?.summary,
        value: deref(example).value?.value,
        generated: false,
      }));
    }
    if (!media.schema) return [];
    const value = sample(media.schema, mode);
    return value === undefined ? [] : [{ label: '', value, generated: true }];
  }

  function responseOf(status, input, where) {
    const { value: response } = deref(input);
    const found = mediaOf(response.content);
    return {
      status,
      description: clean(response.description, where),
      contentType: found?.contentType,
      media: found?.media,
    };
  }

  function operationOf({ method, path, operation, kind }) {
    const where = operation.operationId;
    const parameters = (operation.parameters ?? []).map((parameter) => ({
      ...parameterOf(parameter, where),
      sample: sampleOfParameter(parameter),
    }));
    const byPlace = (place) => parameters.filter((parameter) => parameter.in === place);
    const strip = ({ sample: _sample, in: _in, ...parameter }) => parameter;

    const auth = authOf(operation, where);
    const body = operation.requestBody ? deref(operation.requestBody).value : undefined;
    const bodyMedia = mediaOf(body?.content);
    const requestExamples = examplesOf(bodyMedia?.media, 'request');

    const responses = Object.entries(operation.responses ?? {}).map(([status, response]) => responseOf(status, response, where));
    const successes = responses.filter((response) => /^[23]/u.test(response.status));
    const main = successes.find((response) => response.media?.schema) ?? successes[0];

    const errors = responses
      .filter((response) => /^[45]/u.test(response.status))
      .map((response) => {
        const description = firstSentence(response.description);
        // El código del ejemplo se muestra solo si es el único posible: cuando la
        // frase nombra varios códigos, ya los dice ella.
        const example = response.media?.example?.error?.code;
        const named = (description.match(/`[a-z]+(?:_[a-z]+)+`/gu) ?? []).map((token) => token.slice(1, -1));
        const code = example && named.every((token) => token === example) ? example : undefined;
        return { status: response.status, ...(code ? { code } : {}), description };
      });

    // Encabezados que vale la pena mostrar en el ejemplo: los obligatorios y la llave de idempotencia.
    const shownHeaders = byPlace('header')
      .filter((header) => header.required || header.name === 'Idempotency-Key')
      .filter((header) => header.sample !== undefined)
      .map((header) => ({ name: header.name, sample: header.sample }));

    const url = `${server(operation.servers) || defaultServer}${fillPath(path, byPlace('path'))}${queryString(byPlace('query'))}`;
    const requestCode = (value) =>
      kind === 'webhook'
        ? buildHttpRequest({ method, headers: shownHeaders, body: value })
        : buildCurl({
            method,
            url,
            token: auth.mode === 'public' ? undefined : auth.mode === 'session' ? 'session' : 'key',
            headers: shownHeaders,
            body: bodyMedia ? { contentType: bodyMedia.contentType, value } : undefined,
          });

    const request = (requestExamples.length > 0 ? requestExamples : [{ label: '', value: undefined, generated: false }]).map((example) => ({
      label: example.label || (kind === 'webhook' ? 'HTTP' : 'curl'),
      ...(example.caption ? { caption: example.caption } : {}),
      lang: kind === 'webhook' ? 'http' : 'bash',
      code: requestCode(example.value),
      ...(example.generated ? { generated: true } : {}),
    }));

    const responseExamples = successes.flatMap((response) =>
      response.contentType?.includes('json')
        ? examplesOf(response.media, 'response').map((example) => ({
            label: example.label ? `${response.status} · ${example.label}` : response.status,
            ...(example.caption ? { caption: example.caption } : {}),
            lang: 'json',
            code: pretty(example.value),
            ...(example.generated ? { generated: true } : {}),
          }))
        : [],
    );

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
      summary: clean(operation.summary, where),
      description,
      beta: operation['x-beta'] === true,
      auth,
      parameters: { path: byPlace('path').map(strip), query: byPlace('query').map(strip), header: byPlace('header').map(strip) },
      otherResponses: successes.filter((response) => response !== main).map(({ status, description }) => ({ status, description })),
      errors,
      examples: { request, response: responseExamples },
    };
    if (operation.deprecated) result.deprecated = true;
    if (body) {
      result.requestBody = {
        required: body.required === true,
        contentType: bodyMedia?.contentType ?? '',
        ...(bodyMedia?.media?.schema ? { schema: tree(bodyMedia.media.schema, where) } : {}),
      };
      const description = clean(body.description ?? deref(bodyMedia?.media?.schema ?? {}).value?.description, where);
      if (description && !result.requestBody.schema?.description) result.requestBody.description = description;
    }
    if (main) {
      result.response = {
        status: main.status,
        description: main.description,
        ...(main.contentType ? { contentType: main.contentType } : {}),
        ...(main.media?.schema ? { schema: tree(main.media.schema, where) } : {}),
      };
    }
    return result;
  }

  // Las operaciones, agrupadas por etiqueta y en el orden del contrato.
  const byTag = new Map();
  for (const [path, item] of Object.entries(document.paths ?? {})) {
    for (const method of METHODS) {
      const operation = item[method];
      if (!operation) continue;
      if (!operation.operationId) throw new Error(`Operación sin operationId: ${method.toUpperCase()} ${path}`);
      const tag = operation.tags?.[0];
      if (!tag) throw new Error(`Operación sin etiqueta: ${operation.operationId}`);
      if ((operation.tags ?? []).length > 1) warnings.push(`${operation.operationId}: tiene varias etiquetas; se usa la primera`);
      if (!byTag.has(tag)) byTag.set(tag, []);
      byTag.get(tag).push(operationOf({ method: method.toUpperCase(), path, operation: { ...operation, parameters: [...(item.parameters ?? []), ...(operation.parameters ?? [])] }, kind: 'operation' }));
    }
  }

  const ids = new Set();
  for (const operation of [...byTag.values()].flat()) {
    if (ids.has(operation.id)) throw new Error(`operationId repetido: ${operation.id}`);
    ids.add(operation.id);
  }

  const declared = (document.tags ?? []).map((tag) => tag.name);
  for (const name of byTag.keys()) if (!declared.includes(name)) warnings.push(`La etiqueta ${name} no está declarada en tags`);

  const tags = [...declared, ...[...byTag.keys()].filter((name) => !declared.includes(name))]
    .filter((name) => byTag.has(name))
    .map((name) => {
      const tag = (document.tags ?? []).find((item) => item.name === name) ?? { name };
      const title = tag['x-displayName'] ?? name;
      const description = clean(tag.description, `tag ${name}`);
      return { slug: slugOf(name), name, title, description, operations: byTag.get(name) };
    });

  // Los eventos: la entrega a tu URL (sección `webhooks`) y los tipos de evento.
  const deliveries = Object.entries(document.webhooks ?? {}).flatMap(([, item]) =>
    METHODS.filter((method) => item[method]).map((method) =>
      operationOf({ method: method.toUpperCase(), path: '', operation: item[method], kind: 'webhook' }),
    ),
  );
  const eventTypeSchema = document.components?.schemas?.EventType;
  const eventTypes = eventTypeSchema?.enum ?? [...new Set((eventTypeSchema?.description ?? '').match(/`[a-z_]+(?:\.[a-z_]+)+`/gu) ?? [])].map((token) => token.slice(1, -1));
  // Qué significa cada tipo: el contrato lo dice junto al enum.
  const eventDescriptions = Object.fromEntries(
    Object.entries(eventTypeSchema?.['x-enumDescriptions'] ?? {})
      .map(([type, text]) => [type, clean(text, `evento ${type}`)])
      .filter(([, text]) => text !== ''),
  );
  const events = deliveries.length > 0 ? { deliveries, types: eventTypes, descriptions: eventDescriptions } : undefined;

  const oauthFlows = document.components?.securitySchemes?.oauth2?.flows ?? {};
  const scopes = Object.entries(Object.values(oauthFlows)[0]?.scopes ?? {}).map(([name, description]) => ({
    name,
    description: clean(description, `scope ${name}`),
  }));

  return {
    info: { title: document.info?.title ?? '', version: document.info?.version ?? '' },
    server: defaultServer,
    prefixes: [...new Set(Object.keys(document.paths ?? {}).map((path) => `/${path.split('/')[1]}`))],
    tags,
    events,
    scopes,
    dropped: sanitizer.dropped,
    warnings,
  };
}
