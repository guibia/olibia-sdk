import { PROTOCOL_VERSION, RUNTIME_MAJOR } from '@olibia-internal/protocol';
import { describe, expect, it } from 'vitest';
import {
  Extensions,
  OlibiaError,
  SDK_INFO,
  ServerFunctionsUnavailableError,
  Settings,
  UnavailableError,
  defineConfig,
  isOlibiaError,
  registerApp
} from './index';

const invalid = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    if (isOlibiaError(error) && error.code === 'invalid') return error.message;
    throw error;
  }
  throw new Error('It did not throw.');
};

describe('Extensions.defineExtension', () => {
  it('returns the definition it receives', () => {
    const definition = { type: 'record-action', id: 'start-collection', label: 'Start collection', onTrigger: () => undefined } as const;

    expect(Extensions.defineExtension(definition)).toBe(definition);
  });

  it('rejects an id that is not kebab-case or is too long', () => {
    const base = { type: 'command', label: 'Open', onTrigger: () => undefined } as const;

    expect(invalid(() => Extensions.defineExtension({ ...base, id: 'Open_Help' }))).toContain('kebab-case');
    expect(invalid(() => Extensions.defineExtension({ ...base, id: 'a'.repeat(65) }))).toContain('64');
  });

  it('rejects a definition without what its type needs', () => {
    const incomplete = { type: 'record-tab', id: 'collections', label: 'Collections' } as unknown as Parameters<
      typeof Extensions.defineExtension
    >[0];
    const unknownType = { type: 'sidebar', id: 'collections', label: 'Collections' } as unknown as Parameters<
      typeof Extensions.defineExtension
    >[0];

    expect(invalid(() => Extensions.defineExtension(incomplete))).toContain('`Tab`');
    expect(invalid(() => Extensions.defineExtension(unknownType))).toContain('record-action');
    expect(invalid(() => Extensions.defineExtension({ type: 'command', id: 'open', label: ' ', onTrigger: () => undefined }))).toContain(
      '`label`'
    );
  });

  it('rejects objects that are not object slugs', () => {
    expect(
      invalid(() =>
        Extensions.defineExtension({ type: 'object-action', id: 'import', label: 'Import', objects: ['Sales Deal'], onTrigger: () => undefined })
      )
    ).toContain('`objects`');
  });
});

describe('Extensions.definePage', () => {
  it('accepts a page and rejects one without its component or with an unknown variant', () => {
    const Page = () => null;

    expect(Extensions.definePage({ name: 'Summary', variant: 'centered', Page }).Page).toBe(Page);
    expect(invalid(() => Extensions.definePage({ name: 'Summary' } as unknown as Parameters<typeof Extensions.definePage>[0]))).toContain(
      '`Page`'
    );
    expect(
      invalid(() => Extensions.definePage({ name: 'Summary', variant: 'wide', Page } as unknown as Parameters<typeof Extensions.definePage>[0]))
    ).toContain('`variant`');
  });
});

describe('Settings', () => {
  it('declares a schema of strings, numbers and booleans', () => {
    const schema = Settings.defineWorkspaceSchema({ api_host: Settings.string(), days: Settings.number(), notify: Settings.boolean() });

    expect(Object.fromEntries(Object.entries(schema.fields).map(([key, field]) => [key, field.kind]))).toEqual({
      api_host: 'string',
      days: 'number',
      notify: 'boolean'
    });
    expect(Settings.defineWorkspacePage(schema, () => null).schema).toBe(schema);
  });

  it('rejects a setting name that is not a lowercase key', () => {
    expect(invalid(() => Settings.defineWorkspaceSchema({ 'API Host': Settings.string() }))).toContain('API Host');
  });
});

describe('configuration, errors and versions', () => {
  it('returns the configuration as it is', () => {
    const config = { slug: 'collections', name: 'Collections', scopes: ['records:read'] } as const;

    expect(defineConfig(config)).toBe(config);
  });

  it('gives each unavailable code its own error class', () => {
    expect(new UnavailableError()).toMatchObject({ code: 'unavailable', name: 'UnavailableError' });
    expect(new ServerFunctionsUnavailableError()).toMatchObject({ code: 'server_functions_unavailable' });
    expect(new OlibiaError('forbidden').message).not.toBe('');
    expect(isOlibiaError(new UnavailableError())).toBe(true);
    expect(isOlibiaError(new Error('plain'))).toBe(false);
    expect(new UnavailableError()).toBeInstanceOf(OlibiaError);
  });

  it('cannot register an app outside Olibia', () => {
    expect(() => registerApp({ pages: {} })).toThrowError(UnavailableError);
  });

  it('describes what an app is compiled with', () => {
    expect(SDK_INFO).toMatchObject({ runtime: RUNTIME_MAJOR, protocol: PROTOCOL_VERSION });
    expect(SDK_INFO.catalog).toMatch(/^[a-f0-9]{64}$/);
  });
});
