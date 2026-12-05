import {
  Children,
  createElement,
  isValidElement,
  useReducer,
  useState,
  type ReactElement,
  type ReactNode
} from 'react';
import type { JsonValue, NodeEventPayloads, RecordValues } from '@olibia-internal/protocol';
import type { RuntimeCore } from '../core';
import { OlibiaError } from '../shared/errors';
import { FieldNode, FormNode, textOf } from './components';
import type { FieldProps, TextChildren } from './components.generated';
import { useRootScope } from './context';
import {
  messagesOf,
  parseForm,
  type FieldDef,
  type FieldNames,
  type FormSchema,
  type FormValidator,
  type FormValues,
  type ValueOf
} from './formSchema';

// ── Formularios ─────────────────────────────────────────────────────────────
//
// Un esquema con `Forms.*` y `useForm(esquema, valores)`, que
// devuelve el `Form`, el `SubmitButton` y los controles. Los valores viven en
// Olibia mientras la persona escribe; la app los recibe al enviar (y, si
// quiere, en cada cambio con `onChange`).

export type FormControl<P> = (props: P) => ReactElement | null;

export interface InputProps<N extends string, V> {
  /** El nombre del campo en el esquema. */
  name: N;
  /** El rótulo que ve la persona. */
  label: string;
  /** Avisa cada vez que la persona cambia el valor. */
  onChange?: (value: V | null) => void;
}

export type SelectOption = string | { value: string; label: string };

export interface FormComponentProps<S extends FormSchema> {
  /** Recibe los valores ya validados. Si devuelve una promesa, el botón muestra la carga. */
  onSubmit: (values: FormValues<S>) => void | Promise<void>;
  title?: string;
  children?: ReactNode;
}

export interface SubmitButtonProps {
  label?: string;
  children?: TextChildren;
}

export interface FormApi<S extends FormSchema> {
  /** El formulario. Exactamente uno por `useForm`. */
  Form: FormControl<FormComponentProps<S>>;
  /** El botón de envío: uno, hijo directo de `Form`. Nombra lo que hace («Crear negocio»). */
  SubmitButton: FormControl<SubmitButtonProps>;
  TextInput: FormControl<InputProps<FieldNames<S, 'string'>, string> & { type?: 'text' | 'email' | 'tel' | 'url' }>;
  TextArea: FormControl<InputProps<FieldNames<S, 'string'>, string>>;
  NumberInput: FormControl<InputProps<FieldNames<S, 'number'>, number>>;
  CurrencyInput: FormControl<InputProps<FieldNames<S, 'currency' | 'number'>, number>>;
  Checkbox: FormControl<InputProps<FieldNames<S, 'boolean'>, boolean>>;
  Toggle: FormControl<InputProps<FieldNames<S, 'boolean'>, boolean>>;
  DateTimeInput: FormControl<InputProps<FieldNames<S, 'dateTime'>, string>>;
  PlainDateInput: FormControl<InputProps<FieldNames<S, 'plainDate'>, string>>;
  Combobox: FormControl<InputProps<FieldNames<S, 'string'>, string> & { options: readonly SelectOption[] }>;
  RadioGroup: FormControl<InputProps<FieldNames<S, 'string'>, string> & { options: readonly SelectOption[] }>;
  UserCombobox: FormControl<InputProps<FieldNames<S, 'user' | 'string'>, string>>;
  RecordCombobox: FormControl<InputProps<FieldNames<S, 'record' | 'string'>, string> & { object?: string }>;
  /** El control de una propiedad del CRM, para un campo `Forms.property(...)`. */
  PropertyInput: FormControl<InputProps<FieldNames<S, 'property'>, JsonValue>>;
  /** Envía el formulario desde el código. */
  submit: () => Promise<void>;
  /** Pone el valor de un campo desde el código. */
  change: <N extends keyof S & string>(name: N, value: Exclude<ValueOf<S[N]>, undefined> | null) => void;
}

// ── Controles ───────────────────────────────────────────────────────────────

type ControlKind =
  | 'text'
  | 'textarea'
  | 'number'
  | 'currency'
  | 'checkbox'
  | 'toggle'
  | 'datetime'
  | 'date'
  | 'combobox'
  | 'radio'
  | 'user'
  | 'record'
  | 'property';

