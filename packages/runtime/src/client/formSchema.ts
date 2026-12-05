import type { JsonValue, RecordValues } from '@olibia-internal/protocol';

// ── El esquema de un formulario ─────────────────────────────────────────────
//
// `Forms.*` arma los campos y `parseForm` revisa los valores contra ellos.
// No depende de React ni del runtime: sirve igual en una prueba.

export type FieldKind =
  | 'string'
  | 'number'
  | 'currency'
  | 'boolean'
  | 'dateTime'
  | 'plainDate'
  | 'record'
  | 'user'
  | 'property';

export interface FieldDef {
  kind: FieldKind;
  optional: boolean;
  default?: JsonValue;
  multiline?: boolean;
  format?: 'url' | 'email' | 'tel';
  min?: number | string;
  max?: number | string;
  /** El objeto de un campo de registro. */
  object?: string;
  /** El slug de la propiedad del CRM a la que está atado. */
  property?: string;
}

/** Un campo de un esquema de formulario. `T` es el tipo de su valor. */
export interface FormField<T = unknown, K extends FieldKind = FieldKind> {
  readonly def: FieldDef & { readonly kind: K };
  /** Solo existe para los tipos. */
  readonly __type?: () => T;
}

export interface StringField<T = string> extends FormField<T, 'string'> {
  /** El campo puede quedar vacío. */
  optional(): StringField<T | undefined>;
  default(value: string): StringField<T>;
  /** Varias líneas. */
  multiline(): StringField<T>;
  url(): StringField<T>;
  email(): StringField<T>;
  tel(): StringField<T>;
}

export interface NumberField<T = number> extends FormField<T, 'number'> {
  optional(): NumberField<T | undefined>;
  default(value: number): NumberField<T>;
  min(value: number): NumberField<T>;
  max(value: number): NumberField<T>;
}

export interface CurrencyField<T = number> extends FormField<T, 'currency'> {
  optional(): CurrencyField<T | undefined>;
  default(value: number): CurrencyField<T>;
  min(value: number): CurrencyField<T>;
  max(value: number): CurrencyField<T>;
}

export interface BooleanField<T = boolean> extends FormField<T, 'boolean'> {
  default(value: boolean): BooleanField<T>;
}

/** Fecha y hora, en ISO 8601. */
export interface DateTimeField<T = string> extends FormField<T, 'dateTime'> {
  optional(): DateTimeField<T | undefined>;
  default(value: string): DateTimeField<T>;
  min(value: string | Date): DateTimeField<T>;
  max(value: string | Date): DateTimeField<T>;
}

/** Un día sin hora, `AAAA-MM-DD`: no se corre por la zona horaria. */
export interface PlainDateField<T = string> extends FormField<T, 'plainDate'> {
  optional(): PlainDateField<T | undefined>;
  default(value: string): PlainDateField<T>;
  min(value: string): PlainDateField<T>;
  max(value: string): PlainDateField<T>;
}

/** Un registro del CRM. Su valor es el id del registro. */
export interface RecordField<T = string> extends FormField<T, 'record'> {
  optional(): RecordField<T | undefined>;
  /** El objeto cuyos registros se eligen. */
  object(slug: string): RecordField<T>;
}

/** Una persona del espacio. Su valor es el id de la persona. */
export interface UserField<T = string> extends FormField<T, 'user'> {
  optional(): UserField<T | undefined>;
}

/** Un campo atado a una propiedad del CRM: trae su control, sus opciones y su validación. */
export interface PropertyField<T = JsonValue> extends FormField<T, 'property'> {
  optional(): PropertyField<T | undefined>;
}

class FieldBuilder<K extends FieldKind> {
  constructor(readonly def: FieldDef & { readonly kind: K }) {}

  private with(patch: Partial<Omit<FieldDef, 'kind'>>): FieldBuilder<K> {
    return new FieldBuilder<K>({ ...this.def, ...patch });
  }

  optional(): FieldBuilder<K> {
    return this.with({ optional: true });
  }

  default(value: JsonValue): FieldBuilder<K> {
    return this.with({ default: value });
  }

  multiline(): FieldBuilder<K> {
    return this.with({ multiline: true });
  }

  url(): FieldBuilder<K> {
    return this.with({ format: 'url' });
  }

  email(): FieldBuilder<K> {
    return this.with({ format: 'email' });
  }

  tel(): FieldBuilder<K> {
    return this.with({ format: 'tel' });
  }

  min(value: number | string | Date): FieldBuilder<K> {
    return this.with({ min: value instanceof Date ? value.toISOString() : value });
  }

  max(value: number | string | Date): FieldBuilder<K> {
    return this.with({ max: value instanceof Date ? value.toISOString() : value });
  }

  object(slug: string): FieldBuilder<K> {
    return this.with({ object: slug });
  }
}

const fieldOf = <K extends FieldKind>(kind: K, extra: Partial<Omit<FieldDef, 'kind'>> = {}): FieldBuilder<K> =>
  new FieldBuilder<K>({ ...extra, kind, optional: false });

