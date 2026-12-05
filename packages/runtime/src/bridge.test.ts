import { LIMITS } from '@olibia-internal/protocol';
import { describe, expect, it, vi } from 'vitest';
import { Bridge, type BridgeOptions, type PortLike } from './bridge';

/** A port whose other end is the test: what the bridge posts is kept, what the test delivers is received. */
const createPort = () => {
  const sent: Record<string, unknown>[] = [];
  let closed = false;
  const port: PortLike = {
    postMessage: message => {
      sent.push(message as Record<string, unknown>);
    },
    onmessage: null,
    close: () => {
      closed = true;
    }
  };
  return { port, sent, deliver: (data: unknown) => port.onmessage?.({ data }), isClosed: () => closed };
};

const noEvents: BridgeOptions['events'] = {
  'root.open': () => undefined,
  'root.context': () => undefined,
  'root.visibility': () => undefined,
  'root.close': () => undefined,
  'dialog.closed': () => undefined,
  'tree.resync': () => undefined,
  env: () => undefined,
  ping: () => undefined,
  dispose: () => undefined
};

const createBridge = (overrides: Partial<BridgeOptions> = {}) => {
  const end = createPort();
  const bridge = new Bridge(end.port, {
    events: noEvents,
    requests: { 'invoke.start': async () => undefined, 'event.dispatch': async () => undefined },
    ...overrides
  });
  return { bridge, ...end };
};

describe('Bridge requests', () => {
  it('pairs each response with its request by id', async () => {
    const { bridge, sent, deliver } = createBridge();
    const first = bridge.request('data.get', { object: 'company', recordId: 'rec_1' });
    const second = bridge.request('data.get', { object: 'company', recordId: 'rec_2' });

    expect(sent).toEqual([
      { v: 1, t: 'req', id: 'q1', m: 'data.get', p: { object: 'company', recordId: 'rec_1' } },
      { v: 1, t: 'req', id: 'q2', m: 'data.get', p: { object: 'company', recordId: 'rec_2' } }
    ]);

    deliver({ v: 1, t: 'res', id: 'q2', ok: true, p: { record: null } });
    deliver({ v: 1, t: 'res', id: 'q1', ok: true, p: { record: { id: 'rec_1', values: {} } } });

    await expect(first).resolves.toEqual({ record: { id: 'rec_1', values: {} } });
    await expect(second).resolves.toEqual({ record: null });
  });

  it('rejects with the error code of the response', async () => {
    const { bridge, deliver } = createBridge();
    const request = bridge.request('data.create', { object: 'invoice', values: {} });

    deliver({ v: 1, t: 'res', id: 'q1', ok: false, e: 'forbidden' });

    await expect(request).rejects.toMatchObject({ name: 'OlibiaError', code: 'forbidden' });
  });

  it('turns the unavailable codes into their own error classes', async () => {
    const { bridge, deliver } = createBridge();
    const fetch = bridge.request('fetch.signed', { url: 'https://api.example.com' });
    const call = bridge.request('server.call', { fn: 'src/balance.server.ts', args: [] });

    deliver({ v: 1, t: 'res', id: 'q1', ok: false, e: 'unavailable' });
    deliver({ v: 1, t: 'res', id: 'q2', ok: false, e: 'server_functions_unavailable' });

    await expect(fetch).rejects.toMatchObject({ name: 'UnavailableError', code: 'unavailable' });
    await expect(call).rejects.toMatchObject({
      name: 'ServerFunctionsUnavailableError',
      code: 'server_functions_unavailable'
    });
  });

  it('times out a request the host never answers', async () => {
    const { bridge, deliver } = createBridge({ requestTimeoutMs: 15 });

    await expect(bridge.request('data.query', { query: { object: 'invoice' } })).rejects.toMatchObject({
      code: 'timeout'
    });
    // A late response for a request that timed out is ignored.
    expect(() => deliver({ v: 1, t: 'res', id: 'q1', ok: true, p: {} })).not.toThrow();
  });

  it('does not time out a request that waits for the person', async () => {
    const { bridge, deliver } = createBridge({ requestTimeoutMs: 10 });
    const confirm = bridge.request('ui.confirm', { owner: { root: 'r1' }, title: 'Archive invoice' });

    await new Promise(resolve => setTimeout(resolve, 40));
    deliver({ v: 1, t: 'res', id: 'q1', ok: true, p: { accepted: true } });

    await expect(confirm).resolves.toEqual({ accepted: true });
  });

  it('rejects a payload that is not JSON before it reaches the port', async () => {
    const { bridge, sent } = createBridge();
    const values = { due: new Date() } as unknown as Record<string, string>;

    await expect(bridge.request('data.create', { object: 'invoice', values })).rejects.toMatchObject({
      code: 'invalid'
    });
    expect(sent).toEqual([]);
  });

  it('rejects new requests when too many are pending', async () => {
    const { bridge } = createBridge();
    const pending = Array.from({ length: LIMITS.pendingRequests }, () =>
      bridge.request('ui.confirm', { owner: { root: 'r1' }, title: 'Wait' })
    );

    await expect(bridge.request('ui.toast', { title: 'One more' })).rejects.toMatchObject({ code: 'rate_limited' });

    bridge.dispose();
    const results = await Promise.allSettled(pending);
    expect(results.every(result => result.status === 'rejected')).toBe(true);
  });

  it('cancels what is pending and closes the port on dispose', async () => {
    const { bridge, isClosed } = createBridge();
    const request = bridge.request('data.refresh', {});

    bridge.dispose();

    await expect(request).rejects.toMatchObject({ code: 'cancelled' });
    await expect(bridge.request('data.refresh', {})).rejects.toMatchObject({ code: 'cancelled' });
    expect(isClosed()).toBe(true);
  });
});

describe('Bridge messages from the host', () => {
  it('ignores what is not a message of the protocol', () => {
    const calls: unknown[] = [];
    const { deliver, sent } = createBridge({ events: { ...noEvents, ping: payload => calls.push(payload) } });

    deliver('ping');
    deliver({ v: 2, t: 'evt', m: 'ping', p: { n: 1 } });
    deliver({ v: 1, t: 'evt', m: 'unknown.event' });
    deliver({ v: 1, t: 'res', id: 'q99', ok: true });
    deliver({ v: 1, t: 'evt', m: 'ping', p: { n: 7 } });

    expect(calls).toEqual([{ n: 7 }]);
    expect(sent).toEqual([]);
  });

  it('answers a host request when the handler settles', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { deliver, sent } = createBridge({
      requests: {
        'invoke.start': async () => undefined,
        'event.dispatch': async payload => {
          if (payload.name === 'onFail') throw new Error('failed');
        }
      }
    });

    deliver({ v: 1, t: 'req', id: 'h1', m: 'event.dispatch', p: { root: 'r1', node: 1, name: 'onClick' } });
    deliver({ v: 1, t: 'req', id: 'h2', m: 'event.dispatch', p: { root: 'r1', node: 1, name: 'onFail' } });
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(sent).toEqual([
      { v: 1, t: 'res', id: 'h1', ok: true, p: {} },
      { v: 1, t: 'res', id: 'h2', ok: false, e: 'internal' }
    ]);
    // The unexpected error stays in the console of the app: only the code crosses.
    expect(logged).toHaveBeenCalledTimes(1);
    logged.mockRestore();
  });
});
