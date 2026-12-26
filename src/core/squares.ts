import type { Square } from './types';

export const fileOf = (square: Square): number => square & 7;
export const rankOf = (square: Square): number => square >> 3;
export const squareAt = (file: number, rank: number): Square => rank * 8 + file;

export const fileName = (square: Square): string => String.fromCharCode(97 + fileOf(square));
export const rankName = (square: Square): string => String(rankOf(square) + 1);
export const squareName = (square: Square): string => fileName(square) + rankName(square);

export const isLightSquare = (square: Square): boolean =>
  (fileOf(square) + rankOf(square)) % 2 === 1;

export function parseSquare(name: string): Square | null {
  if (!/^[a-h][1-8]$/.test(name)) return null;
  return squareAt(name.charCodeAt(0) - 97, name.charCodeAt(1) - 49);
}
