import { afterEach, describe, expect, it, vi } from 'vitest';
import { Settings as SharedSettings, isOlibiaError } from './index';
import {
  Headers,
  Request,
  Response,
  SERVER_GLOBAL,
  Settings,
  createWebhookHandler,
  deleteWebhookHandler,
  fetch,
  getAppToken,
  getCurrentUser,
  getUserConnection,
  getUserToken,
  getWorkspaceConnection,
  kv,
  listWebhookHandlers,
  process as serverProcess,
  timingSafeEqual,
  updateWebhookHandler,
  type ServerRuntime
} from './server';

const schema = SharedSettings.defineWorkspaceSchema({ api_host: SharedSettings.string(), days: SharedSettings.number() });

const target = globalThis as { [SERVER_GLOBAL]?: ServerRuntime };

afterEach(() => {
  delete target[SERVER_GLOBAL];
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('olibia/server outside a server runtime', () => {
  it('fails every helper with the documented unavailable error', async () => {
    const calls: (() => Promise<unknown>)[] = [
      () => getUserToken(),
      () => getAppToken(),
      () => getCurrentUser(),
      () => kv.get('key'),
      () => kv.set('key', 1),
      () => kv.delete('key'),
      () => getWorkspaceConnection('billing'),
      () => getUserConnection('billing'),
      () => createWebhookHandler({ fileName: 'src/app/webhooks/payments.webhook.ts' }),
      () => updateWebhookHandler('wh_1', {}),
      () => deleteWebhookHandler('wh_1'),
      () => listWebhookHandlers(),
      () => Settings.getSettings(schema),
      () => Settings.setSettings(schema, { days: 3 })
    ];

    for (const call of calls) {
      const error: unknown = await call().then(
        () => null,
        (reason: unknown) => reason
      );
      expect(isOlibiaError(error) && error.code).toBe('server_functions_unavailable');
    }
  });
});

describe('olibia/server inside a server runtime', () => {
  it('delegates to what the runtime provides', async () => {
    const store = new Map<string, unknown>();
    const settings: Record<string, string | number | boolean | null> = { api_host: 'api.example.com' };
    const runtime: ServerRuntime = {
      getUserToken: async () => 'user-token',
      getAppToken: async () => 'app-token',
      getCurrentUser: async () => ({ id: 'user_1' }),
      kv: {
        get: async <T>(key: string) => (store.get(key) as T | undefined) ?? null,
        set: async (key, value) => void store.set(key, value),
        delete: async key => void store.delete(key)
      },
      getWorkspaceConnection: async () => ({ kind: 'secret', value: 'workspace-secret' }),
      getUserConnection: async () => ({ kind: 'oauth2', accessToken: 'user-access' }),
      webhooks: {
        create: async input => ({ id: 'wh_1', url: 'https://hooks.example.com/wh_1', fileName: input.fileName }),
        update: async (id, input) => ({ id, url: 'https://hooks.example.com/wh_1', fileName: input.fileName ?? 'unchanged' }),
        delete: async () => undefined,
        list: async () => []
      },
      settings: {
        get: async () => settings,
        set: async (key, value) => void (settings[key] = value)
      }
    };
    target[SERVER_GLOBAL] = runtime;

    expect(await getUserToken()).toBe('user-token');
    expect(await getCurrentUser()).toEqual({ id: 'user_1' });
    await kv.set('balance', 1200);
    expect(await kv.get<number>('balance')).toBe(1200);
    await kv.delete('balance');
    expect(await kv.get('balance')).toBeNull();
    expect(await getWorkspaceConnection('billing')).toEqual({ kind: 'secret', value: 'workspace-secret' });
    expect((await createWebhookHandler({ fileName: 'src/app/webhooks/payments.webhook.ts' })).id).toBe('wh_1');
    await Settings.setSettings(schema, { days: 30 });
    expect(await Settings.getSettings(schema)).toEqual({ api_host: 'api.example.com', days: 30 });
  });
});

describe('timingSafeEqual', () => {
  it('compares strings and bytes without a server runtime', () => {
    expect(timingSafeEqual('signature', 'signature')).toBe(true);
    expect(timingSafeEqual('signature', 'signaturf')).toBe(false);
    expect(timingSafeEqual('short', 'longer value')).toBe(false);
    expect(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(timingSafeEqual('', '')).toBe(true);
  });
});

describe('the network and the environment of the server', () => {
  it('sends a request through the fetch of the platform', async () => {
    const calls: { url: string; method: string; accept: string | null }[] = [];
    vi.stubGlobal('fetch', async (input: Request) => {
      calls.push({ url: input.url, method: input.method, accept: input.headers.get('accept') });
      return Response.json({ invoices: 3 }, { status: 201, headers: { 'x-signature': 'abc' } });
    });

    const headers = new Headers({ accept: 'application/json' });
    const response = await fetch(new Request('https://api.example.com/invoices', { method: 'POST', headers, body: '{}' }));

    expect(calls).toEqual([{ url: 'https://api.example.com/invoices', method: 'POST', accept: 'application/json' }]);
    expect(response.status).toBe(201);
    expect(response.ok).toBe(true);
    expect(response.headers.get('x-signature')).toBe('abc');
    expect(await response.json<{ invoices: number }>()).toEqual({ invoices: 3 });
  });

  it('fails with the unavailable error where there is no fetch', async () => {
    vi.stubGlobal('fetch', undefined);

    await expect(fetch('https://api.example.com')).rejects.toMatchObject({ code: 'server_functions_unavailable' });
  });

  it('reads the environment when it is asked for', () => {
    vi.stubEnv('BILLING_HOST', 'billing.example.com');

    expect(serverProcess.env.BILLING_HOST).toBe('billing.example.com');
    expect(serverProcess.env.NOT_SET_ANYWHERE).toBeUndefined();
  });
});
