import { describe, expect, it } from 'vitest';
import { START_FEN } from '../../src/core/fen';
import { resign } from '../../src/core/game';
import { PgnError, parsePgn, toPgn } from '../../src/core/pgn';
import { play } from '../helpers';

const sansIn = (pgn: string): string[] => parsePgn(pgn).game.plies.map(({ san }) => san);

describe('PGN schreiben', () => {
  it('schreibt Pflichtangaben, Zugnummern und Ergebnis', () => {
    const game = resign(play(START_FEN, 'e4', 'e5', 'Nf3'), 'b');
    expect(toPgn(game, { White: 'Anna "Blitz"', Opening: 'Test' })).toBe(
      [
        '[Event "?"]',
        '[Site "?"]',
        '[Date "????.??.??"]',
        '[Round "?"]',
        '[White "Anna \\"Blitz\\""]',
        '[Black "?"]',
        '[Result "1-0"]',
        '[Opening "Test"]',
        '',
        '1. e4 e5 2. Nf3 1-0',
        '',
      ].join('\n'),
    );
  });

  it('bricht lange Partien vor Spalte 80 um', () => {
    const moves = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
    const pgn = toPgn(play(START_FEN, 'e4', 'e5', ...moves, ...moves, 'd4', 'd5', ...moves));
    expect(Math.max(...pgn.split('\n').map((line) => line.length))).toBeLessThan(80);
    expect(sansIn(pgn)).toHaveLength(16);
  });
});

describe('PGN lesen', () => {
  it('stellt eine geschriebene Partie samt Startstellung wieder her', () => {
    const game = play('4k3/8/8/8/8/8/4p3/K7 b - - 3 40', 'e1=Q+', 'Ka2', 'Qe2+');
    const pgn = toPgn(game, { White: 'Anna "Blitz"' });
    expect(pgn).toContain('40... e1=Q+ 41. Ka2 Qe2+ *');
    const read = parsePgn(pgn);
    expect(read.game).toEqual(game);
    expect(read.tags.White).toBe('Anna "Blitz"');
  });

  it('überspringt Kommentare, Varianten und Bewertungszeichen', () => {
    const pgn = `[Result "1/2-1/2"]

      1. e4 {Königsbauer (klassisch)} e5 (1... c5 2. Nf3 (2. c3 d5)) 2. Nf3 $1 Nc6 ; Rest (egal
      3.Bb5 a6!? 4. 0-0 1/2-1/2

      [Event "Zweite Partie"]
      1. d4 *`;
    const { game, result, tags } = parsePgn(pgn.replace('4. 0-0', '4. Ba4 Nf6 5. 0-0'));
    expect(game.plies.map(({ san }) => san).join(' ')).toBe('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O');
    expect(result).toBe('1/2-1/2');
    expect(tags.Event).toBeUndefined();
  });

  it('meldet unmögliche Züge mit Zugnummer', () => {
    expect(() => parsePgn('1. e4 e5 2. Ke3')).toThrow(
      new PgnError('Zug 2. Ke3 ist nicht möglich.'),
    );
    expect(() => parsePgn('')).toThrow(PgnError);
  });
});
