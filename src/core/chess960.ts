import { parseFen } from './fen';
import type { Position } from './types';

export const CHESS960_COUNT = 960;

/** Places of both knights among the five files that are still free. */
const KNIGHTS: readonly (readonly [first: number, second: number])[] = [
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
  [1, 2],
  [1, 3],
  [1, 4],
  [2, 3],
  [2, 4],
  [3, 4],
];

export const isChess960Number = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < CHESS960_COUNT;

/** White's first rank in the common numbering from 0 to 959, where 518 is standard chess. */
export function chess960Rank(number: number): string {
  const rank = new Array<string>(8).fill('');
  const placeOnFree = (piece: string, index: number): void => {
    const file = rank.flatMap((taken, candidate) => (taken ? [] : [candidate]))[index];
    if (file !== undefined) rank[file] = piece;
  };

  rank[(number % 4) * 2 + 1] = 'B';
  rank[(Math.floor(number / 4) % 4) * 2] = 'B';
  placeOnFree('Q', Math.floor(number / 16) % 6);
  const [first, second] = KNIGHTS[Math.floor(number / 96)] ?? [0, 1];
  // The right knight comes first, as the left one would shift the free files.
  placeOnFree('N', second);
  placeOnFree('N', first);
  for (const piece of 'RKR') placeOnFree(piece, 0);
  return rank.join('');
}

export function chess960Position(number: number): Position {
  if (!isChess960Number(number)) throw new Error('Diese Startstellung gibt es nicht.');
  const rank = chess960Rank(number);
  return parseFen(`${rank.toLowerCase()}/pppppppp/8/8/8/8/PPPPPPPP/${rank} w KQkq - 0 1`, true);
}
