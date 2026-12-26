import {
  BISHOP_RAYS,
  KING_LEAPS,
  KNIGHT_LEAPS,
  PAWN_ATTACKS,
  ROOK_RAYS,
  isAttacked,
  isInCheck,
} from './attacks';
import { rankOf, squareAt } from './squares';
import { opposite } from './types';
import type {
  Board,
  Color,
  Move,
  MoveKind,
  PieceType,
  Position,
  PromotionType,
  Square,
} from './types';

export const PROMOTIONS: readonly PromotionType[] = ['q', 'r', 'b', 'n'];

/** Files on which king and rook end up, no matter where they started. */
const CASTLED_FILES = {
  castleKing: { king: 6, rook: 5 },
  castleQueen: { king: 2, rook: 3 },
} as const;

const forwardOf = (color: Color): number => (color === 'w' ? 8 : -8);

function pawnMoves(position: Position, from: Square, moves: Move[]): void {
  const { board, turn: color } = position;
  const forward = forwardOf(color);
  const lastRank = color === 'w' ? 7 : 0;
  const startRank = color === 'w' ? 1 : 6;

  const add = (to: Square, captured: PieceType | null, kind: MoveKind): void => {
    const base = { from, to, color, piece: 'p', captured, kind } as const;
    if (rankOf(to) === lastRank) {
      for (const promotion of PROMOTIONS) moves.push({ ...base, promotion });
    } else {
      moves.push({ ...base, promotion: null });
    }
  };

  const single = from + forward;
  if (!board[single]) {
    add(single, null, 'normal');
    const double = single + forward;
    if (rankOf(from) === startRank && !board[double]) add(double, null, 'double');
  }

  for (const to of PAWN_ATTACKS[color][from] ?? []) {
    const target = board[to];
    if (target) {
      if (target.color !== color) add(to, target.type, 'normal');
    } else if (to === position.enPassant) {
      add(to, 'p', 'enPassant');
    }
  }
}

/** All squares between two squares of the same rank, including both. */
const span = (a: Square, b: Square): Square[] =>
  Array.from({ length: Math.abs(a - b) + 1 }, (_, index) => Math.min(a, b) + index);

function castlingMoves(position: Position, from: Square, moves: Move[]): void {
  const { board, turn: color, castling, chess960 } = position;
  const enemy = opposite(color);
  for (const rook of castling) {
    if (board[rook]?.color !== color) continue;
    const kind = rook > from ? 'castleKing' : 'castleQueen';
    const rank = rankOf(from);
    const king = squareAt(CASTLED_FILES[kind].king, rank);
    const path = span(from, king);
    const crossed = [...path, ...span(rook, squareAt(CASTLED_FILES[kind].rook, rank))];
    const free = crossed.every((square) => square === from || square === rook || !board[square]);
    if (!free || path.some((square) => isAttacked(board, square, enemy))) continue;

    const to = chess960 ? rook : king;
    moves.push({ from, to, color, piece: 'k', captured: null, promotion: null, kind });
  }
}

/** Rights that remain after a move of the king, a move of the rook or its capture. */
function remainingRights(
  { board, castling }: Position,
  { from, to, piece, color }: Move,
): readonly Square[] {
  if (castling.length === 0) return castling;
  return castling.filter(
    (rook) => rook !== from && rook !== to && !(piece === 'k' && board[rook]?.color === color),
  );
}

function pathsOf(type: PieceType, from: Square): readonly (readonly Square[])[] {
  switch (type) {
    case 'n':
      return (KNIGHT_LEAPS[from] ?? []).map((to) => [to]);
    case 'k':
      return (KING_LEAPS[from] ?? []).map((to) => [to]);
    case 'r':
      return ROOK_RAYS[from] ?? [];
    case 'b':
      return BISHOP_RAYS[from] ?? [];
    case 'q':
      return [...(ROOK_RAYS[from] ?? []), ...(BISHOP_RAYS[from] ?? [])];
    case 'p':
      return [];
  }
}

function pieceMoves(position: Position, type: PieceType, from: Square, moves: Move[]): void {
  const { board, turn: color } = position;
  for (const path of pathsOf(type, from)) {
    for (const to of path) {
      const target = board[to];
      if (target?.color === color) break;
      const captured = target?.type ?? null;
      moves.push({ from, to, color, piece: type, captured, promotion: null, kind: 'normal' });
      if (target) break;
    }
  }
}

function pseudoLegalMoves(position: Position): Move[] {
  const moves: Move[] = [];
  position.board.forEach((piece, from) => {
    if (piece?.color !== position.turn) return;
    if (piece.type === 'p') {
      pawnMoves(position, from, moves);
      return;
    }
    pieceMoves(position, piece.type, from, moves);
    if (piece.type === 'k') castlingMoves(position, from, moves);
  });
  return moves;
}

/** Plays a move without checking whether it is legal. */
export function applyMove(position: Position, move: Move): Position {
  const board = position.board.slice();
  board[move.from] = null;

  if (move.kind === 'castleKing' || move.kind === 'castleQueen') {
    const rank = rankOf(move.from);
    const corner = squareAt(move.kind === 'castleKing' ? 7 : 0, rank);
    const { king, rook } = CASTLED_FILES[move.kind];
    // The rook leaves first, as the king may take over its square.
    board[position.chess960 ? move.to : corner] = null;
    board[squareAt(king, rank)] = { color: move.color, type: 'k' };
    board[squareAt(rook, rank)] = { color: move.color, type: 'r' };
  } else {
    board[move.to] = { color: move.color, type: move.promotion ?? move.piece };
    if (move.kind === 'enPassant') board[move.to - forwardOf(move.color)] = null;
  }

  const resetsClock = move.piece === 'p' || move.captured !== null;

  return {
    board: board satisfies Board,
    turn: opposite(position.turn),
    castling: remainingRights(position, move),
    chess960: position.chess960,
    enPassant: move.kind === 'double' ? (move.from + move.to) / 2 : null,
    halfmoves: resetsClock ? 0 : position.halfmoves + 1,
    fullmoves: position.fullmoves + (position.turn === 'b' ? 1 : 0),
  };
}

export function legalMoves(position: Position): Move[] {
  return pseudoLegalMoves(position).filter(
    (move) => !isInCheck(applyMove(position, move), move.color),
  );
}
