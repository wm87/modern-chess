import { parseFen, toFen } from '../src/core/fen';
import { newGame, playMove, positionOf } from '../src/core/game';
import type { Game } from '../src/core/game';
import { applyMove, legalMoves } from '../src/core/moves';
import { moveToSan, parseSan } from '../src/core/notation';
import type { Position } from '../src/core/types';

/** Counts all move sequences of a given length. */
export function perft(position: Position, depth: number): number {
  const moves = legalMoves(position);
  if (depth === 1) return moves.length;
  return moves.reduce((sum, move) => sum + perft(applyMove(position, move), depth - 1), 0);
}

/** Continues a game with moves in algebraic notation. */
export function continueWith(game: Game, ...sans: string[]): Game {
  return sans.reduce((current, san) => {
    const position = positionOf(current);
    const move = parseSan(position, san);
    if (!move) throw new Error(`Zug ${san} ist in ${toFen(position)} nicht möglich`);
    return playMove(current, move);
  }, game);
}

export const play = (fen: string, ...sans: string[]): Game =>
  continueWith(newGame(parseFen(fen)), ...sans);

export function legalSans(fen: string): string[] {
  const position = parseFen(fen);
  return legalMoves(position).map((move) => moveToSan(position, move));
}
