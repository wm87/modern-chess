import { describe, expect, it } from 'vitest';
import { START_FEN } from '../../src/core/fen';
import { parsePgn, toPgn } from '../../src/core/pgn';
import { addVariation, rebaseVariations } from '../../src/core/variations';
import type { Variation } from '../../src/core/variations';
import { play } from '../helpers';

const pathTo = (...sans: string[]) => play(START_FEN, ...sans).plies;
const linesOf = (variations: readonly Variation[]) =>
  variations.map(({ from, plies }) => [from, ...plies.map(({ san }) => san)]);

describe('Varianten', () => {
  const game = play(START_FEN, 'e4', 'e5', 'Nf3');

  it('behalten nur, was von der Partie abweicht', () => {
    let variations = addVariation([], game, pathTo('e4', 'c5'));
    variations = addVariation(variations, game, pathTo('e4', 'c5', 'Nf3'));
    variations = addVariation(variations, game, pathTo('e4', 'c5'));
    variations = addVariation(variations, game, pathTo('e4', 'e5'));
    expect(linesOf(variations)).toEqual([[1, 'c5', 'Nf3']]);
  });

  it('folgen der Partie beim Weiterspielen und Zurücknehmen', () => {
    const variations = addVariation([], game, pathTo('e4', 'e5', 'Nf3', 'Nc6', 'Bb5'));
    expect(linesOf(variations)).toEqual([[3, 'Nc6', 'Bb5']]);
    const later = play(START_FEN, 'e4', 'e5', 'Nf3', 'Nc6', 'd4');
    expect(linesOf(rebaseVariations(variations, game, later))).toEqual([[4, 'Bb5']]);
    const earlier = play(START_FEN, 'e4');
    expect(linesOf(rebaseVariations(variations, game, earlier))).toEqual([
      [1, 'e5', 'Nf3', 'Nc6', 'Bb5'],
    ]);
  });

  it('überstehen Schreiben und Lesen als PGN', () => {
    const variations = [
      pathTo('d4', 'd5'),
      pathTo('e4', 'c5', 'Nf3'),
      pathTo('e4', 'e5', 'Nf3', 'Nc6'),
    ].reduce<readonly Variation[]>((kept, path) => addVariation(kept, game, path), []);
    const pgn = toPgn(game, {}, variations);
    expect(pgn).toContain('1. e4 (1. d4 d5) 1... e5 (1... c5 2. Nf3) 2. Nf3 (2. Nf3 Nc6) *');
    const read = parsePgn(pgn);
    expect(read.game).toEqual(game);
    expect(read.variations).toEqual(variations);
  });

  it('werden auch verschachtelt gelesen, unlesbare nur bis zum Fehler', () => {
    const { game: read, variations } = parsePgn(
      '1. e4 e5 (1... c5 2. Nf3 (2. c3 d5)) (1... d5 2. Kh8 c6) 2. Nf3',
    );
    expect(read.plies).toHaveLength(3);
    expect(linesOf(variations)).toEqual([
      [1, 'c5', 'c3', 'd5'],
      [1, 'c5', 'Nf3'],
      [1, 'd5'],
    ]);
  });

  it('bewahrt Schach960 im PGN', () => {
    const start = '4k3/8/8/8/8/8/8/5KR1 w G - 0 1';
    const castled = play(start, 'O-O');
    const pgn = toPgn(castled);
    expect(pgn).toContain('[Variant "Chess960"]');
    expect(parsePgn(pgn).game).toEqual(castled);
  });
});
