import { describe, expect, it } from 'vitest';
import { parseBestMove, parseInfo } from '../../src/engine/uci';

describe('Antworten der Engine', () => {
  it('liest Tiefe, Rang, Bewertung und Variante', () => {
    const line = 'info depth 12 seldepth 18 multipv 2 score cp 35 nodes 9000 nps 1 pv e2e4 e7e5';
    expect(parseInfo(line, 'w')).toEqual({
      rank: 2,
      depth: 12,
      score: { kind: 'cp', value: 35 },
      moves: ['e2e4', 'e7e5'],
      speed: 1,
    });
  });

  it('rechnet Bewertungen in die Sicht von Weiß um', () => {
    expect(parseInfo('info depth 9 score cp 35 pv e7e5', 'b')?.score).toEqual({
      kind: 'cp',
      value: -35,
    });
    expect(parseInfo('info depth 9 score mate 2 pv d8h4', 'b')?.score).toEqual({
      kind: 'mate',
      value: -2,
      winner: 'b',
    });
    expect(parseInfo('info depth 0 score mate 0', 'w')?.score).toMatchObject({ winner: 'b' });
  });

  it.each([
    'info string NNUE evaluation enabled',
    'info depth 10 currmove e2e4 currmovenumber 1',
    'info depth 10 score cp 20 lowerbound nodes 5 pv e2e4',
    'readyok',
  ])('übergeht „%s“', (line) => {
    expect(parseInfo(line, 'w')).toBeNull();
  });

  it('liest den besten Zug', () => {
    expect(parseBestMove('bestmove e7e8q ponder a2a3')).toBe('e7e8q');
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('info depth 1')).toBeUndefined();
  });
});
