import { isInCheck } from './attacks';
import { applyMove, legalMoves } from './moves';
import { fileName, fileOf, parseSquare, rankName, rankOf, squareName } from './squares';
import type { Move, Position } from './types';

function originHint(move: Move, legal: readonly Move[]): string {
  const rivals = legal.filter(
    (other) => other.piece === move.piece && other.to === move.to && other.from !== move.from,
  );
  if (rivals.length === 0) return '';
  if (rivals.every((other) => fileOf(other.from) !== fileOf(move.from))) return fileName(move.from);
  if (rivals.every((other) => rankOf(other.from) !== rankOf(move.from))) return rankName(move.from);
  return squareName(move.from);
}

function sanBody(move: Move, legal: readonly Move[]): string {
  if (move.kind === 'castleKing') return 'O-O';
  if (move.kind === 'castleQueen') return 'O-O-O';

  const target = `${move.captured ? 'x' : ''}${squareName(move.to)}`;
  if (move.piece !== 'p') return `${move.piece.toUpperCase()}${originHint(move, legal)}${target}`;

  const origin = move.captured ? fileName(move.from) : '';
  const promotion = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
  return `${origin}${target}${promotion}`;
}

/** Standard algebraic notation with English piece letters, as used in PGN. */
export function moveToSan(
  position: Position,
  move: Move,
  legal: readonly Move[] = legalMoves(position),
): string {
  const next = applyMove(position, move);
  if (!isInCheck(next)) return sanBody(move, legal);
  return sanBody(move, legal) + (legalMoves(next).length === 0 ? '#' : '+');
}

export const moveToUci = (move: Move): string =>
  `${squareName(move.from)}${squareName(move.to)}${move.promotion ?? ''}`;

export function parseUci(position: Position, text: string): Move | null {
  return legalMoves(position).find((move) => moveToUci(move) === text) ?? null;
}

/** Translates a line of play from UCI and stops at the first impossible move. */
export function lineToSan(start: Position, line: readonly string[]): string[] {
  const sans: string[] = [];
  let position = start;
  for (const uci of line) {
    const move = parseUci(position, uci);
    if (!move) break;
    sans.push(moveToSan(position, move));
    position = applyMove(position, move);
  }
  return sans;
}

const SAN_PATTERN = /^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([QRBN]))?$/;

/** Accepts common deviations such as 0-0, missing check signs or extra origins. */
export function parseSan(position: Position, text: string): Move | null {
  const san = text.replace(/[+#!?]+$/, '');
  const legal = legalMoves(position);

  if (/^[O0]-[O0]$/.test(san)) return legal.find((move) => move.kind === 'castleKing') ?? null;
  if (/^[O0]-[O0]-[O0]$/.test(san)) {
    return legal.find((move) => move.kind === 'castleQueen') ?? null;
  }

  const match = SAN_PATTERN.exec(san);
  if (!match) return null;
  const [, piece = 'P', file, rank, target = '', promotion] = match;
  const to = parseSquare(target);

  const candidates = legal.filter(
    (move) =>
      move.to === to &&
      move.piece === piece.toLowerCase() &&
      (file === undefined || fileName(move.from) === file) &&
      (rank === undefined || rankName(move.from) === rank) &&
      (move.promotion ?? undefined) === promotion?.toLowerCase(),
  );
  return candidates.length === 1 ? (candidates[0] ?? null) : null;
}
