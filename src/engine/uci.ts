import type { Score } from '../core/review';
import { opposite } from '../core/types';
import type { Color } from '../core/types';

/** One line of play the engine considers, best line first. */
export interface EngineLine {
  readonly rank: number;
  readonly depth: number;
  readonly score: Score;
  /** Moves in UCI notation. */
  readonly moves: readonly string[];
  /** Positions searched per second. */
  readonly speed?: number | undefined;
}

function numberAfter(tokens: readonly string[], name: string): number | null {
  const index = tokens.indexOf(name);
  if (index < 0) return null;
  const value = Number(tokens[index + 1]);
  return Number.isFinite(value) ? value : null;
}

/** UCI scores are given for the side to move, the app always uses White's view. */
function parseScore(tokens: readonly string[], turn: Color): Score | null {
  const sign = turn === 'w' ? 1 : -1;
  const mate = numberAfter(tokens, 'mate');
  if (mate !== null) {
    // "mate 0" means that the side to move is already checkmated.
    return { kind: 'mate', value: mate * sign, winner: mate > 0 ? turn : opposite(turn) };
  }
  const centipawns = numberAfter(tokens, 'cp');
  return centipawns === null ? null : { kind: 'cp', value: centipawns * sign };
}

/** Returns `null` for lines without a complete, exact evaluation. */
export function parseInfo(line: string, turn: Color): EngineLine | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== 'info' || tokens[1] === 'string') return null;
  if (tokens.includes('lowerbound') || tokens.includes('upperbound')) return null;

  const pv = tokens.indexOf('pv');
  const head = pv < 0 ? tokens : tokens.slice(0, pv);
  const depth = numberAfter(head, 'depth');
  const score = parseScore(head, turn);
  if (depth === null || !score) return null;
  return {
    rank: numberAfter(head, 'multipv') ?? 1,
    depth,
    score,
    moves: pv < 0 ? [] : tokens.slice(pv + 1),
    speed: numberAfter(head, 'nps') ?? undefined,
  };
}

/** Returns `undefined` for other lines and `null` if there is no legal move. */
export function parseBestMove(line: string): string | null | undefined {
  const match = /^bestmove\s+(\S+)/.exec(line);
  if (!match) return undefined;
  const move = match[1];
  return move === undefined || move === '(none)' ? null : move;
}
