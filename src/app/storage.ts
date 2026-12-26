import { isChess960Number } from '../core/chess960';
import { timeLeft } from '../core/clock';
import type { TimeControl } from '../core/clock';
import { parseFen, toFen } from '../core/fen';
import { adoptResult, newGame, playMove, positionOf, withPlies } from '../core/game';
import type { Game, Outcome, Ply, Reason } from '../core/game';
import { moveToUci, parseUci } from '../core/notation';
import { parsePgn } from '../core/pgn';
import { addVariation } from '../core/variations';
import type { Variation } from '../core/variations';
import { LEVELS } from '../engine/levels';
import { initialState } from './state';
import type { Setup, State } from './state';

const REASONS: readonly Reason[] = [
  'checkmate',
  'stalemate',
  'insufficient',
  'blocked',
  'fivefold',
  'seventyfive',
  'threefold',
  'fifty',
  'agreement',
  'resignation',
  'timeout',
  'recorded',
];

type Json = Readonly<Record<string, unknown>>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;
const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const movesOf = (plies: readonly Ply[]): string[] => plies.map(({ move }) => moveToUci(move));

export function saveGame(state: State, now: number): string {
  const { setup, game, clock, variations, assisted } = state;
  return JSON.stringify({
    setup,
    fen: toFen(game.start),
    moves: movesOf(game.plies),
    variations: variations.map(({ from, plies }) => ({ from, moves: movesOf(plies) })),
    outcome: game.outcome,
    remaining: clock && { w: timeLeft(clock, 'w', now), b: timeLeft(clock, 'b', now) },
    assisted,
  });
}

function readTimeControl(value: unknown): TimeControl | null {
  if (!isObject(value) || !isTime(value.initial) || !isTime(value.increment)) return null;
  return { initial: value.initial, increment: value.increment };
}

function readSetup(value: unknown): Setup | null {
  if (!isObject(value)) return null;
  const { opponent, color, level, time, coach, chess960 } = value;
  if (opponent !== 'computer' && opponent !== 'human') return null;
  if (color !== 'w' && color !== 'b') return null;
  if (typeof level !== 'number' || !LEVELS[level]) return null;
  return {
    opponent,
    color,
    level,
    time: readTimeControl(time),
    coach: coach === true,
    chess960: isChess960Number(chess960) ? chess960 : null,
  };
}

function readOutcome(value: unknown): Outcome | null {
  if (!isObject(value)) return null;
  const winner = value.winner === 'w' || value.winner === 'b' ? value.winner : null;
  const reason = REASONS.find((known) => known === value.reason);
  return reason ? { winner, reason } : null;
}

function replay(start: Game, moves: readonly unknown[]): Game {
  return moves.reduce<Game>((game, uci) => {
    const move = typeof uci === 'string' ? parseUci(positionOf(game), uci) : null;
    if (!move) throw new Error('Der Spielstand enthält einen ungültigen Zug.');
    // Imported games may continue beyond draws that end a game automatically.
    return playMove({ ...game, outcome: null }, move);
  }, start);
}

function readVariations(value: unknown, game: Game): readonly Variation[] {
  if (!Array.isArray(value)) return [];
  return value.reduce<readonly Variation[]>((kept, entry: unknown) => {
    if (!isObject(entry) || !isTime(entry.from) || !Array.isArray(entry.moves)) return kept;
    const start = withPlies(game, game.plies.slice(0, entry.from));
    return addVariation(kept, game, replay(start, entry.moves).plies);
  }, []);
}

/** Returns `null` if the stored text is missing or damaged. */
export function restoreGame(text: string | null): State | null {
  if (text === null) return null;
  try {
    const saved: unknown = JSON.parse(text);
    if (!isObject(saved) || typeof saved.fen !== 'string' || !Array.isArray(saved.moves)) {
      return null;
    }
    const setup = readSetup(saved.setup);
    if (!setup) return null;

    const game = replay(newGame(parseFen(saved.fen)), saved.moves);
    const variations = readVariations(saved.variations, game);
    const outcome = game.outcome ?? readOutcome(saved.outcome);
    const state = initialState(setup, { ...game, outcome });
    const { remaining } = saved;
    const clock =
      state.clock && isObject(remaining) && isTime(remaining.w) && isTime(remaining.b)
        ? { ...state.clock, remaining: { w: remaining.w, b: remaining.b } }
        : state.clock;
    return { ...state, clock, variations, assisted: saved.assisted === true };
  } catch {
    return null;
  }
}

/**
 * Reads a game from pasted text, which may be a FEN or a PGN.
 * @param playOn Whether the game continues although the file notes a result.
 */
export function importGame(text: string, playOn = false): Pick<State, 'game' | 'variations'> {
  const isFen = /^\s*[pnbrqk1-8]+(\/[pnbrqk1-8]+){7}(\s|$)/i.test(text);
  if (isFen) return { game: newGame(parseFen(text)), variations: [] };
  const { game, variations, result } = parsePgn(text);
  return { game: playOn ? game : adoptResult(game, result), variations };
}

export interface Tally {
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
}

/** Results against the computer by level name. */
export type Statistics = Readonly<Record<string, Tally>>;

const EMPTY: Tally = { wins: 0, draws: 0, losses: 0 };

/** Only finished games against the computer without any help count. */
export function recordResult(statistics: Statistics, { setup, game, assisted }: State): Statistics {
  const level = LEVELS[setup.level];
  if (!game.outcome || !level || assisted || setup.opponent === 'human') return statistics;
  const { winner } = game.outcome;
  const field = winner === null ? 'draws' : winner === setup.color ? 'wins' : 'losses';
  const tally = statistics[level.name] ?? EMPTY;
  return { ...statistics, [level.name]: { ...tally, [field]: tally[field] + 1 } };
}
