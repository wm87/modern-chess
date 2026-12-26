// Selects tactics puzzles from the Lichess database and writes them for the browser.
// Usage: npm run puzzles -- <path to lichess_db_puzzle.csv.zst>
// Source: https://database.lichess.org/#puzzles (CC0)
import { createReadStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { createZstdDecompress } from 'node:zlib';
import { loadSource } from './load-source.mjs';

const { PUZZLE_THEMES, judgeMove, playNext, startPuzzle } = await loadSource('src/core/puzzles.ts');

/** Only puzzles that many players have tried and liked. */
const MIN_PLAYS = 500;
const MIN_POPULARITY = 92;
const MAX_DEVIATION = 90;

const RANGE = 200;
const LOWEST_RANGE = 400;
const HIGHEST_RANGE = 2800;
const PER_RANGE = 500;
/** Rare themes need puzzles in every range as well. */
const PER_THEME = 30;

function hashOf(text) {
  let hash = 0x811c9dc5;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  return hash >>> 0;
}

/** Keeps the puzzles with the smallest hashes, which is a random but repeatable choice. */
function createSample(limit) {
  let puzzles = [];
  const trim = () => {
    puzzles = puzzles.sort((a, b) => a.hash - b.hash).slice(0, limit);
  };
  return {
    add: (puzzle) => {
      puzzles.push(puzzle);
      if (puzzles.length > limit * 10) trim();
    },
    take: () => {
      trim();
      return puzzles;
    },
  };
}

/** Plays the solution with the rules of this game. */
function isPlayable(puzzle) {
  try {
    let game = startPuzzle(puzzle);
    for (let index = 0; index < puzzle.moves.length; index += 1) {
      if (game.outcome) return false;
      game = playNext(puzzle, game);
      const expected = index === puzzle.moves.length - 1 ? 'solved' : 'right';
      if (judgeMove(puzzle, game) !== expected) return false;
    }
    const mate = puzzle.themes.some((theme) => theme.startsWith('mateIn'));
    return puzzle.moves.length % 2 === 0 && (!mate || game.outcome?.reason === 'checkmate');
  } catch {
    return false;
  }
}

const [source] = process.argv.slice(2);
if (!source) throw new Error('Bitte den Pfad zu lichess_db_puzzle.csv.zst angeben.');

const samples = new Map();
const sampleFor = (key, limit) => {
  const sample = samples.get(key) ?? createSample(limit);
  samples.set(key, sample);
  return sample;
};

let total = 0;
const input = createReadStream(source).pipe(createZstdDecompress());
for await (const line of createInterface({ input, crlfDelay: Infinity })) {
  const [id, fen, moves, rating, deviation, popularity, plays, names] = line.split(',');
  if (!names || id === 'PuzzleId') continue;
  total += 1;
  if (plays < MIN_PLAYS || popularity < MIN_POPULARITY || deviation > MAX_DEVIATION) continue;

  const all = names.split(' ');
  const themes = PUZZLE_THEMES.filter((theme) => all.includes(theme));
  const puzzle = { id, fen, moves: moves.split(' '), rating: Number(rating), themes };
  const range = Math.floor(puzzle.rating / RANGE) * RANGE;
  const bounded = Math.min(HIGHEST_RANGE, Math.max(LOWEST_RANGE, range));
  const entry = { ...puzzle, hash: hashOf(id) };
  sampleFor(`${bounded}`, PER_RANGE).add(entry);
  for (const theme of themes) sampleFor(`${bounded} ${theme}`, PER_THEME).add(entry);
}

const chosen = new Map(
  [...samples.values()].flatMap((sample) => sample.take().map((p) => [p.id, p])),
);
const puzzles = [...chosen.values()]
  .filter(isPlayable)
  .sort((a, b) => a.rating - b.rating || a.hash - b.hash);
const lines = puzzles.map(({ id, fen, moves, rating, themes }) =>
  [id, fen, moves.join(' '), rating, themes.join(' ')].join('\t'),
);
const text = `${lines.join('\n')}\n`;
await writeFile(new URL('../public/puzzles.tsv', import.meta.url), text);

const amount = (theme) => puzzles.filter(({ themes }) => themes.includes(theme)).length;
process.stdout.write(
  `${puzzles.length} von ${total} Aufgaben geschrieben (${Math.round(text.length / 1024)} KB), ` +
    `${chosen.size - puzzles.length} aussortiert, ` +
    `Schwierigkeit ${puzzles[0]?.rating} bis ${puzzles.at(-1)?.rating}\n` +
    `${PUZZLE_THEMES.map((theme) => `${theme} ${amount(theme)}`).join(', ')}\n`,
);
