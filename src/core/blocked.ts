import { KING_LEAPS, PAWN_ATTACKS, kingSquare } from './attacks';
import { opposite } from './types';
import type { Board, Color, Position, Square } from './types';

const isPawn = (board: Board, square: Square, color?: Color): boolean => {
  const piece = board[square];
  return piece?.type === 'p' && (color === undefined || piece.color === color);
};

/** Squares a king must never enter because enemy pawns attack them. */
function guardedBy(board: Board, color: Color): Set<Square> {
  const guarded = new Set<Square>();
  board.forEach((_, square) => {
    if (!isPawn(board, square, color)) return;
    for (const target of PAWN_ATTACKS[color][square] ?? []) guarded.add(target);
  });
  return guarded;
}

/** Whether a king could ever capture a pawn, even if the other king did not interfere. */
function canBreakIn(board: Board, color: Color): boolean {
  const guarded = guardedBy(board, opposite(color));
  const start = kingSquare(board, color);
  const seen = new Set([start]);
  const queue = [start];
  for (const square of queue) {
    for (const next of KING_LEAPS[square] ?? []) {
      if (seen.has(next) || guarded.has(next) || isPawn(board, next, color)) continue;
      if (isPawn(board, next)) return true;
      seen.add(next);
      queue.push(next);
    }
  }
  return false;
}

/**
 * Recognizes dead positions with only kings and locked pawns. Every "yes" is
 * certain, while blocked positions with further pieces are not recognized.
 */
export function isBlocked({ board, enPassant }: Position): boolean {
  if (enPassant !== null) return false;
  const locked = board.every((piece, square) => {
    if (!piece || piece.type === 'k') return true;
    if (piece.type !== 'p') return false;
    const { color } = piece;
    const attacked = PAWN_ATTACKS[color][square] ?? [];
    return (
      isPawn(board, square + (color === 'w' ? 8 : -8)) &&
      !attacked.some((target) => isPawn(board, target, opposite(color)))
    );
  });
  return locked && !canBreakIn(board, 'w') && !canBreakIn(board, 'b');
}
