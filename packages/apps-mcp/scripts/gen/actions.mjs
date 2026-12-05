// Arma la lista de acciones que devuelve `list_actions`.
//
// El contrato de la API describe la forma de una acción y cómo se lee el
// catálogo (`GET /v1/actions`), pero no enumera las acciones: esa lista
// depende del espacio (trae además las acciones personalizadas y las de las
// apps instaladas). Lo que acá se guarda son las acciones de Olibia que la
// documentación publica, en la tabla de la página `api/actions`.

const RISKS = ['read', 'write', 'destructive', 'admin'];
const ACTION_KEY = /^[a-z][a-z_]*(?:\.[a-z][a-z_]*){1,3}$/u;

/**
 * Las acciones que el SDK nombra en la referencia de `runAction`. Están
 * siempre, aunque la página de la documentación cambie de forma.
 */
const SEED = [
  { key: 'crm.note.create', description: 'Deja una nota en un registro', risk: 'write', requiresConfirmation: false },
  { key: 'crm.task.create', description: 'Crea una tarea', risk: 'write', requiresConfirmation: false },
  { key: 'crm.email.send', description: 'Envía un correo desde el buzón de quien actúa', risk: 'write', requiresConfirmation: true },
  { key: 'crm.record.link', description: 'Vincula registros por una relación', risk: 'write', requiresConfirmation: false }
];

const cellsOf = line =>
  line
    .trim()
    .replace(/^\|/u, '')
    .replace(/\|$/u, '')
    .split('|')
    .map(cell => cell.trim());

const codesIn = text => [...text.matchAll(/`([^`]+)`/gu)].map(match => match[1]);

/** Las filas de una tabla de Markdown cuya primera celda nombra una o más claves de acción. */
const actionsInMarkdown = markdown => {
  const actions = [];
  for (const line of markdown.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const [first = '', description = '', riskCell = ''] = cellsOf(line);
    const keys = codesIn(first).filter(code => ACTION_KEY.test(code));
    const risk = codesIn(riskCell).find(code => RISKS.includes(code));
    if (keys.length === 0 || !risk || description === '') continue;
    for (const key of keys) {
      actions.push({ key, description, risk, requiresConfirmation: /confirmaci[oó]n/iu.test(riskCell) });
    }
  }
  return actions;
};

export const buildActions = ({ pages }) => {
  const warnings = [];
  const page = pages.find(item => item.path === 'api/actions');
  const fromDocs = page ? actionsInMarkdown(page.markdown) : [];
  if (fromDocs.length === 0) {
    warnings.push('la página `api/actions` no trae la tabla de acciones: `list_actions` queda solo con las que nombra el SDK');
  }
  const byKey = new Map(SEED.map(action => [action.key, action]));
  for (const action of fromDocs) byKey.set(action.key, action);
  // Primero las de la documentación, en su orden; después lo que solo está en la lista fija.
  const ordered = [...new Set([...fromDocs.map(action => action.key), ...SEED.map(action => action.key)])];
  return { actions: ordered.map(key => byKey.get(key)), warnings };
};
