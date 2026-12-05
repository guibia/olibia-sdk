import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { LOAD_TYPE, parseAppMessage, type AppMessage } from '@olibia-internal/protocol';
import { afterEach, describe, expect, it } from 'vitest';

// Runs the file that olibia-web serves, as built, inside a context that only
// has what a Worker has: no `require`, no `process`, no DOM.

const DIST = new URL('../dist/', import.meta.url);
const MANIFEST = new URL('runtime-manifest.json', DIST);

interface RuntimeManifest {
  file: string;
  sha256: string;
  bytes: number;
  protocol: number;
  runtime: string;
  major: number;
  react: string;
}

const readManifest = (): RuntimeManifest => {
  if (!existsSync(MANIFEST)) throw new Error('Build the runtime first: corepack pnpm --filter @olibia-internal/runtime build');
  return JSON.parse(readFileSync(MANIFEST, 'utf8')) as RuntimeManifest;
};

const APP = `
(() => {
  const { React, jsxRuntime, client, shared } = globalThis.__OLIBIA_SDK__;
  const Page = () => {
    const [count, setCount] = React.useState(0);
    return jsxRuntime.jsxs(client.Stack, {
      children: [
        jsxRuntime.jsx(client.Typography.Body, { children: 'Clicks: ' + count }),
        jsxRuntime.jsx(client.Button, { onClick: () => setCount(count + 1), children: 'Count' })
      ]
    });
  };
  shared.registerApp({ pages: { home: shared.Extensions.definePage({ name: 'Home', Page }) } });
})();
`;

const channels: MessageChannel[] = [];

afterEach(() => {
  for (const channel of channels.splice(0)) {
    channel.port1.close();
    channel.port2.close();
  }
});

/** Boots the built runtime in a Worker-like context and returns the host end of its port. */
const bootBuiltRuntime = (code: string) => {
  const manifest = readManifest();
  const source = readFileSync(new URL(manifest.file, DIST), 'utf8');
  const blobs = new Map<string, ArrayBuffer>();
  const listeners = new Set<(event: unknown) => void>();
  let closed = false;

  class WorkerBlob {
    constructor(readonly parts: ArrayBuffer[]) {}
  }
  const sandbox: Record<string, unknown> = {
    console,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    MessageChannel,
    performance,
    Blob: WorkerBlob,
    URL: {
      createObjectURL: (blob: WorkerBlob) => {
        const url = `blob:test/${blobs.size + 1}`;
        const [part] = blob.parts;
        if (part) blobs.set(url, part);
        return url;
      },
      revokeObjectURL: (url: string) => void blobs.delete(url)
    },
    addEventListener: (_type: string, listener: (event: unknown) => void) => void listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: unknown) => void) => void listeners.delete(listener),
    close: () => {
      closed = true;
    }
  };
  sandbox.self = sandbox;
  const context = vm.createContext(sandbox);
  sandbox.importScripts = (url: string) => {
    const bytes = blobs.get(url);
    if (!bytes) throw new Error(`Unknown script: ${url}`);
    vm.runInContext(new TextDecoder().decode(bytes), context);
  };

  vm.runInContext(source, context);

  const channel = new MessageChannel();
  channels.push(channel);
  const received: AppMessage[] = [];
  const invalid: unknown[] = [];
  const waiters = new Set<() => void>();
  channel.port1.onmessage = event => {
    const message = parseAppMessage(event.data);
    if (message) received.push(message);
    else invalid.push(event.data);
    for (const waiter of [...waiters]) waiter();
  };
  // The frame forwards the port to the Worker in one message.
  for (const listener of [...listeners]) listener({ data: { type: 'olibia.app.port' }, ports: [channel.port2] });

  const bytes = new TextEncoder().encode(code);
  const bundle = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(bundle).set(bytes);
  channel.port1.postMessage({ type: LOAD_TYPE, bundle, environment: { theme: 'light', locale: 'es' }, dev: false });

  const eventsOf = (name: string) =>
    received.filter(message => message.t === 'evt' && message.m === name).map(message => (message as { p?: unknown }).p);
  const waitFor = (check: () => boolean): Promise<void> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for the runtime.')), 2000);
      const attempt = (): void => {
        if (!check()) return;
        clearTimeout(timer);
        waiters.delete(attempt);
        resolve();
      };
      waiters.add(attempt);
      attempt();
    });

  return { manifest, source, port: channel.port1, received, invalid, eventsOf, waitFor, isClosed: () => closed, sandbox };
};

