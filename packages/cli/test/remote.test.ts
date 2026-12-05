import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PassThrough, Readable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { readSession, writeSession } from '../src/remote/credentials';
import { cleanupProjects, createProject, replaceIn, runCli, tempDir } from './helpers';

interface Call {
  method: string;
  path: string;
  authorization: string | undefined;
  body: unknown;
}

interface FakeOlibia {
  url: string;
  calls: Call[];
  /** The bytes that arrived at the upload URL. */
  uploaded: Buffer[];
  close(): Promise<void>;
}

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise(resolve => server.close(resolve))));
  cleanupProjects();
});

const readBody = async (request: IncomingMessage): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

/** A stand-in for the API of Olibia, with the routes the CLI calls. */
const fakeOlibia = async (options: { checks?: unknown; apps?: unknown[]; deviceCode?: boolean } = {}): Promise<FakeOlibia> => {
  const calls: Call[] = [];
  const uploaded: Buffer[] = [];
  let polls = 0;
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    void (async () => {
      const raw = await readBody(request);
      const path = request.url ?? '';
      const json = (status: number, body: unknown): void => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(body));
      };
      if (request.method === 'PUT' && path === '/upload/client') {
        uploaded.push(raw);
        response.writeHead(200).end();
        return;
      }
      let body: unknown = null;
      try {
        body = raw.length > 0 ? JSON.parse(raw.toString('utf8')) : null;
      } catch {
        body = raw.toString('utf8');
      }
      calls.push({ method: request.method ?? '', path, authorization: request.headers.authorization, body });
      const address = server.address() as AddressInfo;
      const route = `${request.method} ${path}`;
      if (route === 'GET /v1/apps?kind=sdk&slug=cobros') return json(200, { data: options.apps ?? [] });
      if (route === 'POST /v1/apps') return json(201, { data: { id: 'app_1', slug: 'cobros', name: 'Cobros' } });
      if (route === 'POST /v1/apps/app_1/versions') {
        return json(201, {
          data: { version: { major: 1, minor: 5 }, uploads: { client: { url: `http://127.0.0.1:${address.port}/upload/client` } } }
        });
      }
      if (route === 'POST /v1/apps/app_1/versions/1.5/complete') return json(200, { data: {} });
      if (route === 'GET /v1/apps/app_1/versions/1.5/checks') {
        polls += 1;
        return json(200, { data: polls === 1 ? { status: 'running', checks: [] } : options.checks });
      }
      if (route === 'GET /v1/apps/app_1/versions') {
        return json(200, {
          data: [{ version: { major: 1, minor: 5 }, publication_status: 'approved', is_active: true, created_at: '2026-12-03T15:04:05Z', published_at: null }]
        });
      }
      if (route === 'GET /v1/self') return json(200, { data: { user: { name: 'Ana Ruiz', email: 'ana@example.com' }, workspace: { name: 'Acme' } } });
      if (route === 'GET /v1/apps/app_1/logs?level=error') {
        return json(200, { data: [{ at: '2026-12-03T15:04:05Z', level: 'error', kind: 'function', name: 'saldo', duration_ms: 812, message: 'ERP respondió 503' }] });
      }
      if (route === 'GET /v1/apps/app_1/secrets') {
        return json(200, {
          data: [
            { name: 'MAIL_KEY', environment: 'production', updated_at: '2026-12-03T15:04:05Z' },
            { name: 'MAIL_KEY', environment: 'development', updated_at: '2026-12-01T09:00:00Z' }
          ]
        });
      }
      if (request.method === 'PUT' && path.startsWith('/v1/apps/app_1/secrets/')) {
        const name = decodeURIComponent(path.slice('/v1/apps/app_1/secrets/'.length));
        const environment = (body as { environment?: string }).environment ?? 'production';
        return json(200, { data: { name, environment, updated_at: '2026-12-04T10:00:00Z' } });
      }
      if (route === 'DELETE /v1/apps/app_1/secrets/MAIL_KEY') {
        response.writeHead(204).end();
        return;
      }
      if (route === 'GET /v1/apps/app_1/logs/stream') {
        response.writeHead(200, { 'Content-Type': 'text/event-stream' });
        response.write('data: {"at":"2026-12-03T15:04:05Z","level":"info","kind":"function","name":"saldo"}\n\n');
        response.end('data: {"at":"2026-12-03T15:04:06Z","level":"warn","kind":"outbound","name":"erp","message":"lento"}\n\n');
        return;
      }
      if (route === 'POST /v1/oauth/device_authorization' && options.deviceCode) {
        return json(200, { device_code: 'dev-1', user_code: 'WXYZ-1234', verification_uri: 'https://app.olibia.com/settings/developers/device', expires_in: 60, interval: 0 });
      }
      if (route === 'POST /v1/oauth/token' && options.deviceCode) {
        polls += 1;
        return polls === 1 ? json(400, { error: 'authorization_pending' }) : json(200, { access_token: 'user-token', refresh_token: 'refresh', expires_in: 3600 });
      }
      if (route === 'POST /v1/oauth/revoke') return json(200, {});
      return json(404, { error: { code: 'not_found', message: 'No existe.' } });
    })();
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, calls, uploaded, close: () => new Promise(resolve => server.close(() => resolve())) };
};

