import { describe, expect, it } from 'vitest';
import { START_FEN, parseFen } from '../../src/core/fen';
import { createProbe, parseTable } from '../../src/engine/tablebase';

const ANSWER = {
  category: 'win',
  dtm: 17,
  moves: [
    { uci: 'h7h8q', category: 'loss' },
    { uci: 'g7g8', category: 'draw' },
    { uci: 'g7f6', category: 'win' },
  ],
};
const ENDGAME = parseFen('4k3/6KP/8/8/8/8/7p/8 w - - 0 1');

describe('Endspieldatenbank', () => {
  it('rechnet Ergebnisse in die Sicht des ziehenden Spielers um', () => {
    expect(parseTable(ANSWER)).toEqual({
      verdict: 'win',
      mateIn: 9,
      moves: [
        { uci: 'h7h8q', verdict: 'win' },
        { uci: 'g7g8', verdict: 'draw' },
        { uci: 'g7f6', verdict: 'loss' },
      ],
    });
  });

  it('wertet Gewinne, die an der 50-Züge-Regel scheitern, als Remis', () => {
    expect(parseTable({ category: 'cursed-win', dtm: null, moves: [] })?.verdict).toBe('draw');
    expect(parseTable('kaputt')).toBeNull();
  });

  it('fragt jede Stellung nur einmal ab', async () => {
    const urls: string[] = [];
    const probe = createProbe((url) => {
      urls.push(url);
      return Promise.resolve(ANSWER);
    });
    await probe(ENDGAME);
    await expect(probe(ENDGAME)).resolves.toMatchObject({ verdict: 'win' });
    expect(urls).toEqual([
      'https://tablebase.lichess.ovh/standard?fen=4k3/6KP/8/8/8/8/7p/8_w_-_-_0_1',
    ]);
  });

  it('sendet nichts, wenn zu viele Figuren auf dem Brett stehen', async () => {
    const probe = createProbe(() => Promise.reject(new Error('darf nicht passieren')));
    await expect(probe(parseFen(START_FEN))).resolves.toBeNull();
    await expect(probe(ENDGAME)).resolves.toBe('failed');
  });
});