describe('the built runtime file', () => {
  it('matches its manifest', () => {
    const manifest = readManifest();
    const bytes = readFileSync(new URL(manifest.file, DIST));

    expect(manifest.file).toMatch(/^runtime\.v1\.[a-f0-9]{10}\.js$/);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(manifest.sha256);
    expect(manifest.file).toContain(manifest.sha256.slice(0, 10));
    expect(bytes.byteLength).toBe(manifest.bytes);
    expect(manifest).toMatchObject({ protocol: 1, runtime: '1.0.0', major: 1 });
  });

  it('boots in a Worker-like context, paints a page and handles an event', async () => {
    const runtime = bootBuiltRuntime(APP);
    await runtime.waitFor(() => runtime.eventsOf('ready').length === 1);

    expect(runtime.eventsOf('ready')).toEqual([
      {
        protocol: 1,
        runtime: runtime.manifest.runtime,
        react: runtime.manifest.react,
        catalog: expect.stringMatching(/^[a-f0-9]{64}$/),
        surfaces: ['page:home']
      }
    ]);
    expect(Object.keys(runtime.sandbox.__OLIBIA_SDK__ as object).sort()).toEqual(['React', 'client', 'jsxRuntime', 'shared']);

    runtime.port.postMessage({
      v: 1,
      t: 'evt',
      m: 'root.open',
      p: {
        root: 'r1',
        surface: { kind: 'page', slug: 'home' },
        context: {
          app: { id: 'app_1', slug: 'sample', version: '1.0.0' },
          user: { id: 'user_1' },
          workspace: { id: 'workspace_1' },
          theme: 'light',
          locale: 'es',
          platform: 'web',
          dev: false
        }
      }
    });
    await runtime.waitFor(() => runtime.eventsOf('tree.commit').length === 1);
    expect(runtime.eventsOf('tree.commit')[0]).toEqual({
      root: 'r1',
      seq: 1,
      ops: [
        ['c', 3, 'stack', {}, []],
        ['c', 1, 'text', { variant: 'body', content: 'Clicks: 0' }, []],
        ['a', 3, 1],
        ['c', 2, 'button', { label: 'Count' }, ['onClick']],
        ['a', 3, 2],
        ['a', 0, 3]
      ]
    });

    runtime.port.postMessage({ v: 1, t: 'req', id: 'h1', m: 'event.dispatch', p: { root: 'r1', node: 2, name: 'onClick' } });
    await runtime.waitFor(() => runtime.received.some(message => message.t === 'res' && message.id === 'h1'));

    expect(runtime.eventsOf('tree.commit')[1]).toEqual({
      root: 'r1',
      seq: 2,
      ops: [['u', 1, { content: 'Clicks: 1' }, [], null]]
    });
    expect(runtime.received.at(-1)).toEqual({ v: 1, t: 'res', id: 'h1', ok: true, p: {} });
    expect(runtime.invalid).toEqual([]);

    runtime.port.postMessage({ v: 1, t: 'evt', m: 'dispose', p: {} });
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(runtime.isClosed()).toBe(true);
  });

  it('reports a load error when the code of the app does not parse', async () => {
    const runtime = bootBuiltRuntime('const = (');
    await runtime.waitFor(() => runtime.eventsOf('root.error').length === 1);

    expect(runtime.eventsOf('root.error')[0]).toMatchObject({ root: '', code: 'load_error' });
    expect(runtime.eventsOf('ready')).toEqual([]);
  });

  it('carries its own React and neither the manifest schema nor a DOM renderer', () => {
    const { source } = bootBuiltRuntime(APP);

    expect(source).toContain('__OLIBIA_SDK__');
    expect(source).not.toMatch(/ZodError|react-dom/);
    expect(source).not.toContain('process.env');
  });
});
