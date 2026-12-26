export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionType = 'q' | 'r' | 'b' | 'n';

/** Index from 0 (a1) over 7 (h1) to 63 (h8). */
export type Square = number;

export interface Piece {
  readonly color: Color;
  readonly type: PieceType;
}

export type Board = readonly (Piece | null)[];

/** A position never changes. Every move produces a new one. */
export interface Position {
  readonly board: Board;
  readonly turn: Color;
  /** Squares of the rooks that may still castle, in the order of the FEN. */
  readonly castling: readonly Square[];
  /** Whether castling follows Chess960, where the king moves onto its own rook. */
  readonly chess960: boolean;
  /** Square skipped by a pawn's double step on the previous move. */
  readonly enPassant: Square | null;
  /** Half-moves since the last capture or pawn move. */
  readonly halfmoves: number;
  readonly fullmoves: number;
}

export type MoveKind = 'normal' | 'double' | 'enPassant' | 'castleKing' | 'castleQueen';

export interface Move {
  readonly from: Square;
  readonly to: Square;
  readonly color: Color;
  readonly piece: PieceType;
  readonly captured: PieceType | null;
  readonly promotion: PromotionType | null;
  readonly kind: MoveKind;
}

export const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w');