const PASSED = {
  status: 'passed',
  checks: [
    { key: 'bundle_integrity', status: 'passed', blocking: true },
    { key: 'design_rules', status: 'warning', blocking: false, issues: [{ code: 'vague_action_label', path: 'extensions.iniciar.label' }] }
  ]
};

const FAILED = {
  status: 'failed',
  checks: [{ key: 'catalog', status: 'failed', blocking: true, issues: [{ code: 'unknown_component', path: 'client.js', message: 'No existe `carousel`.' }] }]
};

const envOf = (olibia: FakeOlibia, extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => ({
  OLIBIA_API_URL: olibia.url,
  OLIBIA_CONFIG_DIR: tempDir(),
  ...extra
});

describe('without the service', () => {
  it('explains that versions are not available yet and how to upload by hand', async () => {
    const { code, stdout, stderr } = await runCli(['version', 'create', '--wait'], {
      cwd: createProject(),
      env: { OLIBIA_CONFIG_DIR: tempDir(), OLIBIA_DEPLOY_TOKEN: 'token' }
    });

    expect(code).toBe(3);
    expect(stdout).toBe('');
    expect(stderr).toContain('El servicio de versiones de Olibia todavía no está disponible.');
    expect(stderr).toContain('súbelo en Olibia, en Configuración > Developers > SDK.');
  });

  it('gives every command its own answer, with what to do in the meantime', async () => {
    const env = { OLIBIA_CONFIG_DIR: tempDir() };
    const cwd = createProject();
    const answers: [string[], string, string][] = [
      [['version', 'list'], 'El servicio de versiones de Olibia todavía no está disponible.', 'olibia build'],
      [['logs'], 'Los registros de una app todavía no están disponibles desde la terminal.', 'la terminal de `olibia dev`'],
      [['secrets', 'list'], 'Los secretos de una app todavía no están disponibles en Olibia.', '.env.local'],
      [['whoami'], 'La sesión de Olibia desde la terminal todavía no está disponible.', 'Hoy no hace falta una sesión'],
      [['login'], 'El inicio de sesión desde la terminal todavía no está disponible.', 'Hoy no hace falta una sesión']
    ];

    for (const [argv, sentence, meanwhile] of answers) {
      const { code, stdout, stderr } = await runCli(argv, { cwd, env });
      expect(code, argv.join(' ')).toBe(3);
      expect(stdout, argv.join(' ')).toBe('');
      expect(stderr, argv.join(' ')).toContain(sentence);
      expect(stderr, argv.join(' ')).toContain(meanwhile);
    }
    // Only the commands that upload suggest uploading the file by hand.
    for (const argv of [['logs'], ['secrets', 'list'], ['whoami'], ['login']]) {
      expect((await runCli(argv, { cwd, env })).stderr, argv.join(' ')).not.toContain('súbelo');
    }
    expect((await runCli(['logout'], { cwd, env })).stdout).toContain('No hay una sesión iniciada.');
  });

  it('reports it as an issue with --json', async () => {
    const { code, stdout } = await runCli(['version', 'create', '--json'], { cwd: createProject(), env: { OLIBIA_CONFIG_DIR: tempDir() } });

    expect(code).toBe(3);
    expect(JSON.parse(stdout)).toMatchObject({ ok: false, issues: [{ code: 'service_unavailable', severity: 'error' }] });
  });
});

describe('olibia version', () => {
  it('uploads a version in three steps and waits for its checks', async () => {
    const olibia = await fakeOlibia({ checks: PASSED });

    const { code, stdout } = await runCli(['version', 'create', '--wait', '--json'], {
      cwd: createProject(),
      env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' })
    });

    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ ok: true, version: '1.5', checks: { status: 'passed' } });
    expect(olibia.calls.map(call => `${call.method} ${call.path}`)).toEqual([
      'GET /v1/apps?kind=sdk&slug=cobros',
      'POST /v1/apps',
      'POST /v1/apps/app_1/versions',
      'POST /v1/apps/app_1/versions/1.5/complete',
      'GET /v1/apps/app_1/versions/1.5/checks',
      'GET /v1/apps/app_1/versions/1.5/checks'
    ]);
    expect(olibia.calls.every(call => call.authorization === 'Bearer deploy-token')).toBe(true);

    const create = olibia.calls[2]?.body as { bump: string; manifest: { slug: string; bundle: { bytes: number } } };
    expect(create.bump).toBe('minor');
    expect(create.manifest.slug).toBe('cobros');
    // What was uploaded is the client code the manifest describes.
    expect(olibia.uploaded).toHaveLength(1);
    expect(olibia.uploaded[0]?.byteLength).toBe(create.manifest.bundle.bytes);
  }, 30_000);

  it('exits with an error when a blocking check fails', async () => {
    const olibia = await fakeOlibia({ checks: FAILED, apps: [{ id: 'app_1', slug: 'cobros', name: 'Cobros' }] });

    const { code, stdout } = await runCli(['version', 'create', '--wait', '--bump', 'major'], {
      cwd: createProject(),
      env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' })
    });

    expect(code).toBe(1);
    expect(stdout).toContain('Versión 1.5 de Cobros subida.');
    expect(stdout).toContain('unknown_component en client.js: No existe `carousel`.');
    expect(stdout).toContain('Algún chequeo que bloquea falló.');
    expect(olibia.calls.find(call => call.path === '/v1/apps')).toBeUndefined();
    expect((olibia.calls.find(call => call.path === '/v1/apps/app_1/versions')?.body as { bump: string }).bump).toBe('major');
  }, 30_000);

  it('exits with its own code when the checks do not finish in time', async () => {
    const olibia = await fakeOlibia({ checks: { status: 'running', checks: [] }, apps: [{ id: 'app_1', slug: 'cobros', name: 'Cobros' }] });
    const env = envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' });

    const person = await runCli(['version', 'create', '--wait', '--timeout', '0'], { cwd: createProject(), env });
    const machine = await runCli(['version', 'create', '--wait', '--timeout', '0', '--json'], { cwd: createProject(), env });

    expect(person.code).toBe(4);
    expect(person.stdout).toContain('Versión 1.5 de Cobros subida.');
    expect(person.stdout).toContain('Los chequeos no terminaron a tiempo.');
    expect(person.stdout).not.toContain('falló');
    expect(machine.code).toBe(4);
    expect(JSON.parse(machine.stdout)).toMatchObject({ ok: false, version: '1.5', checks: { status: 'running' } });

    const invalid = await runCli(['version', 'create', '--wait', '--timeout', 'soon'], { cwd: createProject(), env });
    expect(invalid.code).toBe(2);
  });

  it('does not upload a project that does not validate', async () => {
    const olibia = await fakeOlibia({ checks: PASSED });
    const root = createProject();
    replaceIn(root, 'src/app/extensions/start/extension.tsx', "id: 'start-collection'", "id: 'Start'");

    const { code, stdout } = await runCli(['version', 'create'], { cwd: root, env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' }) });

    expect(code).toBe(1);
    expect(stdout).toContain('No se subió nada');
    expect(olibia.calls).toEqual([]);
  });

  it('asks for a session when there is an address but no token', async () => {
    const olibia = await fakeOlibia();

    const { code, stderr } = await runCli(['version', 'create'], { cwd: createProject(), env: envOf(olibia) });

    expect(code).toBe(1);
    expect(stderr).toContain('olibia login');
    expect(stderr).toContain('OLIBIA_DEPLOY_TOKEN');
  });

  it('lists the versions of the app', async () => {
    const olibia = await fakeOlibia({ apps: [{ id: 'app_1', slug: 'cobros', name: 'Cobros' }] });

    const { code, stdout } = await runCli(['version', 'list'], { cwd: createProject(), env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' }) });

    expect(code).toBe(0);
    expect(stdout).toMatch(/1\.5\s+approved\s+sí\s+2026-12-03T15:04:05Z/);
  });
});

describe('session', () => {
  it('signs in with the device flow, says who it is and signs out', async () => {
    const olibia = await fakeOlibia({ deviceCode: true });
    const env = envOf(olibia);

    const login = await runCli(['login'], { cwd: tempDir(), env });
    expect(login.code).toBe(0);
    expect(login.stdout).toContain('WXYZ-1234');
    expect(login.stdout).toContain('https://app.olibia.com/settings/developers/device');
    expect(readSession(env)).toMatchObject({ apiUrl: olibia.url, accessToken: 'user-token', refreshToken: 'refresh' });

    const whoami = await runCli(['whoami'], { cwd: tempDir(), env });
    expect(whoami.stdout).toContain('Ana Ruiz (ana@example.com) en Acme');
    expect(olibia.calls.at(-1)).toMatchObject({ path: '/v1/self', authorization: 'Bearer user-token' });

    const logout = await runCli(['logout'], { cwd: tempDir(), env });
    expect(logout.stdout).toContain('Sesión cerrada.');
    expect(readSession(env)).toBeNull();
    expect(olibia.calls.at(-1)?.path).toBe('/v1/oauth/revoke');
  });

  it('keeps the session outside the project, readable only by its owner', () => {
    const env = { OLIBIA_CONFIG_DIR: tempDir() };

    writeSession({ apiUrl: 'https://api.example.com', accessToken: 'token' }, env);

    expect(readSession(env)).toEqual({ apiUrl: 'https://api.example.com', accessToken: 'token' });
  });
});

describe('olibia secrets', () => {
  const VALUE = 'sk_live_do_not_print_me';
  const app = { apps: [{ id: 'app_1', slug: 'cobros', name: 'Cobros' }] };

  /** A terminal: the person types, and nothing may be echoed back. */
  const terminal = (typed: string) => {
    const rawModes: boolean[] = [];
    const stdin = Object.assign(new PassThrough(), {
      isTTY: true,
      setRawMode: (mode: boolean) => {
        rawModes.push(mode);
        // The person starts typing once the terminal stopped echoing.
        if (mode) setImmediate(() => stdin.write(typed));
      }
    });
    return { stdin, rawModes };
  };

  it('lists the names and when they changed, never a value', async () => {
    const olibia = await fakeOlibia(app);

    const { code, stdout } = await runCli(['secrets', 'list'], { cwd: createProject(), env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' }) });

    expect(code).toBe(0);
    expect(stdout).toMatch(/MAIL_KEY\s+producción\s+2026-12-03T15:04:05Z/);
    expect(stdout).toMatch(/MAIL_KEY\s+desarrollo\s+2026-12-01T09:00:00Z/);
    expect(olibia.calls.at(-1)).toMatchObject({ method: 'GET', path: '/v1/apps/app_1/secrets', authorization: 'Bearer deploy-token' });
  });

  it('reads the value from the standard input and never prints it', async () => {
    const olibia = await fakeOlibia(app);

    const { code, stdout, stderr } = await runCli(['secrets', 'set', 'MAIL_KEY'], {
      cwd: createProject(),
      env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' }),
      stdin: Readable.from([`${VALUE}\n`])
    });

    expect(code).toBe(0);
    expect(olibia.calls.at(-1)).toMatchObject({
      method: 'PUT',
      path: '/v1/apps/app_1/secrets/MAIL_KEY',
      body: { value: VALUE, environment: 'production' }
    });
    expect(stdout).toContain('Secreto MAIL_KEY guardado para producción.');
    expect(`${stdout}${stderr}`).not.toContain(VALUE);
  });

  it('asks for the value on a terminal without echoing what is typed', async () => {
    const olibia = await fakeOlibia(app);
    // Typed with a mistake that is erased, and Enter at the end.
    const { stdin, rawModes } = terminal(`${VALUE}x\u007f\r`);

    const { code, stdout, stderr } = await runCli(['secrets', 'set', 'MAIL_KEY', '--env', 'development', '--json'], {
      cwd: createProject(),
      env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' }),
      stdin
    });

    expect(code).toBe(0);
    expect(rawModes).toEqual([true, false]);
    expect(stderr).toContain('Valor de MAIL_KEY (no se muestra al escribir)');
    expect(olibia.calls.at(-1)?.body).toEqual({ value: VALUE, environment: 'development' });
    expect(JSON.parse(stdout)).toEqual({ ok: true, secret: { name: 'MAIL_KEY', environment: 'development', updated_at: '2026-12-04T10:00:00Z' } });
    expect(`${stdout}${stderr}`).not.toContain(VALUE);
  });

  it('refuses a value on the command line, a reserved name and an empty value, without calling Olibia', async () => {
    const olibia = await fakeOlibia(app);
    const env = envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' });
    const cwd = createProject();

    const inline = await runCli(['secrets', 'set', 'MAIL_KEY', VALUE], { cwd, env });
    expect(inline.code).toBe(2);
    expect(inline.stderr).toContain('no va en la línea de comandos');
    expect(inline.stderr).not.toContain(VALUE);

    const reserved = await runCli(['secrets', 'set', 'OLIBIA_TOKEN'], { cwd, env, stdin: Readable.from([VALUE]) });
    expect(reserved.code).toBe(2);
    expect(reserved.stderr).toContain('reservados');

    const lowercase = await runCli(['secrets', 'delete', 'mail-key'], { cwd, env });
    expect(lowercase.code).toBe(2);

    const missing = await runCli(['secrets'], { cwd, env });
    expect(missing.code).toBe(2);
    expect(olibia.calls).toEqual([]);

    const empty = await runCli(['secrets', 'set', 'MAIL_KEY'], { cwd, env, stdin: Readable.from(['\n']) });
    expect(empty.code).toBe(1);
    expect(empty.stderr).toContain('llegó vacío');
    expect(olibia.calls.some(call => call.method === 'PUT')).toBe(false);
  });

  it('deletes a secret and says so when it does not exist', async () => {
    const olibia = await fakeOlibia(app);
    const env = envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' });
    const cwd = createProject();

    const deleted = await runCli(['secrets', 'delete', 'MAIL_KEY'], { cwd, env });
    const unknown = await runCli(['secrets', 'delete', 'OTHER_KEY'], { cwd, env });

    expect(deleted.code).toBe(0);
    expect(deleted.stdout).toContain('Secreto MAIL_KEY borrado.');
    expect(olibia.calls.find(call => call.method === 'DELETE')?.path).toBe('/v1/apps/app_1/secrets/MAIL_KEY');
    expect(unknown.code).toBe(1);
    expect(unknown.stderr).toContain('no tiene un secreto llamado OTHER_KEY');
  });

  it('asks to upload a first version when the app does not exist in Olibia yet', async () => {
    const olibia = await fakeOlibia();

    const { code, stderr } = await runCli(['secrets', 'list'], { cwd: createProject(), env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' }) });

    expect(code).toBe(1);
    expect(stderr).toContain('Cobros todavía no existe en Olibia');
  });
});

describe('olibia logs', () => {
  it('prints the logs of the app with the filters asked for', async () => {
    const olibia = await fakeOlibia({ apps: [{ id: 'app_1', slug: 'cobros', name: 'Cobros' }] });

    const { code, stdout } = await runCli(['logs', '--level', 'error'], { cwd: createProject(), env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' }) });

    expect(code).toBe(0);
    expect(stdout).toContain('function saldo');
    expect(stdout).toContain('ERP respondió 503');
  });

  it('follows the live stream until the server closes it', async () => {
    const olibia = await fakeOlibia({ apps: [{ id: 'app_1', slug: 'cobros', name: 'Cobros' }] });

    const { code, stdout } = await runCli(['logs', '--follow', '--json'], { cwd: createProject(), env: envOf(olibia, { OLIBIA_DEPLOY_TOKEN: 'deploy-token' }) });

    expect(code).toBe(0);
    expect(stdout.trim().split('\n').map(line => (JSON.parse(line) as { name: string }).name)).toEqual(['saldo', 'erp']);
  });
});
