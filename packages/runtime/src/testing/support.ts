import { afterEach } from 'vitest';
import type { AppEventPayloads, AppMessage } from '@olibia-internal/protocol';
import type { ClientApi } from '../client/api';
import { sdkGlobal } from '../global';
import { FakeHost, type FakeHostOptions } from './fakeHost';

// Helpers for the tests of the runtime.

const hosts: FakeHost[] = [];

afterEach(async () => {
  await Promise.all(hosts.splice(0).map(host => host.dispose()));
});

/** Starts a fake host that is disposed when the test ends. */
export const startHost = async (options: FakeHostOptions): Promise<FakeHost> => {
  const host = await FakeHost.start(options);
  hosts.push(host);
  return host;
};

/** The client API of the runtime booted last, as app code sees it. */
export const client = (): ClientApi => {
  const sdk = sdkGlobal();
  if (!sdk) throw new Error('No runtime is running.');
  return sdk.client;
};

type TreeEvent = 'tree.commit' | 'tree.snapshot';

/** The payloads of the tree messages an app sent, in order. */
export const treeMessages = <M extends TreeEvent>(host: FakeHost, name: M): AppEventPayloads[M][] =>
  host.received
    .filter((message): message is Extract<AppMessage, { t: 'evt' }> => message.t === 'evt' && message.m === name)
    .map(message => message.p as AppEventPayloads[M]);
