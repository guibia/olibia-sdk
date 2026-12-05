// Un cliente mínimo de MCP sobre stdio, para las pruebas de este repo
// (`try-apps-mcp.mjs` y `smoke-install.mjs`). Habla el protocolo a mano, sin
// el SDK de MCP: así prueba lo que de verdad viaja por el cable, y sirve en
// una carpeta donde solo está instalado `olibia`.
//
// En stdio, cada mensaje es un JSON en una línea.

import { spawn } from 'node:child_process';

const PROTOCOL_VERSION = '2025-06-18';

/**
 * Arranca un servidor de MCP y hace el saludo inicial.
 *
 * @param {string} command
 * @param {string[]} args
 * @param {{ cwd: string, env?: Record<string, string>, timeoutMs?: number }} options
 */
export const startMcpClient = async (command, args, { cwd, env = {}, timeoutMs = 120_000 }) => {
  const child = spawn(command, args, { cwd, env: { ...process.env, NO_COLOR: '1', ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', chunk => (stderr += chunk));

  const pending = new Map();
  let exited = null;
  const failAll = error => {
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
  };
  child.on('error', error => failAll(error));
  child.on('exit', code => {
    exited = code;
    failAll(new Error(`el servidor terminó con código ${code}${stderr ? `:\n${stderr.trim()}` : ''}`));
  });

  let buffer = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => {
    buffer += chunk;
    for (;;) {
      const end = buffer.indexOf('\n');
      if (end === -1) break;
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (line === '') continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        // Lo único que puede salir por la salida estándar es el protocolo.
        failAll(new Error(`el servidor escribió en la salida estándar algo que no es del protocolo: ${line.slice(0, 200)}`));
        continue;
      }
      const waiting = pending.get(message.id);
      if (!waiting) continue;
      pending.delete(message.id);
      if (message.error) waiting.reject(new Error(`${message.error.code}: ${message.error.message}`));
      else waiting.resolve(message.result);
    }
  });

  let nextId = 0;
  const send = message => child.stdin.write(`${JSON.stringify(message)}\n`);
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      if (exited !== null) return void reject(new Error(`el servidor ya terminó (código ${exited})`));
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`\`${method}\` no respondió en ${timeoutMs / 1000} s`));
      }, timeoutMs);
      pending.set(id, {
        resolve: value => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: error => {
          clearTimeout(timer);
          reject(error);
        }
      });
      send({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) });
    });

  const initialized = await request('initialize', {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: 'olibia-sdk-scripts', version: '0.0.0' }
  });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });

  return {
    /** Lo que el servidor respondió al saludo: su nombre, su versión y sus instrucciones. */
    server: initialized,
    listTools: async () => (await request('tools/list')).tools,
    /** Llama a una herramienta. Devuelve su contenido estructurado, su texto y si fue un error. */
    callTool: async (name, args = {}) => {
      const result = await request('tools/call', { name, arguments: args });
      return {
        isError: result.isError === true,
        data: result.structuredContent ?? {},
        text: (result.content ?? []).map(item => item.text ?? '').join('\n')
      };
    },
    /** Cierra la entrada del servidor y espera a que termine. Devuelve su código de salida. */
    close: () =>
      new Promise(resolve => {
        if (exited !== null) return void resolve(exited);
        const killer = setTimeout(() => child.kill('SIGKILL'), 5000);
        child.once('exit', code => {
          clearTimeout(killer);
          resolve(code);
        });
        child.stdin.end();
      }),
    stderr: () => stderr
  };
};
