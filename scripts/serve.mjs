// Serves the built game from dist/ on this computer only. Needs nothing but Node.js.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOST = '127.0.0.1';
export const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
/** Tells this game apart from other programs that may use the same port. */
export const SIGNATURE = 'modern-chess';

const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.tsv': 'text/tab-separated-values; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
};

const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Served-By': SIGNATURE,
};

/** Both are required for the multi-threaded engine, see vite.config.ts. */
const ISOLATION = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

/** Returns `null` for paths that are malformed or lead out of the folder. */
function fileFor(url, folder) {
  try {
    const path = decodeURIComponent(new URL(url, `http://${HOST}`).pathname);
    if (path.includes('\0')) return null;
    const file = normalize(join(folder, path.endsWith('/') ? `${path}index.html` : path));
    return file.startsWith(folder.endsWith(sep) ? folder : folder + sep) ? file : null;
  } catch {
    return null;
  }
}

async function answer(request, response, folder, common) {
  const fail = (status, text) => {
    response.writeHead(status, { ...common, 'Content-Type': TYPES['.txt'] });
    response.end(text);
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    fail(405, 'Nicht erlaubt');
    return;
  }
  const file = fileFor(request.url ?? '/', folder);
  const info = file && (await stat(file).catch(() => null));
  if (!info?.isFile()) {
    fail(404, 'Nicht gefunden');
    return;
  }

  const tag = `"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}"`;
  // The browser asks every time, so that a new version appears without a forced reload.
  const headers = { ...common, 'Cache-Control': 'no-cache', ETag: tag };
  if (request.headers['if-none-match'] === tag) {
    response.writeHead(304, headers);
    response.end();
    return;
  }
  const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
  response.writeHead(200, { ...headers, 'Content-Type': type, 'Content-Length': info.size });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(file);
  stream.on('error', () => response.destroy());
  response.on('close', () => stream.destroy());
  stream.pipe(response);
}

/**
 * Rejects if the port is taken. Port 0 picks a free one.
 * @param {number} port
 * @param {string} [folder]
 * @param {boolean} [isolated] Without isolation the server behaves like GitHub Pages.
 * @returns {Promise<import('node:http').Server>}
 */
export function serve(port, folder = DIST, isolated = true) {
  const common = isolated ? { ...HEADERS, ...ISOLATION } : HEADERS;
  const server = createServer((request, response) => {
    answer(request, response, folder, common).catch(() => response.destroy());
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, () => {
      server.off('error', reject);
      resolve(server);
    });
  });
}
