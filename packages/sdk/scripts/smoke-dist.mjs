#!/usr/bin/env node
// Carga el paquete ya compilado como lo cargaría Node en el proyecto de una
// app: por su nombre, por cada una de sus entradas públicas y sin
// empaquetador. Arma una app, la abre en un Olibia de prueba y escribe lo que
// pintó. Lo corre `src/dist.test.ts`.

import { createRequire } from 'node:module';
import { createElement } from 'react';
import * as shared from 'olibia';
import * as client from 'olibia/client';
import * as server from 'olibia/server';
import * as testing from 'olibia/testing';

const require = createRequire(import.meta.url);
const components = require('olibia/components.json');
const manifest = require('olibia/package.json');

const Page = () => {
  const { record } = client.useRecord({ object: 'company', id: 'rec_1', fields: ['name'] });
  return createElement(
    client.Section,
    { title: 'Smoke' },
    createElement(client.Typography.Body, null, `Hello ${record?.values.name}`),
    createElement(client.Button, { onClick: () => client.showToast({ title: 'Clicked' }) }, 'Click')
  );
};

const host = await testing.createTestHost({
  app: { pages: { smoke: shared.Extensions.definePage({ name: 'Smoke', Page }) } },
  handlers: { 'data.get': () => ({ record: { id: 'rec_1', values: { name: 'Acme' } } }) }
});
const root = await host.openPage('smoke');
await root.waitFor(current => current.byText('Hello Acme'));
await root.click(root.byType('button'));

let serverError = null;
try {
  await server.getUserToken();
} catch (error) {
  serverError = { isOlibiaError: shared.isOlibiaError(error), code: error.code, name: error.name };
}

let clientError = null;
await host.dispose();
try {
  client.useAppContext();
} catch (error) {
  clientError = { sameClass: error instanceof shared.UnavailableError, code: error.code };
}

process.stdout.write(
  `${JSON.stringify({
    entries: {
      olibia: Object.keys(shared).sort(),
      client: Object.keys(client).length,
      server: Object.keys(server).sort(),
      testing: Object.keys(testing).sort()
    },
    version: manifest.version,
    catalog: components.catalog.sha256,
    surfaces: host.ready.surfaces,
    tree: root.toJSON(),
    toasts: host.toasts,
    treeErrors: root.treeErrors,
    info: shared.SDK_INFO,
    serverError,
    clientError,
    serverResponse: server.Response.json({ ok: true }).status,
    serverHeader: new server.Headers({ accept: 'application/json' }).get('accept'),
    query: client.recordsQuery({ object: 'invoice' }),
    destination: client.Destinations.appPage('smoke')
  })}\n`
);
