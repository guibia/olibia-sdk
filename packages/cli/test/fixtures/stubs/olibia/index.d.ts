import type { JSX } from 'react/jsx-runtime';

type Component<P = Record<string, never>> = (props: P) => JSX.Element;

export interface Register {}

interface Trigger {
  recordId: string;
  object: string;
  recordIds: string[];
}

interface ExtensionInput {
  type: 'record-action' | 'bulk-record-action' | 'record-widget' | 'record-tab' | 'object-action' | 'command';
  id: string;
  label: string;
  icon?: string;
  objects?: string | readonly string[];
  group?: string;
  onTrigger?: (trigger: Trigger) => void | Promise<void>;
  Widget?: Component;
  Tab?: Component;
}

interface PageInput {
  name: string;
  icon?: string;
  variant?: 'full' | 'centered';
  Page: Component;
}

interface Field<T> {
  kind: string;
  __value?: T;
}

export declare const Extensions: {
  defineExtension: <const T extends ExtensionInput>(definition: T) => T;
  definePage: <const T extends PageInput>(definition: T) => T;
};

export declare const Settings: {
  string: () => Field<string>;
  number: () => Field<number>;
  boolean: () => Field<boolean>;
  defineWorkspaceSchema: <const S extends Record<string, Field<unknown>>>(fields: S) => { fields: S };
  defineWorkspacePage: <S>(schema: S, Page: Component) => { schema: S; Page: Component };
};

export declare const defineConfig: <const T extends { name: string }>(config: T) => T;
export declare const registerApp: (app: unknown) => void;
