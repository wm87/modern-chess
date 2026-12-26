import { fileOf, rankOf, squareAt } from './squares';
import { opposite } from './types';
import type { Board, Color, PieceType, Position, Square } from './types';

type Step = readonly [file: number, rank: number];

const KNIGHT_STEPS: readonly Step[] = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];
const ROOK_STEPS: readonly Step[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const BISHOP_STEPS: readonly Step[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const SQUARES = Array.from({ length: 64 }, (_, square) => square);

function walk(square: Square, [file, rank]: Step, limit: number): Square[] {
  const path: Square[] = [];
  let nextFile = fileOf(square) + file;
  let nextRank = rankOf(square) + rank;
  while (path.length < limit && nextFile >= 0 && nextFile < 8 && nextRank >= 0 && nextRank < 8) {
    path.push(squareAt(nextFile, nextRank));
    nextFile += file;
    nextRank += rank;
  }
  return path;
}

const leaps = (steps: readonly Step[]): Square[][] =>
  SQUARES.map((square) => steps.flatMap((step) => walk(square, step, 1)));

const rays = (steps: readonly Step[]): Square[][][] =>
  SQUARES.map((square) =>
    steps.map((step) => walk(square, step, 7)).filter((path) => path.length > 0),
  );

export const KNIGHT_LEAPS = leaps(KNIGHT_STEPS);
export const KING_LEAPS = leaps([...ROOK_STEPS, ...BISHOP_STEPS]);
export const ROOK_RAYS = rays(ROOK_STEPS);
export const BISHOP_RAYS = rays(BISHOP_STEPS);

/** Squares a pawn of the given color attacks from each square. */
export const PAWN_ATTACKS: Readonly<Record<Color, Square[][]>> = {
  w: leaps([
    [-1, 1],
    [1, 1],
  ]),
  b: leaps([
    [-1, -1],
    [1, -1],
  ]),
};

function anyHolds(
  board: Board,
  squares: readonly Square[] | undefined,
  color: Color,
  type: PieceType,
): boolean {
  if (!squares) return false;
  for (const square of squares) {
    const piece = board[square];
    if (piece?.color === color && piece.type === type) return true;
  }
  return false;
}

function sliderHits(
  board: Board,
  paths: readonly Square[][] | undefined,
  color: Color,
  type: 'r' | 'b',
): boolean {
  if (!paths) return false;
  for (const path of paths) {
    for (const square of path) {
      const piece = board[square];
      if (!piece) continue;
      if (piece.color === color && (piece.type === type || piece.type === 'q')) return true;
      break;
    }
  }
  return false;
}

export function isAttacked(board: Board, square: Square, by: Color): boolean {
  return (
    anyHolds(board, KNIGHT_LEAPS[square], by, 'n') ||
    // A pawn attacks this square from wherever an enemy pawn here would attack.
    anyHolds(board, PAWN_ATTACKS[opposite(by)][square], by, 'p') ||
    anyHolds(board, KING_LEAPS[square], by, 'k') ||
    sliderHits(board, ROOK_RAYS[square], by, 'r') ||
    sliderHits(board, BISHOP_RAYS[square], by, 'b')
  );
}

export const kingSquare = (board: Board, color: Color): Square =>
  board.findIndex((piece) => piece?.type === 'k' && piece.color === color);

export const isInCheck = (position: Position, color: Color = position.turn): boolean =>
  isAttacked(position.board, kingSquare(position.board, color), opposite(color));
