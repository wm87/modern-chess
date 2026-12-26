import { describe, expect, it } from 'vitest';
import { START_FEN } from '../../src/core/fen';
import { announcedClaims, claimDraw } from '../../src/core/game';
import { play } from '../helpers';

const SHUFFLE = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];

describe('Blockierte Stellungen', () => {
  it.each([
    ['geschlossene Bauernkette', '8/8/1k6/1p1p1p1p/1P1P1P1P/1K6/8/8 w - - 0 1', true],
    ['offene h-Linie', '8/8/1k6/1p1p1p2/1P1P1P2/1K6/8/8 w - - 0 1', false],
    ['ein Bauer kann noch ziehen', '8/6p1/1k6/1p1p1p2/1P1P1P2/1K6/6P1/8 w - - 0 1', false],
    ['ein Bauer kann schlagen', '8/8/1k6/1pp5/1P6/1K6/8/8 w - - 0 1', false],
    ['zusätzlicher Läufer', '8/8/1k6/1p1p1p1p/1P1P1P1P/1K6/8/5B2 w - - 0 1', false],
  ])('%s: %s', (_, fen, blocked) => {
    expect(play(fen).outcome?.reason === 'blocked').toBe(blocked);
  });
});

describe('Reklamation mit angekündigtem Zug', () => {
  it('nennt nur den Zug, der die Stellung zum dritten Mal herbeiführt', () => {
    const game = play(START_FEN, ...SHUFFLE, ...SHUFFLE.slice(0, 3));
    const claims = announcedClaims(game);
    expect(claims.map(({ san, claim }) => [san, claim])).toEqual([['Ng8', 'threefold']]);

    const [claim] = claims;
    if (!claim) throw new Error('Reklamation fehlt');
    const drawn = claimDraw(game, claim.claim, claim.move);
    expect(drawn.outcome).toEqual({ winner: null, reason: 'threefold' });
    // The move is announced, but not played.
    expect(drawn.plies).toHaveLength(7);
  });

  it('erkennt den Zug, der die 50-Züge-Regel erfüllt', () => {
    const claims = announcedClaims(play('4k3/7p/8/8/8/8/P7/R3K3 w - - 99 80'));
    const sans = claims.map(({ san }) => san);
    expect(sans).toContain('Kd1');
    expect(sans).not.toContain('a4');
    expect(claims.every(({ claim }) => claim === 'fifty')).toBe(true);
  });

  it('lehnt andere Züge ab', () => {
    const game = play(START_FEN, 'e4');
    expect(announcedClaims(game)).toEqual([]);
    expect(() => claimDraw(game, 'threefold', game.plies[0]?.move)).toThrow();
  });
});
