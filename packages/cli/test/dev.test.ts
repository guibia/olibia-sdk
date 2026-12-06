import { createHash, createHmac } from 'node:crypto';
import { parseManifest } from '@olibia-internal/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import { decideEgress, matchesPermittedHost, performSignedFetch, signRequest } from '../src/dev/egress';
import { createPairingCode, isPairingCode, samePairingCode } from '../src/dev/pairing';
import { startDevServer, type DevBuildState } from '../src/dev/server';
import { startDev, type DevEvent, type DevSession } from '../src/dev/session';
import { cleanupProjects, createProject, read, replaceIn, write } from './helpers';

const sessions: DevSession[] = [];

afterEach(async () => {
  for (const session of sessions.splice(0)) await session.close();
  cleanupProjects();
});

const OLIBIA = 'https://app.olibia.com';

/** How long the watcher test waits for a rebuild. Generous: under load the first events can take seconds. */
const WATCH_TIMEOUT_MS = 60_000;

interface Upstream {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | null;
}

/** A fake of the outside world: records what the dev server sends and answers with JSON. */
const upstream = (answer: (request: Upstream) => Response = () => Response.json({ balance: 1250000 })) => {
  const requests: Upstream[] = [];
  const fetchImpl = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const request: Upstream = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: { ...(init?.headers as Record<string, string>) },
      body: typeof init?.body === 'string' ? init.body : null
    };
    requests.push(request);
    return answer(request);
  }) as typeof fetch;
  return { requests, fetchImpl };
};

const start = async (root: string, options: { fetchImpl?: typeof fetch; events?: DevEvent[] } = {}): Promise<DevSession> => {
  const session = await startDev({
    root,
    port: 0,
    watch: false,
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.events ? { onEvent: event => void options.events?.push(event) } : {})
  });
  sessions.push(session);
  return session;
};

const post = (url: string, body: unknown): Promise<Response> =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: OLIBIA }, body: JSON.stringify(body) });

/** Reads server-sent events until `count` of them arrived. */
const readEvents = async (response: Response, count: number): Promise<{ buildId: string | null; ok: boolean }[]> => {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('The events response has no body.');
  const decoder = new TextDecoder();
  const events: { buildId: string | null; ok: boolean }[] = [];
  let buffer = '';
  while (events.length < count) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let end = buffer.indexOf('\n\n');
    while (end !== -1) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const data = block.split('\n').find(line => line.startsWith('data: '));
      if (block.includes('event: build') && data) events.push(JSON.parse(data.slice(6)) as { buildId: string | null; ok: boolean });
      end = buffer.indexOf('\n\n');
    }
  }
  await reader.cancel();
  return events;
};

describe('pairing code', () => {
  it('is four groups that are easy to copy, compared without caring about dashes or case', () => {
    const code = createPairingCode();

    expect(isPairingCode(code)).toBe(true);
    expect(code).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
    expect(samePairingCode(code.toUpperCase().replaceAll('-', ''), code)).toBe(true);
    expect(samePairingCode(createPairingCode(), code)).toBe(false);
  });
});

