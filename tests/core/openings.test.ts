import { describe, expect, it } from 'vitest';
import { START_FEN, parseFen, positionKey } from '../../src/core/fen';
import { continuations, findOpening } from '../../src/core/openings';
import type { OpeningBook } from '../../src/core/openings';
import { play } from '../helpers';

const keyAfter = (...sans: string[]): string => play(START_FEN, ...sans).plies.at(-1)?.key ?? '';

const BOOK: OpeningBook = {
  [positionKey(parseFen(START_FEN))]: ['e2e4 12 d2d4 9 a2a5 1'],
  [keyAfter('e4')]: ['c7c5 7', 'B00', "King's Pawn Game"],
  [keyAfter('e4', 'c5')]: ['', 'B20', 'Sicilian Defense'],
};

describe('Eröffnungsbuch', () => {
  it('nennt bekannte Fortsetzungen und übergeht unmögliche Züge', () => {
    expect(continuations(BOOK, parseFen(START_FEN))).toEqual([
      {
        uci: 'e2e4',
        san: 'e4',
        opening: { eco: 'B00', name: "King's Pawn Game" },
        variations: 12,
      },
      { uci: 'd2d4', san: 'd4', opening: null, variations: 9 },
    ]);
  });

  it('bleibt nach dem Ende des Buchs bei der letzten bekannten Eröffnung', () => {
    const game = play(START_FEN, 'e4', 'c5', 'a4');
    expect(findOpening(BOOK, game)?.eco).toBe('B20');
    expect(findOpening(BOOK, game, 1)?.eco).toBe('B00');
    expect(findOpening(BOOK, game, 0)).toBeNull();
    expect(continuations(BOOK, parseFen('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'))).toEqual([]);
  });
});
