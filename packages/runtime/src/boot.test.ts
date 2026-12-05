import { readFileSync } from 'node:fs';
import { LOAD_TYPE, RUNTIME_MAJOR } from '@olibia-internal/protocol';
import { describe, expect, it } from 'vitest';
import { forwardConsole, parseLoadMessage, type ConsoleLike } from './boot';
import { CATALOG_HASH } from './client/catalog.generated';
import { sdkGlobal } from './global';
import { FakeHost } from './testing/fakeHost';
import { startHost } from './testing/support';
import { RUNTIME_VERSION } from './version';

// What `olibia build` emits: an IIFE whose imports of `react`, `olibia` and
// `olibia/client` point at the global the runtime sets before evaluating it.
const BUNDLE = `
(() => {
  const { React, jsxRuntime, client, shared } = globalThis.__OLIBIA_SDK__;
  const Page = () => {
    const [count] = React.useState(2);
    return jsxRuntime.jsx(client.Typography.Title, { children: 'From a bundle: ' + count });
  };
  shared.registerApp({ pages: { home: shared.Extensions.definePage({ name: 'Home', Page }) } });
})();
`;

describe('loading the code of the app', () => {
  it('evaluates a bundle that takes React and the SDK from the global', async () => {
    const host = await startHost({ bundle: BUNDLE });

    expect(host.ready?.surfaces).toEqual(['page:home']);
    expect(host.ready?.catalog).toBe(CATALOG_HASH);

    const root = await host.openPage('home');
    expect(root.toJSON()).toEqual([{ type: 'text', props: { variant: 'title', content: 'From a bundle: 2' } }]);
  });

  it('reports a load error instead of crashing when the code has a syntax error', async () => {
    const host = await startHost({ bundle: 'const = this is not javascript (' });

    expect(host.ready).toBeNull();
    expect(host.errors).toHaveLength(1);
    expect(host.errors[0]).toMatchObject({ root: '', code: 'load_error' });
    // The runtime is still alive and answers.
    await host.ping();
  });

  it('reports a load error when the code throws or registers nothing', async () => {
    const throwing = await startHost({ bundle: 'throw new Error("The app failed to start.");' });
    expect(throwing.errors).toEqual([{ root: '', code: 'load_error', message: 'The app failed to start.' }]);

    const silent = await startHost({ bundle: 'globalThis.__loaded = true;' });
    expect(silent.errors).toEqual([
      { root: '', code: 'load_error', message: 'El código de la app cargó, pero no registró ningún lugar.' }
    ]);
  });

  it('sets the global while the runtime lives and removes it on dispose', async () => {
    const host = await FakeHost.start({ bundle: BUNDLE });
    expect(Object.keys(sdkGlobal() ?? {}).sort()).toEqual(['React', 'client', 'jsxRuntime', 'shared']);

    await host.dispose();
    expect(sdkGlobal()).toBeUndefined();
  });
});

describe('parseLoadMessage', () => {
  const bundle = new ArrayBuffer(4);

  it('accepts the load message of the protocol', () => {
    expect(
      parseLoadMessage({ type: LOAD_TYPE, bundle, environment: { theme: 'dark', locale: 'es' }, dev: true })
    ).toEqual({ type: LOAD_TYPE, bundle, environment: { theme: 'dark', locale: 'es' }, dev: true });
  });

  it('rejects anything else', () => {
    expect(parseLoadMessage(null)).toBeNull();
    expect(parseLoadMessage({ type: 'other', bundle, environment: { theme: 'dark', locale: 'es' } })).toBeNull();
    expect(parseLoadMessage({ type: LOAD_TYPE, bundle: 'code', environment: { theme: 'dark', locale: 'es' } })).toBeNull();
    expect(parseLoadMessage({ type: LOAD_TYPE, bundle, environment: { theme: 'blue', locale: 'es' } })).toBeNull();
  });
});

describe('forwardConsole', () => {
  it('copies what the app logs and restores the console afterwards', () => {
    const printed: string[] = [];
    const target: ConsoleLike = {
      log: (...values) => void printed.push(`log:${values.join(' ')}`),
      info: (...values) => void printed.push(`info:${values.join(' ')}`),
      warn: (...values) => void printed.push(`warn:${values.join(' ')}`),
      error: (...values) => void printed.push(`error:${values.join(' ')}`)
    };
    const original = target.log;
    const sent: [string, string][] = [];

    const restore = forwardConsole(target, (level, message) => sent.push([level, message]));
    target.log('loaded', { rows: 2 });
    target.warn('slow');
    target.error(new Error('failed').message);
    restore();
    target.log('after');

    expect(sent).toEqual([
      ['info', 'loaded {"rows":2}'],
      ['warn', 'slow'],
      ['error', 'failed']
    ]);
    expect(printed).toEqual(['log:loaded [object Object]', 'warn:slow', 'error:failed', 'log:after']);
    expect(target.log).toBe(original);
  });
});

describe('versions', () => {
  it('keeps the runtime version in sync with the package and the protocol', () => {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version: string;
      dependencies: Record<string, string>;
    };
    expect(RUNTIME_VERSION).toBe(manifest.version);
    expect(Number(RUNTIME_VERSION.split('.')[0])).toBe(RUNTIME_MAJOR);
    // React and its reconciler are pinned: the runtime file must be reproducible.
    for (const name of ['react', 'react-reconciler', 'scheduler']) {
      expect(manifest.dependencies[name]).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
});