const INPUT_OF: Record<Exclude<ControlKind, 'property'>, NonNullable<FieldProps['input']>> = {
  text: 'text',
  textarea: 'long_text',
  number: 'number',
  currency: 'currency',
  checkbox: 'checkbox',
  toggle: 'switch',
  datetime: 'datetime',
  date: 'date',
  combobox: 'select',
  radio: 'radio',
  user: 'user',
  record: 'record'
};

interface ControlProps {
  name: string;
  label: string;
  onChange?: (value: never) => void;
  type?: 'text' | 'email' | 'tel' | 'url';
  options?: readonly SelectOption[];
  object?: string;
}

export interface FieldBinding {
  def: FieldDef | undefined;
  defaultValue: JsonValue | undefined;
  error?: string | undefined;
  assign?: { rev: number; value: JsonValue } | undefined;
  onChange: (value: JsonValue) => void;
}

/** El nodo `field` de un control, con lo que el esquema dice de ese campo. */
export const fieldElement = (control: ControlKind, props: ControlProps, binding: FieldBinding): ReactElement => {
  const { def } = binding;
  const field: FieldProps = {
    name: props.name,
    label: props.label,
    required: def ? !def.optional && def.kind !== 'boolean' : false,
    onChange: (event: NodeEventPayloads['onChange']) => binding.onChange(event.value)
  };
  if (control === 'property') {
    if (def?.property) field.property = def.property;
  } else {
    field.input = control === 'text' && def?.multiline ? 'long_text' : INPUT_OF[control];
  }
  const format = props.type && props.type !== 'text' ? props.type : def?.format;
  if (format && field.input === 'text') field.format = format;
  if (props.options) field.options = [...props.options];
  const object = props.object ?? def?.object;
  if (object && field.input === 'record') field.object = object;
  if (def?.min !== undefined) field.min = def.min;
  if (def?.max !== undefined) field.max = def.max;
  if (binding.defaultValue !== undefined) field.defaultValue = binding.defaultValue;
  if (binding.error) field.error = binding.error;
  if (binding.assign) field.assign = binding.assign;
  return createElement(FieldNode, { ...field, key: props.name });
};

const CONTROLS = {
  TextInput: 'text',
  TextArea: 'textarea',
  NumberInput: 'number',
  CurrencyInput: 'currency',
  Checkbox: 'checkbox',
  Toggle: 'toggle',
  DateTimeInput: 'datetime',
  PlainDateInput: 'date',
  Combobox: 'combobox',
  RadioGroup: 'radio',
  UserCombobox: 'user',
  RecordCombobox: 'record',
  PropertyInput: 'property'
} as const satisfies Record<string, ControlKind>;

export type ControlName = keyof typeof CONTROLS;

export const CONTROL_NAMES = Object.keys(CONTROLS) as ControlName[];

/** Los controles de un formulario, atados a quien guarda sus valores. */
export const createControls = (
  bind: (name: string, notify: ((value: JsonValue) => void) | undefined) => FieldBinding
): Record<ControlName, FormControl<ControlProps>> => {
  const controlOf = (name: ControlName): FormControl<ControlProps> => {
    const kind: ControlKind = CONTROLS[name];
    const Control = (props: ControlProps): ReactElement =>
      fieldElement(kind, props, bind(props.name, props.onChange as ((value: JsonValue) => void) | undefined));
    Control.displayName = name;
    return Control;
  };
  return Object.fromEntries(CONTROL_NAMES.map(name => [name, controlOf(name)])) as Record<
    ControlName,
    FormControl<ControlProps>
  >;
};

interface FormStore {
  schema: FormSchema;
  initial: Readonly<Record<string, JsonValue | undefined>>;
  /** Lo último que Olibia avisó de cada campo. */
  mirror: Record<string, JsonValue>;
  /** Lo que la app puso desde el código y la persona todavía no cambió. */
  overrides: Record<string, JsonValue>;
  assigns: Record<string, { rev: number; value: JsonValue }>;
  errors: Record<string, string>;
  onSubmit: ((values: RecordValues) => void | Promise<void>) | null;
  validate: ((values: RecordValues) => unknown) | undefined;
  locale: string;
  rerender: () => void;
}

