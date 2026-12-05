import type { JSX } from 'react/jsx-runtime';

type Component<P> = (props: P) => JSX.Element;

export declare const Section: Component<{ title?: string; children?: unknown }>;
export declare const Stack: Component<{ children?: unknown }>;
export declare const RecordFields: Component<{ fields: string[]; editable?: boolean }>;
export declare const Typography: {
  Title: Component<{ children?: string }>;
  Body: Component<{ children?: string }>;
};
export declare const showToast: (options: { title: string; text?: string; variant?: string }) => Promise<void>;
export declare const confirm: (options: { title: string }) => Promise<boolean>;
export declare const fetch: (url: string) => Promise<{ status: number; ok: boolean; body: unknown }>;
export declare const runRecordBatches: (
  recordIds: readonly string[],
  run: (batch: string[]) => void | Promise<void>
) => Promise<{ total: number; succeeded: number; failed: number }>;
export declare const callServerFunction: (fn: string, args?: readonly unknown[]) => Promise<unknown>;

interface SettingsForm {
  Form: Component<{ children?: unknown }>;
  Toggle: Component<{ name: string; label: string }>;
}

export declare const Settings: {
  useForm: (schema: unknown) => SettingsForm;
};
