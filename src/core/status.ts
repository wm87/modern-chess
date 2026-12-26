import { isInCheck } from './attacks';
import { isBlocked } from './blocked';
import { legalMoves } from './moves';
import { isLightSquare } from './squares';
import type { Board, Color, PieceType, Position } from './types';

/** Endings that take effect without any player doing something. */
export type Ending =
  'checkmate' | 'stalemate' | 'insufficient' | 'blocked' | 'fivefold' | 'seventyfive';

/** Draws the player to move may claim. */
export type Claim = 'threefold' | 'fifty';

export interface Status {
  readonly check: boolean;
  readonly ending: Ending | null;
  readonly claims: readonly Claim[];
}

/**
 * Whether a side could still deliver mate if the opponent cooperated. Decides
 * dead positions and whether running out of time loses or only draws.
 */
export function canStillMate(board: Board, color: Color): boolean {
  const own: PieceType[] = [];
  const enemy: PieceType[] = [];
  const bishopsOnLight = new Set<boolean>();
  board.forEach((piece, square) => {
    if (!piece) return;
    if (piece.type === 'b') bishopsOnLight.add(isLightSquare(square));
    if (piece.type !== 'k') (piece.color === color ? own : enemy).push(piece.type);
  });

  if (own.some((type) => type === 'p' || type === 'r' || type === 'q')) return true;
  if (own.includes('n')) return own.length > 1 || enemy.some((type) => type !== 'q');
  if (own.includes('b')) {
    return bishopsOnLight.size === 2 || enemy.some((type) => type === 'n' || type === 'p');
  }
  return false;
}

/**
 * @param history Keys of all positions of the game, including the current one.
 */
export function statusOf(position: Position, history: readonly string[]): Status {
  const check = isInCheck(position);
  const over = (ending: Ending): Status => ({ check, ending, claims: [] });

  if (legalMoves(position).length === 0) return over(check ? 'checkmate' : 'stalemate');
  if (!canStillMate(position.board, 'w') && !canStillMate(position.board, 'b')) {
    return over('insufficient');
  }
  if (isBlocked(position)) return over('blocked');

  const current = history.at(-1);
  const repetitions = history.filter((key) => key === current).length;
  if (repetitions >= 5) return over('fivefold');
  if (position.halfmoves >= 150) return over('seventyfive');

  const claims: Claim[] = [];
  if (repetitions >= 3) claims.push('threefold');
  if (position.halfmoves >= 100) claims.push('fifty');
  return { check, ending: null, claims };
}
