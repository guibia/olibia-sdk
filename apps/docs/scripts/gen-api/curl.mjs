// Arma el ejemplo de `curl` de una operación y el pedido de ejemplo de un webhook.

/** La llave de muestra: se ve como una llave real con el secreto tapado. */
export const SAMPLE_KEY = 'olb_live_••••••••••••••••••••';

/** Lo que va en `Authorization` según qué acepta la operación. */
const TOKENS = { key: SAMPLE_KEY, session: '<sesión de la persona>' };

const quote = (value) => `'${String(value).replace(/'/gu, `'\\''`)}'`;

const pretty = (value) => JSON.stringify(value, null, 2);

/** Sustituye `{param}` de la ruta por su ejemplo. Sin ejemplo, la llave queda a la vista. */
export function fillPath(path, pathParams) {
  return path.replace(/\{([^}]+)\}/gu, (match, name) => {
    const param = pathParams.find((item) => item.name === name);
    return param?.example !== undefined ? encodeURIComponent(param.example) : match;
  });
}

function queryString(queryParams) {
  const pairs = queryParams
    .filter((param) => param.required && param.sample !== undefined)
    .map((param) => `${encodeURIComponent(param.name)}=${encodeURIComponent(param.sample)}`);
  return pairs.length > 0 ? `?${pairs.join('&')}` : '';
}

/**
 * @param {object} input
 * @param {string} input.method
 * @param {string} input.url        La dirección completa, con la ruta ya resuelta.
 * @param {'key' | 'session' | undefined} input.token  Qué token lleva, si lleva.
 * @param {{name: string, sample: unknown}[]} input.headers  Encabezados que se muestran.
 * @param {{contentType: string, value: unknown} | undefined} input.body
 */
export function buildCurl({ method, url, token, headers, body }) {
  const lines = [`curl${method === 'GET' ? '' : ` -X ${method}`} ${quote(url)}`];
  if (token) lines.push(`-H ${quote(`Authorization: Bearer ${TOKENS[token]}`)}`);
  for (const header of headers) lines.push(`-H ${quote(`${header.name}: ${header.sample}`)}`);

  if (body) {
    const { contentType, value } = body;
    if (contentType === 'multipart/form-data') {
      for (const [key, field] of Object.entries(value ?? {})) {
        lines.push(`-F ${quote(field === '(binario)' ? `${key}=@archivo` : `${key}=${field}`)}`);
      }
    } else if (contentType === 'application/x-www-form-urlencoded') {
      for (const [key, field] of Object.entries(value ?? {})) lines.push(`--data-urlencode ${quote(`${key}=${field}`)}`);
    } else if (contentType.includes('json')) {
      lines.push(`-H ${quote(`Content-Type: ${contentType}`)}`);
      lines.push(`-d ${quote(pretty(value))}`);
    } else {
      lines.push(`--data-binary ${quote('@cuerpo')}`);
    }
  }
  return lines.join(' \\\n  ');
}

/** El pedido que Olibia le manda a tu URL en un webhook, como texto HTTP. */
export function buildHttpRequest({ method, headers, body }) {
  const lines = [`${method} /tu-ruta HTTP/1.1`, 'Content-Type: application/json'];
  for (const header of headers) lines.push(`${header.name}: ${header.sample}`);
  return `${lines.join('\n')}\n\n${pretty(body)}`;
}

export { pretty, queryString };
