import type { Board, Color, PieceType } from './types';

const VALUES: Readonly<Record<PieceType, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const ORDER: readonly PieceType[] = ['q', 'r', 'b', 'n', 'p'];

export interface MaterialLead {
  /** Pieces this side has more of than the opponent, strongest first. */
  readonly pieces: readonly PieceType[];
  /** Lead in pawn units, zero for the side that is behind. */
  readonly points: number;
}

export function materialLead(board: Board, color: Color): MaterialLead {
  const surplus: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  let points = 0;
  for (const piece of board) {
    if (!piece) continue;
    const sign = piece.color === color ? 1 : -1;
    surplus[piece.type] += sign;
    points += sign * VALUES[piece.type];
  }
  const pieces = ORDER.flatMap((type) =>
    new Array<PieceType>(Math.max(0, surplus[type])).fill(type),
  );
  return { pieces, points: Math.max(0, points) };
}