export const createForms = (core: RuntimeCore) => {
  const defaultsOf = (store: FormStore): Record<string, JsonValue | undefined> =>
    Object.fromEntries(
      Object.entries(store.schema).map(([name, field]) => [name, store.initial[name] ?? field.def.default])
    );

  const runSubmit = async (store: FormStore, raw: Readonly<Record<string, JsonValue | undefined>>): Promise<void> => {
    const parsed = parseForm(store.schema, raw, store.locale);
    if (Object.keys(parsed.errors).length > 0) {
      store.errors = parsed.errors;
      store.rerender();
      return;
    }
    const custom = await store.validate?.(parsed.values);
    if (typeof custom === 'object' && custom !== null && Object.keys(custom).length > 0) {
      store.errors = Object.fromEntries(
        Object.entries(custom).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      );
      store.rerender();
      return;
    }
    if (Object.keys(store.errors).length > 0) {
      store.errors = {};
      store.rerender();
    }
    await store.onSubmit?.(parsed.values);
  };

  const buildApi = (store: FormStore): FormApi<FormSchema> => {
    const SubmitButton: FormControl<SubmitButtonProps> = () => null;

    const Form = (props: FormComponentProps<FormSchema>): ReactElement => {
      // Siempre la función vigente: no hace falta que quien programa la memorice.
      store.onSubmit = props.onSubmit as (values: RecordValues) => void | Promise<void>;
      let submitLabel: string | undefined;
      const content: ReactNode[] = [];
      for (const child of Children.toArray(props.children)) {
        if (isValidElement<SubmitButtonProps>(child) && child.type === SubmitButton) {
          submitLabel = child.props.label ?? textOf(child.props.children) ?? undefined;
        } else {
          content.push(child);
        }
      }
      if (submitLabel === undefined) {
        core.warn('A este `Form` le falta su `SubmitButton`: va como hijo directo y nombra lo que hace.');
        submitLabel = messagesOf(store.locale).submit;
      }
      return createElement(
        FormNode,
        {
          ...(props.title ? { title: props.title } : {}),
          submitLabel,
          onSubmit: (event: NodeEventPayloads['onSubmit']) =>
            runSubmit(store, { ...defaultsOf(store), ...event.values, ...store.overrides })
        },
        ...content
      );
    };

    const controls = createControls((name, notify) => {
      const field = store.schema[name];
      if (!field) core.warn(`El campo \`${name}\` no está en el esquema de este formulario.`);
      return {
        def: field?.def,
        defaultValue: store.initial[name] ?? field?.def.default,
        error: store.errors[name],
        assign: store.assigns[name],
        onChange: value => {
          store.mirror[name] = value;
          delete store.overrides[name];
          if (store.errors[name]) {
            const { [name]: _cleared, ...rest } = store.errors;
            store.errors = rest;
            store.rerender();
          }
          notify?.(value);
        }
      };
    });

    return {
      ...controls,
      Form,
      SubmitButton,
      submit: () => runSubmit(store, { ...defaultsOf(store), ...store.mirror, ...store.overrides }),
      change: (name, value) => {
        const next: JsonValue = value as JsonValue;
        store.mirror[name] = next;
        store.overrides[name] = next;
        store.assigns = { ...store.assigns, [name]: { rev: (store.assigns[name]?.rev ?? 0) + 1, value: next } };
        store.rerender();
      }
    } as FormApi<FormSchema>;
  };

  /**
   * Un formulario a partir de su esquema. Devuelve el `Form`, el `SubmitButton`
   * y los controles; cada control toma su `name` del esquema.
   */
  const useForm = <S extends FormSchema>(
    schema: S,
    initialValues: Partial<FormValues<S>> = {},
    validate?: FormValidator<S>
  ): FormApi<S> => {
    const { context } = useRootScope();
    const [, rerender] = useReducer((count: number) => count + 1, 0);
    const [form] = useState(() => {
      if (typeof schema !== 'object' || schema === null) {
        throw new OlibiaError('invalid', '`useForm` recibe un esquema armado con `Forms`.');
      }
      const store: FormStore = {
        schema,
        initial: initialValues as Readonly<Record<string, JsonValue | undefined>>,
        mirror: {},
        overrides: {},
        assigns: {},
        errors: {},
        onSubmit: null,
        validate: undefined,
        locale: context.locale,
        rerender
      };
      return { store, api: buildApi(store) };
    });
    form.store.validate = validate as ((values: RecordValues) => unknown) | undefined;
    form.store.locale = context.locale;
    return form.api as unknown as FormApi<S>;
  };

  return { useForm };
};
