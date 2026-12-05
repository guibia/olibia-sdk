import { createElement, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import type { JsonValue } from '@olibia-internal/protocol';
import type { RuntimeCore } from '../core';
import { OlibiaError } from '../shared/errors';
import type { SettingField, SettingsSchema, SettingsValues } from '../shared/settings';
import { FormNode } from './components';
import { createControls, type FormControl, type InputProps, type SelectOption } from './forms';
import type { FieldDef } from './formSchema';

// ── Ajustes de la app, del lado del cliente ─────────────────────────────────

type Stored = string | number | boolean | null;

type KeysOfKind<S extends SettingsSchema, T extends string | number | boolean> = {
  [K in keyof S['fields']]: S['fields'][K] extends SettingField<T> ? K : never;
}[keyof S['fields']] &
  string;

export interface SettingsFormProps {
  children?: ReactNode;
}

/** Los controles de la página de ajustes. Cada cambio se guarda solo: no hay botón. */
export interface SettingsFormApi<S extends SettingsSchema> {
  Form: FormControl<SettingsFormProps>;
  TextInput: FormControl<InputProps<KeysOfKind<S, string>, string> & { type?: 'text' | 'email' | 'tel' | 'url' }>;
  NumberInput: FormControl<InputProps<KeysOfKind<S, number>, number>>;
  Toggle: FormControl<InputProps<KeysOfKind<S, boolean>, boolean>>;
  Checkbox: FormControl<InputProps<KeysOfKind<S, boolean>, boolean>>;
  Combobox: FormControl<InputProps<KeysOfKind<S, string>, string> & { options: readonly SelectOption[] }>;
  RadioGroup: FormControl<InputProps<KeysOfKind<S, string>, string> & { options: readonly SelectOption[] }>;
  UserCombobox: FormControl<InputProps<KeysOfKind<S, string>, string>>;
}

const FIELD_KIND = { string: 'string', number: 'number', boolean: 'boolean' } as const;

const isStored = (value: unknown): value is Stored =>
  value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

/** Los ajustes del espacio, leídos una vez y compartidos por todos los lugares de la app. */
export class SettingsStore {
  private values: Record<string, Stored> | null = null;
  private loading: Promise<void> | null = null;
  private failure: unknown = null;
  private version = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly core: RuntimeCore) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = (): number => this.version;

  /** Los valores si ya llegaron; si no, la promesa de que lleguen. */
  read(): Record<string, Stored> {
    if (this.values) return this.values;
    if (this.failure) throw this.failure;
    throw this.load();
  }

  load(): Promise<void> {
    this.loading ??= this.core.bridge.request('settings.get', {}).then(
      response => {
        this.values = { ...response.values };
        this.failure = null;
        this.changed();
      },
      (error: unknown) => {
        this.failure = error;
        this.loading = null;
        this.changed();
      }
    );
    return this.loading;
  }

  async all(): Promise<Record<string, Stored>> {
    await this.load();
    if (!this.values) throw this.failure ?? new OlibiaError('internal');
    return this.values;
  }

  async set(key: string, value: Stored): Promise<void> {
    await this.core.bridge.request('settings.set', { key, value });
    this.values = { ...(this.values ?? {}), [key]: value };
    this.changed();
  }

  private changed(): void {
    this.version += 1;
    for (const listener of [...this.listeners]) listener();
  }
}

const project = <S extends SettingsSchema>(schema: S, stored: Readonly<Record<string, Stored>>): SettingsValues<S> =>
  Object.fromEntries(Object.keys(schema.fields).map(key => [key, stored[key] ?? null])) as SettingsValues<S>;

export const createSettings = (core: RuntimeCore, store: SettingsStore) => {
  /** Los ajustes del espacio. Suspende la primera vez y se actualiza cuando cambian. */
  const useSettings = <S extends SettingsSchema>(schema: S): SettingsValues<S> => {
    useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
    return project(schema, store.read());
  };

  /** Lee los ajustes fuera de un componente. */
  const getSettings = async <S extends SettingsSchema>(schema: S): Promise<SettingsValues<S>> =>
    project(schema, await store.all());

  /** Guarda uno o varios ajustes. Solo quien administra el espacio puede. */
  const setSettings = async <S extends SettingsSchema>(schema: S, values: Partial<SettingsValues<S>>): Promise<void> => {
    for (const [key, value] of Object.entries(values)) {
      if (!Object.prototype.hasOwnProperty.call(schema.fields, key)) {
        throw new OlibiaError('invalid', `El ajuste \`${key}\` no está en el esquema.`);
      }
      if (!isStored(value)) throw new OlibiaError('invalid', `El ajuste \`${key}\` es texto, número, sí o no, o \`null\`.`);
      await store.set(key, value);
    }
  };

  /** Los controles de la página de ajustes: cada cambio se guarda solo. */
  const useForm = <S extends SettingsSchema>(schema: S): SettingsFormApi<S> => {
    useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
    const [api] = useState(() => {
      const controls = createControls((name, notify) => {
        const field = schema.fields[name];
        if (!field) core.warn(`El ajuste \`${name}\` no está en el esquema.`);
        const def: FieldDef | undefined = field ? { kind: FIELD_KIND[field.kind], optional: true } : undefined;
        const stored = store.read()[name];
        return {
          def,
          defaultValue: stored ?? undefined,
          onChange: (value: JsonValue) => {
            if (!isStored(value)) return;
            store.set(name, value).catch((error: unknown) => console.error(error));
            notify?.(value);
          }
        };
      });
      const Form = (props: SettingsFormProps): ReactElement => createElement(FormNode, { autosave: true }, props.children);
      const { TextInput, NumberInput, Toggle, Checkbox, Combobox, RadioGroup, UserCombobox } = controls;
      return { Form, TextInput, NumberInput, Toggle, Checkbox, Combobox, RadioGroup, UserCombobox };
    });
    // La primera vez espera a que lleguen los valores: los controles nacen con ellos.
    store.read();
    return api as unknown as SettingsFormApi<S>;
  };

  return { useSettings, getSettings, setSettings, useForm };
};
