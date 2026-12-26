import { positionKey } from './fen';
import type { Game } from './game';
import { applyMove } from './moves';
import { moveToSan, parseUci } from './notation';
import type { Position } from './types';

export interface Opening {
  /** Code from the Encyclopaedia of Chess Openings, for example "B90". */
  readonly eco: string;
  readonly name: string;
}

/** Next moves as "e2e4 120 d2d4 90" with the number of variations, most frequent first. */
export type BookEntry = readonly [next: string, eco?: string, name?: string];

/** Maps position keys to entries, so transpositions are recognized as well. */
export type OpeningBook = Readonly<Record<string, BookEntry>>;

export interface Continuation {
  readonly uci: string;
  readonly san: string;
  readonly opening: Opening | null;
  /** Number of named variations that continue with this move. */
  readonly variations: number;
}

function openingAt(book: OpeningBook, key: string): Opening | null {
  const entry = book[key];
  const eco = entry?.[1];
  const name = entry?.[2];
  return eco !== undefined && name !== undefined ? { eco, name } : null;
}

/** Known moves in a position, those with the most named variations first. */
export function continuations(book: OpeningBook, position: Position): Continuation[] {
  const next = book[positionKey(position)]?.[0] ?? '';
  return [...next.matchAll(/(\S+) (\d+)/g)].flatMap(([, uci = '', variations]) => {
    const move = parseUci(position, uci);
    if (!move) return [];
    const san = moveToSan(position, move);
    const opening = openingAt(book, positionKey(applyMove(position, move)));
    return [{ uci, san, opening, variations: Number(variations) }];
  });
}

/** The most specific opening reached up to the given half-move. */
export function findOpening(
  book: OpeningBook,
  game: Game,
  ply: number = game.plies.length,
): Opening | null {
  for (const { key } of game.plies.slice(0, ply).reverse()) {
    const opening = openingAt(book, key);
    if (opening) return opening;
  }
  return null;
}
