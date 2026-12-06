import type { ComponentType } from 'react';
import type { AppContext, ExtensionType } from '@olibia-internal/protocol';
import type { IconName } from '../client/components.generated';
import { OlibiaError } from './errors';
import type { Register } from './register';

export type { Register } from './register';

// ── Extensiones y páginas ───────────────────────────────────────────────────
//
// Cada carpeta de `src/app/extensions/` exporta por defecto
// `Extensions.defineExtension({ type, id, label, ... })` y cada carpeta de
// `src/app/pages/` exporta `Extensions.definePage({ name, Page })`. El CLI
// lee `type`, `id`, `label`, `icon`, `objects` y `group` como valores fijos
// para armar el manifiesto.

/** El slug de una página de la app. Sin `.olibia/register.d.ts`, cualquier texto. */
export type PageSlug = Register extends { pageSlug: infer S extends string } ? S : string;

/** El id de una pestaña de registro de la app, o el de una pestaña propia de Olibia. */
export type RecordTabId = Register extends { recordTabId: infer S extends string }
  ? S | (string & {})
  : string;

/** Lo que recibe una pestaña o un widget: el registro donde está montado. */
export interface RecordSurfaceProps {
  recordId: string;
  object: string;
}

export interface RecordActionTrigger {
  recordId: string;
  object: string;
  context: AppContext;
}

export interface BulkRecordActionTrigger {
  /** Los registros seleccionados. Para procesarlos de a tandas, `runRecordBatches`. */
  recordIds: string[];
  object: string;
  context: AppContext;
}

export interface ObjectActionTrigger {
  object: string;
  context: AppContext;
}

export interface CommandTrigger {
  context: AppContext;
}

interface ExtensionCommon {
  /** Identifica la extensión. En kebab-case, hasta 64 caracteres, único en la app. No lo cambies: es una extensión nueva. */
  id: string;
  /** El nombre que ve la persona. */
  label: string;
  /** Un ícono del design system, por su nombre. */
  icon?: IconName;
}

interface ObjectScoped {
  /** Los objetos donde aparece: un slug o una lista. Sin esto, en todos. */
  objects?: string | readonly string[];
}

interface Ungrouped {
  /** Solo una acción de registro (`record-action`) lleva grupo. */
  group?: never;
}

/** Una acción en el widget Acciones de la ficha. */
export interface RecordActionExtension extends ExtensionCommon, ObjectScoped {
  type: 'record-action';
  /**
   * El grupo bajo el que sale en las acciones de la ficha, de 1 a 40 caracteres.
   * Las acciones con el mismo grupo salen juntas, también con las que el equipo
   * arma sin código. Sin esto, va sin grupo.
   */
  group?: string;
  onTrigger: (trigger: RecordActionTrigger) => void | Promise<void>;
}

/** Una acción en la barra de selección de un listado. */
export interface BulkRecordActionExtension extends ExtensionCommon, ObjectScoped, Ungrouped {
  type: 'bulk-record-action';
  onTrigger: (trigger: BulkRecordActionTrigger) => void | Promise<void>;
}

/** Un widget del Resumen de la ficha: cualquier bloque, hasta 360 px de alto. */
export interface RecordWidgetExtension extends ExtensionCommon, ObjectScoped, Ungrouped {
  type: 'record-widget';
  Widget: ComponentType<RecordSurfaceProps>;
}

/** Una pestaña de la ficha. */
export interface RecordTabExtension extends ExtensionCommon, ObjectScoped, Ungrouped {
  type: 'record-tab';
  Tab: ComponentType<RecordSurfaceProps>;
}

/** Una acción sobre un objeto entero: aparece en el buscador (⌘K). */
export interface ObjectActionExtension extends ExtensionCommon, ObjectScoped, Ungrouped {
  type: 'object-action';
  onTrigger: (trigger: ObjectActionTrigger) => void | Promise<void>;
}

/** Un comando general del buscador (⌘K). */
export interface CommandExtension extends ExtensionCommon, Ungrouped {
  type: 'command';
  /** Un comando no está atado a objetos. */
  objects?: never;
  onTrigger: (trigger: CommandTrigger) => void | Promise<void>;
}

export type ExtensionDefinition =
  | RecordActionExtension
  | BulkRecordActionExtension
  | RecordWidgetExtension
  | RecordTabExtension
  | ObjectActionExtension
  | CommandExtension;

/** Las extensiones que corren al hacer clic, sin lugar fijo. */
export type ActionExtension =
  | RecordActionExtension
  | BulkRecordActionExtension
  | ObjectActionExtension
  | CommandExtension;