/** Los tipos de campo de un formulario. */
export const Forms = {
  string: (): StringField => fieldOf('string'),
  number: (): NumberField => fieldOf('number'),
  /** Un monto, en la moneda del espacio. */
  currency: (): CurrencyField => fieldOf('currency'),
  boolean: (): BooleanField => fieldOf('boolean'),
  dateTime: (): DateTimeField => fieldOf('dateTime'),
  plainDate: (): PlainDateField => fieldOf('plainDate'),
  record: (): RecordField => fieldOf('record'),
  user: (): UserField => fieldOf('user'),
  /** Un campo atado a una propiedad del CRM, por su slug. */
  property: (slug: string): PropertyField => fieldOf('property', { property: slug })
};

export type FormSchema = Readonly<Record<string, FormField>>;

/** El tipo del valor de un campo. */
export type ValueOf<F> = F extends FormField<infer T> ? T : never;

type OptionalNames<S extends FormSchema> = {
  [N in keyof S]: undefined extends ValueOf<S[N]> ? N : never;
}[keyof S];

/** Los valores de un formulario, ya validados contra su esquema. */
export type FormValues<S extends FormSchema> = {
  [N in Exclude<keyof S, OptionalNames<S>>]: ValueOf<S[N]>;
} & {
  [N in OptionalNames<S>]?: Exclude<ValueOf<S[N]>, undefined>;
};

/** Los mensajes de error por campo. */
export type FormErrors<S extends FormSchema> = Partial<Record<keyof S & string, string>>;

/** Una validación propia: devuelve los errores por campo, o nada. */
export type FormValidator<S extends FormSchema> = (
  values: FormValues<S>
) => FormErrors<S> | void | Promise<FormErrors<S> | void>;

/** Los nombres de los campos de un esquema que son de cierto tipo. */
export type FieldNames<S extends FormSchema, K extends FieldKind> = {
  [N in keyof S]: S[N] extends FormField<unknown, K> ? N : never;
}[keyof S] &
  string;

// ── Validación ──────────────────────────────────────────────────────────────

interface Messages {
  required: string;
  number: string;
  min: (value: number | string) => string;
  max: (value: number | string) => string;
  url: string;
  email: string;
  date: string;
  submit: string;
}

const MESSAGES: Record<'es' | 'en', Messages> = {
  es: {
    required: 'Completa este campo.',
    number: 'Escribe un número.',
    min: value => `El mínimo es ${value}.`,
    max: value => `El máximo es ${value}.`,
    url: 'Escribe una dirección que empiece por https://.',
    email: 'Escribe un correo válido.',
    date: 'Elige una fecha válida.',
    submit: 'Guardar'
  },
  en: {
    required: 'Fill in this field.',
    number: 'Enter a number.',
    min: value => `The minimum is ${value}.`,
    max: value => `The maximum is ${value}.`,
    url: 'Enter an address that starts with https://.',
    email: 'Enter a valid email.',
    date: 'Pick a valid date.',
    submit: 'Save'
  }
};

export const messagesOf = (locale: string): Messages => (locale.toLowerCase().startsWith('en') ? MESSAGES.en : MESSAGES.es);

const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_START = /^https?:\/\/\S+$/i;

const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === '';

const checkField = (def: FieldDef, value: JsonValue, messages: Messages): string | null => {
  switch (def.kind) {
    case 'string':
    case 'record':
    case 'user':
      if (typeof value !== 'string') return messages.required;
      if (def.format === 'url' && !URL_START.test(value)) return messages.url;
      if (def.format === 'email' && !EMAIL.test(value)) return messages.email;
      return null;
    case 'number':
    case 'currency':
      if (typeof value !== 'number' || !Number.isFinite(value)) return messages.number;
      if (typeof def.min === 'number' && value < def.min) return messages.min(def.min);
      if (typeof def.max === 'number' && value > def.max) return messages.max(def.max);
      return null;
    case 'boolean':
      return typeof value === 'boolean' ? null : messages.required;
    case 'plainDate':
      if (typeof value !== 'string' || !PLAIN_DATE.test(value)) return messages.date;
      if (typeof def.min === 'string' && value < def.min) return messages.min(def.min);
      if (typeof def.max === 'string' && value > def.max) return messages.max(def.max);
      return null;
    case 'dateTime': {
      const time = typeof value === 'string' ? Date.parse(value) : Number.NaN;
      if (Number.isNaN(time)) return messages.date;
      if (typeof def.min === 'string' && time < Date.parse(def.min)) return messages.min(def.min);
      if (typeof def.max === 'string' && time > Date.parse(def.max)) return messages.max(def.max);
      return null;
    }
    case 'property':
      // La valida Olibia con las reglas de la propiedad.
      return null;
  }
};

export interface ParsedForm {
  values: RecordValues;
  errors: Record<string, string>;
}

/** Revisa los valores contra el esquema. Un campo opcional vacío no entra en `values`. */
export const parseForm = (schema: FormSchema, raw: Readonly<Record<string, JsonValue | undefined>>, locale: string): ParsedForm => {
  const messages = messagesOf(locale);
  const values: RecordValues = {};
  const errors: Record<string, string> = {};
  for (const [name, field] of Object.entries(schema)) {
    const { def } = field;
    const value = raw[name];
    if (value === undefined || isEmpty(value)) {
      // Un sí o no sin tocar es un «no».
      if (def.kind === 'boolean') values[name] = false;
      else if (!def.optional) errors[name] = messages.required;
      continue;
    }
    const error = checkField(def, value, messages);
    if (error) errors[name] = error;
    else values[name] = value;
  }
  return { values, errors };
};
