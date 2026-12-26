// Turns the opening lists in data/openings into a lookup table for the browser.
// Source: https://github.com/lichess-org/chess-openings (CC0)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { loadSource } from './load-source.mjs';

const root = new URL('../', import.meta.url);

const { parsePgn } = await loadSource('src/core/pgn.ts');
const { positionKey } = await loadSource('src/core/fen.ts');
const { moveToUci } = await loadSource('src/core/notation.ts');

const names = new Map();
/** Position key to the next moves and the number of variations that use them. */
const next = new Map();

for (const volume of ['a', 'b', 'c', 'd', 'e']) {
  const text = await readFile(new URL(`data/openings/${volume}.tsv`, root), 'utf8');
  for (const line of text.split(/\r?\n/).slice(1)) {
    const [eco, name, pgn] = line.split('\t');
    if (!eco || !name || !pgn) continue;
    const { game } = parsePgn(pgn);
    let key = positionKey(game.start);
    for (const ply of game.plies) {
      const moves = next.get(key) ?? new Map();
      const uci = moveToUci(ply.move);
      next.set(key, moves.set(uci, (moves.get(uci) ?? 0) + 1));
      key = ply.key;
    }
    names.set(key, [eco, name]);
  }
}

const keys = [...new Set([...next.keys(), ...names.keys()])];
const book = Object.fromEntries(
  keys.map((key) => {
    const moves = [...(next.get(key) ?? [])].sort(([, a], [, b]) => b - a);
    return [key, [moves.flat().join(' '), ...(names.get(key) ?? [])]];
  }),
);

const target = new URL('public/openings.json', root);
await mkdir(new URL('./', target), { recursive: true });
await writeFile(target, `${JSON.stringify(book)}\n`);
process.stdout.write(`${names.size} Eröffnungen in ${keys.length} Stellungen geschrieben\n`);
