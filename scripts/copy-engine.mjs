// Copies the Stockfish builds from the npm package to where the browser loads them.
// Stockfish is licensed under the GPL, so its license text is shipped alongside.
import { copyFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const source = new URL('node_modules/stockfish/', root);
const target = new URL('public/engine/', root);

const files = [
  ['bin/stockfish-19.js', 'stockfish-19.js'],
  ['bin/stockfish-19.wasm', 'stockfish-19.wasm'],
  ['bin/stockfish-19-lite.js', 'stockfish-19-lite.js'],
  ['bin/stockfish-19-lite.wasm', 'stockfish-19-lite.wasm'],
  ['bin/stockfish-19-lite-single.js', 'stockfish-19-lite-single.js'],
  ['bin/stockfish-19-lite-single.wasm', 'stockfish-19-lite-single.wasm'],
  ['Copying.txt', 'LICENSE.txt'],
];

await mkdir(target, { recursive: true });
await Promise.all(files.map(([from, to]) => copyFile(new URL(from, source), new URL(to, target))));
process.stdout.write(`${files.length} Engine-Dateien kopiert\n`);
