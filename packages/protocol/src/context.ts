// Lo que Olibia le cuenta a la app sobre quién mira y dónde está montada.
// Dice QUIÉN mira, no qué puede hacer: autorizar es del servidor.

/** Dónde se abre una raíz del árbol. */
export type SurfaceRef =
  | { kind: 'page'; slug: string }
  | { kind: 'extension'; id: string }
  | { kind: 'dialog'; dialog: string }
  | { kind: 'settings' };

export interface AppContext {
  app: { id: string; slug: string; version: string };
  user: { id: string; name?: string; email?: string; role?: string; teamIds?: string[] };
  workspace: { id: string };
  /** Solo dentro de un registro (pestaña, widget, acción de registro). */
  record?: { object: string; recordId: string };
  /** Solo en una acción de objeto. */
  object?: string;
  /** Solo en una acción masiva. */
  selection?: { object: string; recordIds: string[] };
  theme: 'light' | 'dark';
  locale: string;
  platform: 'web';
  /** La app corre desde `olibia dev`. */
  dev: boolean;
}

export type AppEnvironment = Pick<AppContext, 'theme' | 'locale'>;