/** Una página de la app: aparece en la pantalla Apps. Su slug es el nombre de su carpeta. */
export interface PageDefinition {
  /** El nombre que ve la persona en el menú y en el encabezado. */
  name: string;
  icon?: IconName;
  /** `full` ocupa todo el ancho; `centered` deja una columna de lectura. Por defecto, `full`. */
  variant?: 'full' | 'centered';
  Page: ComponentType;
}

// La lista vive en el protocolo (`EXTENSION_TYPES`), pero importarla de ahí
// arrastra el esquema del manifiesto (zod) al archivo del runtime.
const EXTENSION_TYPE_LIST = [
  'record-action',
  'bulk-record-action',
  'record-widget',
  'record-tab',
  'object-action',
  'command'
] as const satisfies readonly ExtensionType[];

const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const OBJECT_KEY = /^[a-z][a-z0-9_]*$/;
const MAX_ID_LENGTH = 64;
const MAX_LABEL_LENGTH = 60;

const invalid = (message: string): never => {
  throw new OlibiaError('invalid', message);
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const checkLabel = (value: unknown, what: string): void => {
  if (typeof value !== 'string' || value.trim() === '' || value.trim().length > MAX_LABEL_LENGTH) {
    invalid(`${what} necesita un texto de hasta ${MAX_LABEL_LENGTH} caracteres.`);
  }
};

/** Los objetos de una extensión como lista, o `null` si aparece en todos. */
export const objectsOf = (extension: ExtensionDefinition): readonly string[] | null => {
  if (extension.type === 'command' || extension.objects === undefined) return null;
  return typeof extension.objects === 'string' ? [extension.objects] : extension.objects;
};

/** Si una extensión corre al hacer clic (tiene `onTrigger`). */
export const isActionExtension = (extension: ExtensionDefinition): extension is ActionExtension =>
  extension.type !== 'record-tab' && extension.type !== 'record-widget';

const defineExtension = <const T extends ExtensionDefinition>(definition: T): T => {
  if (!isRecord(definition)) invalid('defineExtension recibe un objeto.');
  const { type, id } = definition;
  if (!(EXTENSION_TYPE_LIST as readonly string[]).includes(type)) {
    invalid(`\`type\` tiene que ser uno de: ${EXTENSION_TYPE_LIST.join(', ')}.`);
  }
  if (typeof id !== 'string' || id.length > MAX_ID_LENGTH || !ID.test(id)) {
    invalid(`El \`id\` de una extensión va en kebab-case y tiene hasta ${MAX_ID_LENGTH} caracteres.`);
  }
  checkLabel(definition.label, `La extensión \`${id}\`: \`label\``);

  const objects = objectsOf(definition);
  if (definition.type === 'command' && 'objects' in definition) {
    invalid(`La extensión \`${id}\` es un comando: no lleva \`objects\`.`);
  }
  if (objects && (objects.length === 0 || objects.some(key => !OBJECT_KEY.test(key)))) {
    invalid(`La extensión \`${id}\`: \`objects\` lleva slugs de objetos, como \`company\`.`);
  }

  if (definition.type === 'record-tab') {
    if (typeof definition.Tab !== 'function') invalid(`La extensión \`${id}\` necesita el componente \`Tab\`.`);
  } else if (definition.type === 'record-widget') {
    if (typeof definition.Widget !== 'function') {
      invalid(`La extensión \`${id}\` necesita el componente \`Widget\`.`);
    }
  } else if (typeof definition.onTrigger !== 'function') {
    invalid(`La extensión \`${id}\` necesita la función \`onTrigger\`.`);
  }
  return definition;
};

const definePage = <const T extends PageDefinition>(definition: T): T => {
  if (!isRecord(definition)) invalid('definePage recibe un objeto.');
  checkLabel(definition.name, 'Una página: `name`');
  if (typeof definition.Page !== 'function') invalid(`La página «${definition.name}» necesita el componente \`Page\`.`);
  if (definition.variant !== undefined && definition.variant !== 'full' && definition.variant !== 'centered') {
    invalid(`La página «${definition.name}»: \`variant\` es \`full\` o \`centered\`.`);
  }
  return definition;
};

export const Extensions = {
  /**
   * Declara una extensión: una acción, un widget, una pestaña o un comando.
   * Va como exportación por defecto de `src/app/extensions/<carpeta>/extension.tsx`.
   */
  defineExtension,
  /**
   * Declara una página de la app.
   * Va como exportación por defecto de `src/app/pages/<slug>/page.tsx`.
   */
  definePage
};