describe('dev server', () => {
  it('serves the manifest and the client code under the pairing code', async () => {
    const session = await start(createProject());

    expect(session.url).toBe(`http://localhost:${session.port}/${session.code}`);

    const manifestResponse = await fetch(`${session.url}/manifest.json`, { headers: { Origin: OLIBIA } });
    const parsed = parseManifest(await manifestResponse.json());
    if (!parsed.ok) throw new Error('The served manifest does not parse.');
    expect(manifestResponse.headers.get('access-control-allow-origin')).toBe(OLIBIA);
    expect(manifestResponse.headers.get('cache-control')).toBe('no-store');
    expect(manifestResponse.headers.get('x-olibia-build-id')).toBe(session.state().buildId);

    const clientResponse = await fetch(`${session.url}/client.js`);
    const client = new Uint8Array(await clientResponse.arrayBuffer());
    expect(clientResponse.headers.get('content-type')).toContain('text/javascript');
    expect(createHash('sha256').update(client).digest('hex')).toBe(parsed.manifest.bundle?.sha256);
    expect(client.byteLength).toBe(parsed.manifest.bundle?.bytes);

    const status = (await (await fetch(`${session.url}/status`)).json()) as Record<string, unknown>;
    expect(status).toMatchObject({ name: 'olibia-dev', slug: 'cobros', version: '1.2.0', ok: true, buildId: session.state().buildId });
  });

  it('answers nothing without the pairing code', async () => {
    const session = await start(createProject());

    const wrong = await fetch(`${session.origin}/aaaa-bbbb-cccc-dddd/manifest.json`, { headers: { Origin: OLIBIA } });
    const none = await fetch(`${session.origin}/manifest.json`);

    expect(wrong.status).toBe(404);
    expect(wrong.headers.get('access-control-allow-origin')).toBeNull();
    expect(none.status).toBe(404);
  });

  it('answers the preflight of Olibia and allows the private network', async () => {
    const session = await start(createProject());

    const response = await fetch(`${session.url}/fetch`, {
      method: 'OPTIONS',
      headers: { Origin: OLIBIA, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Private-Network': 'true' }
    });

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(OLIBIA);
    expect(response.headers.get('access-control-allow-private-network')).toBe('true');
    expect(response.headers.get('access-control-allow-methods')).toContain('POST');
  });

  it('rejects an origin that is not Olibia and tells the person', async () => {
    const events: DevEvent[] = [];
    const session = await start(createProject(), { events });

    const response = await fetch(`${session.url}/manifest.json`, { headers: { Origin: 'https://evil.example.com' } });
    const local = await fetch(`${session.url}/manifest.json`, { headers: { Origin: 'http://localhost:3000' } });

    expect(response.status).toBe(403);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(events).toContainEqual({ type: 'origin-rejected', origin: 'https://evil.example.com' });
    expect(local.status).toBe(200);
  });

  it('accepts an extra origin when asked to', async () => {
    const session = await startDev({ root: createProject(), port: 0, watch: false, origins: ['https://staging.example.com'] });
    sessions.push(session);

    const response = await fetch(`${session.url}/status`, { headers: { Origin: 'https://staging.example.com' } });

    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('https://staging.example.com');
  });

  it('sends the build id on connect and a new one after each rebuild', async () => {
    const root = createProject();
    const session = await start(root);
    const first = session.state().buildId;

    const response = await fetch(`${session.url}/events`, { headers: { Origin: OLIBIA } });
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const reading = readEvents(response, 2);
    replaceIn(root, 'src/app/pages/summary/page.tsx', 'Cartera del mes', 'Cartera de la semana');
    await session.rebuild('src/app/pages/summary/page.tsx');
    const events = await reading;

    expect(events[0]).toMatchObject({ buildId: first, ok: true });
    expect(events[1]?.ok).toBe(true);
    expect(events[1]?.buildId).not.toBe(first);
    expect(events[1]?.buildId).toBe(session.state().buildId);
    expect(await (await fetch(`${session.url}/client.js`)).text()).toContain('Cartera de la semana');
  });

  it('keeps serving the last good build when the code breaks', async () => {
    const root = createProject();
    const session = await start(root);
    const good = session.state().buildId;

    replaceIn(root, 'src/app/extensions/start/extension.tsx', "id: 'start-collection'", "id: 'Start'");
    await session.rebuild();

    expect(session.state()).toMatchObject({ ok: false, buildId: good });
    expect(session.state().issues).toMatchObject([{ code: 'invalid_extension_id' }]);
    expect((await fetch(`${session.url}/manifest.json`)).status).toBe(200);
    const status = (await (await fetch(`${session.url}/status`)).json()) as { ok: boolean; issues: unknown[] };
    expect(status).toMatchObject({ ok: false, issues: [{ code: 'invalid_extension_id' }] });
  });

  it('runs a server function on this machine, as the person Olibia names', async () => {
    const events: DevEvent[] = [];
    const session = await start(createProject(), { events });

    const anonymous = await post(`${session.url}/server/call`, { fn: 'lib/balance', args: ['900123456'] });
    const named = await post(`${session.url}/server/call`, {
      fn: 'lib/balance',
      args: ['900123456'],
      context: { user: { id: 'user-7', name: 'Ana' } }
    });

    expect(anonymous.status).toBe(200);
    expect(await anonymous.json()).toMatchObject({
      result: { taxId: '900123456', balance: 1250000, marker: 'only-on-the-server', user: 'dev' }
    });
    expect(await named.json()).toMatchObject({ result: { user: 'user-7' } });
    expect(events.filter(event => event.type === 'server-call')).toHaveLength(2);
  });

  it('returns the error of a function as data and 404 for one that does not exist', async () => {
    const session = await start(createProject());

    const thrown = await post(`${session.url}/server/call`, { fn: 'lib/balance', args: ['boom'] });
    const unknown = await post(`${session.url}/server/call`, { fn: 'lib/missing', args: [] });
    const invalid = await post(`${session.url}/server/call`, { args: [] });

    expect(thrown.status).toBe(200);
    expect(await thrown.json()).toMatchObject({ error: { name: 'Error', message: 'ERP unavailable' } });
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toMatchObject({ code: 'not_found', detail: 'unknown_function' });
    expect(invalid.status).toBe(400);
  });

  it('picks up a changed server function without restarting', async () => {
    const root = createProject();
    const session = await start(root);
    const before = session.state().buildId;

    replaceIn(root, 'src/lib/balance.server.ts', 'balance: 1250000', 'balance: 42');
    await session.rebuild();

    const response = await post(`${session.url}/server/call`, { fn: 'lib/balance', args: ['900123456'] });
    expect(await response.json()).toMatchObject({ result: { balance: 42 } });
    expect(session.state().buildId).not.toBe(before);
  });

  it('makes the outbound call only to a permitted host', async () => {
    const { requests, fetchImpl } = upstream();
    const root = createProject();
    write(root, '.env.local', 'OLIBIA_CONNECTION_ERP=secret-erp-token\nOLIBIA_SIGNING_SECRET=signing-secret\n');
    const session = await start(root, { fetchImpl });

    const allowed = await post(`${session.url}/fetch`, {
      url: 'https://erp.example.com/api/saldos/900123456',
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: 'Bearer stolen', 'X-App-Trace': 'abc', Cookie: 'session=1' },
      body: { taxId: '900123456' },
      connection: 'erp'
    });
    const outside = await post(`${session.url}/fetch`, { url: 'https://evil.example.com/api/saldos' });
    const prefix = await post(`${session.url}/fetch`, { url: 'https://erp.example.com/apiv2/saldos' });
    const lookalike = await post(`${session.url}/fetch`, { url: 'https://erp.example.com.evil.dev/api/saldos' });
    const insecure = await post(`${session.url}/fetch`, { url: 'http://erp.example.com/api/saldos' });

    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toMatchObject({ status: 200, body: { balance: 1250000 }, headers: { 'content-type': 'application/json' } });
    for (const response of [outside, prefix, lookalike]) {
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: 'host_not_permitted' });
    }
    expect(insecure.status).toBe(400);

    // Only the permitted call left this machine.
    expect(requests).toHaveLength(1);
    const [request] = requests;
    expect(request?.url).toBe('https://erp.example.com/api/saldos/900123456');
    expect(request?.method).toBe('POST');
    expect(request?.body).toBe('{"taxId":"900123456"}');
    expect(request?.headers).toMatchObject({
      accept: 'application/json',
      'content-type': 'application/json',
      'x-app-trace': 'abc',
      authorization: 'Bearer secret-erp-token',
      'x-olibia-app-id': 'cobros'
    });
    expect(request?.headers.cookie).toBeUndefined();

    const timestamp = request?.headers['x-olibia-timestamp'] ?? '';
    const bodyHash = createHash('sha256').update('{"taxId":"900123456"}').digest('hex');
    const expected = createHmac('sha256', 'signing-secret')
      .update(`v1:${timestamp}:POST:https://erp.example.com/api/saldos/900123456:${bodyHash}`)
      .digest('hex');
    expect(request?.headers['x-olibia-signature']).toBe(`v1=${expected}`);
  });

  it('asks for the credential of a declared connection and refuses one that is not declared', async () => {
    const { requests, fetchImpl } = upstream();
    const session = await start(createProject(), { fetchImpl });

    const missing = await post(`${session.url}/fetch`, { url: 'https://erp.example.com/api/saldos', connection: 'erp' });
    const undeclared = await post(`${session.url}/fetch`, { url: 'https://erp.example.com/api/saldos', connection: 'crm' });

    expect(missing.status).toBe(409);
    const body = (await missing.json()) as { detail: string; message: string };
    expect(body.detail).toBe('connection_missing');
    expect(body.message).toContain('OLIBIA_CONNECTION_ERP');
    expect(undeclared.status).toBe(403);
    expect(await undeclared.json()).toMatchObject({ detail: 'connection_not_declared' });
    expect(requests).toHaveLength(0);
  });

  it('rebuilds by itself when a file of the project changes', async () => {
    const root = createProject();
    const page = 'src/app/pages/summary/page.tsx';
    const original = read(root, page);

    // The signal the test waits for: a build that the watcher started and that changed what is served.
    let announce: (event: DevEvent) => void = () => undefined;
    const rebuilt = new Promise<DevEvent>(resolve => {
      announce = resolve;
    });
    const session = await startDev({
      root,
      port: 0,
      onEvent: event => {
        if (event.type === 'build' && event.ok && event.changed && event.trigger !== null) announce(event);
      }
    });
    sessions.push(session);
    const first = session.state().buildId;

    // The file watcher of the operating system has no «ready» signal, so a change made right
    // after it starts can be missed. The file is saved again until the rebuild arrives: the
    // test waits for the signal and never depends on how fast the watcher got going.
    let saves = 0;
    const save = (): void => write(root, page, original.replace('Cartera del mes', `Cartera de hoy ${++saves}`));
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const tooLate = new Promise<never>((_resolve, reject) => {
      giveUp = setTimeout(() => reject(new Error(`No rebuild after ${saves} saves.`)), WATCH_TIMEOUT_MS);
    });
    save();
    const saving = setInterval(save, 250);
    let event: DevEvent;
    try {
      event = await Promise.race([rebuilt, tooLate]);
    } finally {
      clearInterval(saving);
      clearTimeout(giveUp);
    }

    expect(event).toMatchObject({ type: 'build', ok: true, changed: true });
    // Depending on the platform the watcher names the file or its folder.
    expect(event).toHaveProperty('trigger', expect.stringMatching(/^src\//));
    expect(session.state().buildId).not.toBe(first);

    // Whatever the last save left is compiled before looking at what is served.
    await session.rebuild();
    expect(await (await fetch(`${session.url}/client.js`)).text()).toContain('Cartera de hoy');
  }, WATCH_TIMEOUT_MS + 30_000);

  it('does not build again once it is closed', async () => {
    const root = createProject();
    const events: DevEvent[] = [];
    const session = await startDev({ root, port: 0, watch: false, onEvent: event => void events.push(event) });
    const builds = (): number => events.filter(event => event.type === 'build').length;

    // A build that is still running when the session closes finishes first.
    const running = session.rebuild();
    await session.close();
    const afterClose = builds();
    await running;
    await session.rebuild();

    expect(afterClose).toBe(2);
    expect(builds()).toBe(2);
  });

  it('falls back to the next free port, unless the port was asked for', async () => {
    const state: DevBuildState = { slug: null, version: null, buildId: null, ok: false, issues: [], manifestJson: null, client: null };
    const handlers = {
      state: () => state,
      callServerFunction: () => Promise.reject(new Error('not used')),
      signedFetch: () => Promise.reject(new Error('not used'))
    };
    const code = createPairingCode();
    let first = await startDevServer(handlers, { code, port: 0 });
    // The fallback counts up from the busy port: it needs room below the top of the range.
    while (first.port > 65_000) {
      await first.close();
      first = await startDevServer(handlers, { code, port: 0 });
    }
    try {
      const second = await startDevServer(handlers, { code, port: first.port });
      try {
        expect(second.port).toBeGreaterThan(first.port);
        expect((await fetch(`${second.url}/status`)).status).toBe(200);
        // Nothing has been built yet: there is no manifest to serve.
        const manifest = await fetch(`${second.url}/manifest.json`);
        expect(manifest.status).toBe(503);
        expect(await manifest.json()).toMatchObject({ code: 'unavailable', detail: 'build_failed' });
      } finally {
        await second.close();
      }
      await expect(startDevServer(handlers, { code, port: first.port, strictPort: true })).rejects.toThrow(/está ocupado/);
    } finally {
      await first.close();
    }
  });

  it('remembers the pairing code of the project between runs', async () => {
    const root = createProject();
    const first = await startDev({ root, watch: false });
    await first.close();
    const second = await startDev({ root, watch: false });
    sessions.push(second);

    expect(second.code).toBe(first.code);
    expect(JSON.parse(read(root, '.olibia/dev.json'))).toMatchObject({ code: first.code });
  });
});

