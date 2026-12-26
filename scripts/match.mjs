// Lets two players compete to check that the stronger level really is stronger.
// Usage: npm run match -- <weaker> <stronger> [games]
//   7         level as numbered in the game
//   elo2300   Stockfish limited to a rating, for tuning the levels
//   d5s7      weak player with search depth 5 and spread 7, for tuning the levels
//   10full    full edition of Stockfish instead of the compact one
// SPEED=0.1 shortens the thinking time of the unlimited levels to a tenth.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { loadSource } from './load-source.mjs';

const MAX_PLIES = 300;
const MIN_OPENING = 4;
const MAX_OPENING = 8;

const root = new URL('../', import.meta.url);
const workers = Math.max(1, Math.floor(availableParallelism() * 0.75));
const speed = Number(process.env.SPEED ?? 1);

const { Engine } = await loadSource('src/engine/engine.ts');
const { levelAt, limitedTo, pickMove } = await loadSource('src/engine/levels.ts');
const { requestAt } = await loadSource('src/app/tasks.ts');
const { gameStatus, playMove, positionOf } = await loadSource('src/core/game.ts');
const { parseUci } = await loadSource('src/core/notation.ts');
const { parsePgn } = await loadSource('src/core/pgn.ts');

const connectTo = (file) => (receive, fail) => {
  const path = fileURLToPath(new URL(`node_modules/stockfish/bin/${file}`, root));
  const child = spawn(process.execPath, [path], { stdio: ['pipe', 'pipe', 'ignore'] });
  createInterface({ input: child.stdout }).on('line', receive);
  child.on('error', fail);
  child.on('exit', () => fail(new Error('Die Engine wurde beendet.')));
  child.stdin.on('error', () => undefined);
  return {
    send: (command) => child.stdin.write(`${command}\n`),
    close: () => child.kill(),
  };
};

function readPlayer(text) {
  const weak = /^d(\d+)s([\d.]+)$/.exec(text);
  if (weak) {
    const [, depth, spread] = weak.map(Number);
    const limits = { depth, lines: 256 };
    const name = `Tiefe ${depth} mit Streuung ${spread}`;
    return { level: { limits, spread }, name, limits, file: 'stockfish-19-lite-single.js' };
  }
  const match = /^(elo)?(\d+)(full)?$/.exec(text);
  if (!match) throw new Error(`Unbekannter Spieler: ${text}`);
  const [, limited, number, full] = match;
  const level = limited
    ? { name: `Elo ${number}`, limits: limitedTo(Number(number)) }
    : levelAt(Number(number) - 1);
  const { elo, movetime } = level.limits;
  const scaled = elo === undefined && movetime !== undefined;
  return {
    level,
    name: full ? `${level.name} (voll)` : level.name,
    limits: scaled ? { ...level.limits, movetime: movetime * speed } : level.limits,
    file: full ? 'stockfish-19-single.js' : 'stockfish-19-lite-single.js',
  };
}

/** Different openings keep players without randomness from repeating one game. */
async function loadOpenings() {
  const texts = await Promise.all(
    ['a', 'b', 'c', 'd', 'e'].map((volume) =>
      readFile(new URL(`data/openings/${volume}.tsv`, root), 'utf8'),
    ),
  );
  return texts
    .flatMap((text) => text.split(/\r?\n/).slice(1))
    .flatMap((line) => {
      const pgn = line.split('\t')[2];
      if (!pgn) return [];
      const { game } = parsePgn(pgn);
      const { length } = game.plies;
      return length >= MIN_OPENING && length <= MAX_OPENING && !game.outcome ? [game] : [];
    });
}

/** Returns the points of the player with the white pieces. */
async function playGame(opening, white, black) {
  let game = opening;
  white.engine.newGame();
  black.engine.newGame();
  while (!game.outcome && game.plies.length < MAX_PLIES) {
    if (gameStatus(game).claims.length > 0) return 0.5;
    const position = positionOf(game);
    const { turn } = position;
    const { engine, level, limits } = turn === 'w' ? white : black;
    const result = await engine.search(requestAt(game, game.plies.length, limits)).done;
    const move = parseUci(position, pickMove(level, result, turn, Math.random));
    game = playMove(game, move);
  }
  const winner = game.outcome?.winner ?? null;
  return winner === null ? 0.5 : Number(winner === 'w');
}

const [weaker = '1', stronger = '2', count = '100'] = process.argv.slice(2);
const players = [readPlayer(weaker), readPlayer(stronger)];
const games = Math.max(2, Number(count));
const openings = await loadOpenings();
const points = [];
let started = 0;

async function work() {
  const [low, high] = players.map((player) => ({
    ...player,
    engine: new Engine(connectTo(player.file), { Hash: 16 }),
  }));
  while (started < games) {
    started += 2;
    // Both sides play the same opening once with each color.
    const opening = openings[Math.floor(Math.random() * openings.length)];
    points.push(await playGame(opening, high, low));
    points.push(1 - (await playGame(opening, low, high)));
  }
  low.engine.close();
  high.engine.close();
}

/** Rating difference that leads to the given share of points. */
function eloFor(share) {
  const bounded = Math.min(0.999, Math.max(0.001, share));
  return Math.round(-400 * Math.log10(1 / bounded - 1));
}

await Promise.all(Array.from({ length: Math.min(workers, Math.ceil(games / 2)) }, work));

const amount = (value) => points.filter((point) => point === value).length;
const share = points.reduce((sum, point) => sum + point, 0) / points.length;
const variance = points.reduce((sum, point) => sum + (point - share) ** 2, 0) / points.length;
const margin = 1.96 * Math.sqrt(variance / points.length);
process.stdout.write(
  `${players[1].name} gegen ${players[0].name}: ` +
    `${amount(1)} Siege, ${amount(0.5)} Remis, ${amount(0)} Niederlagen | ` +
    `${(share * 100).toFixed(1)} % | Elo-Differenz ${eloFor(share)} ` +
    `(95 %: ${eloFor(share - margin)} bis ${eloFor(share + margin)})\n`,
);
process.exit(0);
