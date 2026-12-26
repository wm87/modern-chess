import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import type { IncomingHttpHeaders, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '../../scripts/serve.mjs';

let folder = '';
let server: Server;

interface Answer {
  readonly status: number | undefined;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

/** Sends the path exactly as given, whereas fetch would tidy it up first. */
const get = (path: string, method = 'GET', headers = {}) =>
  new Promise<Answer>((resolve, reject) => {
    const { port } = server.address() as AddressInfo;
    request({ host: '127.0.0.1', port, path, method, headers }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (part: string) => (body += part));
      response.on('end', () => {
        resolve({ status: response.statusCode, headers: response.headers, body });
      });
    })
      .on('error', reject)
      .end();
  });

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'modern-chess-'));
  await mkdir(join(folder, 'dist', 'engine'), { recursive: true });
  await writeFile(join(folder, 'secret.txt'), 'geheim');
  await writeFile(join(folder, 'dist', 'index.html'), '<h1>Schach</h1>');
  await writeFile(join(folder, 'dist', 'engine', 'test.wasm'), 'wasm');
  server = await serve(0, join(folder, 'dist'));
});

afterAll(async () => {
  server.closeAllConnections();
  server.close();
  await rm(folder, { recursive: true });
});

describe('Spielserver', () => {
  it('liefert die Startseite mit den Headern für mehrere Prozessorkerne', async () => {
    const { status, headers, body } = await get('/');
    expect({ status, body }).toEqual({ status: 200, body: '<h1>Schach</h1>' });
    expect(headers).toMatchObject({
      'content-type': 'text/html; charset=utf-8',
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'require-corp',
    });
  });

  it('verhält sich auf Wunsch wie ein Webserver ohne diese Header', async () => {
    const plain = await serve(0, join(folder, 'dist'), false);
    const { port } = plain.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}/`);
    expect(await response.text()).toBe('<h1>Schach</h1>');
    expect(response.headers.get('cross-origin-opener-policy')).toBeNull();
    expect(response.headers.get('cross-origin-embedder-policy')).toBeNull();
    plain.closeAllConnections();
    plain.close();
  });

  it('nennt für die Engine den Typ, den der Browser verlangt', async () => {
    expect((await get('/engine/test.wasm?v=1')).headers['content-type']).toBe('application/wasm');
  });

  it('überträgt unveränderte Dateien nicht noch einmal', async () => {
    const { etag } = (await get('/')).headers;
    expect(await get('/', 'GET', { 'If-None-Match': etag })).toMatchObject({
      status: 304,
      body: '',
    });
  });

  it.each([
    '/../secret.txt',
    '/..%2fsecret.txt',
    '/..%5csecret.txt',
    '/%2e%2e/secret.txt',
    '/engine/..%2f..%2fsecret.txt',
    '/engine',
    '/fehlt.js',
    '/%00',
    '/%zz',
  ])('gibt über %s nichts heraus', async (path) => {
    expect(await get(path)).toMatchObject({ status: 404, body: 'Nicht gefunden' });
  });

  it('nimmt nur Lesezugriffe an', async () => {
    expect((await get('/', 'POST')).status).toBe(405);
    expect(await get('/', 'HEAD')).toMatchObject({ status: 200, body: '' });
  });

  it('meldet einen belegten Port', async () => {
    const { port } = server.address() as AddressInfo;
    await expect(serve(port, folder)).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });
});
