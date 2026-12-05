import type { ComponentType } from 'react';
import { OlibiaError } from './errors';

// ── Ajustes de la app, por espacio ──────────────────────────────────────────
//
// `src/app/settings/schema.ts` exporta el esquema y `page.tsx`, la página.
// Quien administra edita; todos leen. Todo vale `null` hasta que se define.

export type SettingKind = 'string' | 'number' | 'boolean';

export type SettingValue = string | number | boolean;

export interface SettingField<T extends SettingValue = SettingValue> {
  readonly kind: SettingKind;
  /** Solo existe para los tipos. */
  readonly __value?: T;
}

export type SettingsShape = Readonly<Record<string, SettingField>>;

export interface SettingsSchema<S extends SettingsShape = SettingsShape> {
  readonly fields: S;
}

/** Los valores de un esquema de ajustes. Lo que nadie definió vale `null`. */
export type SettingsValues<S extends SettingsSchema> = {
  [K in keyof S['fields']]: (S['fields'][K] extends SettingField<infer T> ? T : never) | null;
};

export interface SettingsPageDefinition<S extends SettingsSchema = SettingsSchema> {
  readonly schema: S;
  readonly Page: ComponentType;
}

const KEY = /^[a-z][a-z0-9_]*$/;
const KINDS: readonly string[] = ['string', 'number', 'boolean'];

const defineWorkspaceSchema = <const S extends SettingsShape>(fields: S): SettingsSchema<S> => {
  for (const [key, field] of Object.entries(fields)) {
    if (key.length > 64 || !KEY.test(key)) {
      throw new OlibiaError('invalid', `El ajuste \`${key}\`: el nombre va en minúsculas, con números y guion bajo.`);
    }
    if (typeof field !== 'object' || field === null || !KINDS.includes(field.kind)) {
      throw new OlibiaError(
        'invalid',
        `El ajuste \`${key}\` se declara con Settings.string(), Settings.number() o Settings.boolean().`
      );
    }
  }
  return { fields };
};

const defineWorkspacePage = <S extends SettingsSchema>(
  schema: S,
  Page: ComponentType
): SettingsPageDefinition<S> => {
  if (typeof Page !== 'function') {
    throw new OlibiaError('invalid', 'defineWorkspacePage recibe el esquema y el componente de la página.');
  }
  return { schema, Page };
};

export const Settings = {
  /** Un ajuste de texto. */
  string: (): SettingField<string> => ({ kind: 'string' }),
  /** Un ajuste numérico. */
  number: (): SettingField<number> => ({ kind: 'number' }),
  /** Un ajuste de sí o no. */
  boolean: (): SettingField<boolean> => ({ kind: 'boolean' }),
  /** Declara los ajustes de la app. Va como exportación por defecto de `src/app/settings/schema.ts`. */
  defineWorkspaceSchema,
  /** Declara la página de ajustes. Va como exportación por defecto de `src/app/settings/page.tsx`. */
  defineWorkspacePage
};