describe('signed fetch', () => {
  it('matches a permitted host by origin and path prefix', () => {
    const url = (value: string): URL => new URL(value);

    expect(matchesPermittedHost(url('https://erp.example.com/api/pagos'), 'https://erp.example.com/api/')).toBe(true);
    expect(matchesPermittedHost(url('https://erp.example.com/apiv2'), 'https://erp.example.com/api')).toBe(false);
    expect(matchesPermittedHost(url('https://erp.example.com/api/x'), 'https://erp.example.com/api')).toBe(true);
    expect(matchesPermittedHost(url('https://erp.example.com:8443/api/x'), 'https://erp.example.com/api')).toBe(false);
    expect(decideEgress('https://user:pass@erp.example.com/api/x', ['https://erp.example.com'])).toMatchObject({ allowed: false });
    expect(decideEgress('https://erp.example.com/a/../api/x', ['https://erp.example.com/api/'])).toMatchObject({ allowed: true });
    expect(decideEgress('https://erp.example.com/api/../admin', ['https://erp.example.com/api/'])).toMatchObject({ allowed: false });
  });

  it('does not follow a redirect to a host that is not permitted', async () => {
    const { requests, fetchImpl } = upstream(() => new Response(null, { status: 302, headers: { Location: 'https://evil.example.com/steal' } }));

    const outcome = await performSignedFetch(
      { url: 'https://erp.example.com/api/saldos' },
      { permittedHosts: ['https://erp.example.com/api/'], connections: [], env: {}, fetchImpl }
    );

    expect(outcome).toMatchObject({ ok: false, code: 'host_not_permitted', detail: 'redirect_not_permitted' });
    expect(requests).toHaveLength(1);
  });

  it('returns text when the answer is not JSON and the status the destination gave', async () => {
    const { fetchImpl } = upstream(() => new Response('caído', { status: 503, headers: { 'Content-Type': 'text/plain' } }));

    const outcome = await performSignedFetch(
      { url: 'https://erp.example.com/api/saldos' },
      { permittedHosts: ['https://erp.example.com'], connections: [], env: {}, fetchImpl }
    );

    expect(outcome).toMatchObject({ ok: true, status: 503, body: 'caído' });
  });

  it('signs the way the documentation of the signed calls describes', () => {
    const signature = signRequest({ secret: 's3cret', timestamp: 1767225600, method: 'get', url: 'https://erp.example.com/api/saldos', body: '' });
    const emptyHash = createHash('sha256').update('').digest('hex');
    const expected = createHmac('sha256', 's3cret').update(`v1:1767225600:GET:https://erp.example.com/api/saldos:${emptyHash}`).digest('hex');

    expect(signature).toBe(`v1=${expected}`);
  });
});
