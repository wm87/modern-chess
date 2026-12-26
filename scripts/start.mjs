// Starts the finished game and opens it in the browser. Builds it first if necessary.
import { execSync, spawn } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DIST, HOST, SIGNATURE, serve } from './serve.mjs';

const PORT = 5175;
const url = `http://${HOST}:${PORT}/`;
const root = fileURLToPath(new URL('../', import.meta.url));
const say = (text) => process.stdout.write(`${text}\n`);

const changedAt = async (path) => (await stat(path).catch(() => null))?.mtimeMs ?? 0;

/** Time of the latest change to anything that ends up in the build. */
async function sourcesChangedAt() {
  const files = ['index.html', 'package-lock.json', 'vite.config.ts'].map((name) => root + name);
  for (const folder of ['src', 'data', 'public']) {
    const entries = await readdir(root + folder, { recursive: true, withFileTypes: true });
    // Written by the build itself.
    const generated = /[\\/]public[\\/](engine$|openings\.json$)/;
    for (const { name, parentPath } of entries.filter((entry) => entry.isFile())) {
      const file = `${parentPath}/${name}`;
      if (!generated.test(parentPath) && !generated.test(file)) files.push(file);
    }
  }
  return Math.max(...(await Promise.all(files.map(changedAt))));
}

function openBrowser() {
  if (process.env.BROWSER === 'none') return;
  const [command, ...args] =
    process.platform === 'win32'
      ? ['cmd.exe', '/c', 'start', '', url]
      : [process.platform === 'darwin' ? 'open' : 'xdg-open', url];
  const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true });
  child.on('error', () => say(`Bitte im Browser öffnen: ${url}`));
  child.unref();
}

async function isRunning() {
  try {
    const response = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(2000) });
    return response.headers.get('x-served-by') === SIGNATURE;
  } catch {
    return false;
  }
}

if ((await changedAt(`${DIST}index.html`)) < (await sourcesChangedAt())) {
  say('Das Spiel wird vorbereitet. Das ist nur nach Änderungen nötig.');
  execSync('npm run build', { cwd: root, stdio: 'inherit' });
}

try {
  await serve(PORT);
  say(`Modern Chess läuft unter ${url}`);
  say('Dieses Fenster offen lassen. Schließen beendet das Spiel.');
  openBrowser();
} catch (error) {
  if (error.code !== 'EADDRINUSE') throw error;
  if (await isRunning()) {
    say('Das Spiel läuft bereits und wird im Browser geöffnet.');
    openBrowser();
  } else {
    say(`Ein anderes Programm verwendet den Port ${PORT}. Bitte dort beenden und neu starten.`);
    process.exitCode = 1;
  }
}
