import { describe, expect, it } from 'vitest';
import { START_FEN } from '../../src/core/fen';
import { Engine } from '../../src/engine/engine';
import type { SearchRequest } from '../../src/engine/engine';
import { LEVELS, levelAt, limitsWithClock, pickMove } from '../../src/engine/levels';

const REQUEST: SearchRequest = { fen: START_FEN, moves: [], turn: 'w', depth: 5 };

function setup() {
  const sent: string[] = [];
  let say: (text: string) => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  const engine = new Engine(
    (receive, onError) => {
      say = receive;
      fail = onError;
      return { send: (command) => sent.push(command), close: () => undefined };
    },
    { Hash: 16 },
  );
  return {
    engine,
    sent,
    say: (text: string) => {
      say(text);
    },
    fail: (error: Error) => {
      fail(error);
    },
  };
}

describe('Engine', () => {
  it('wartet auf die Bereitschaft und übergibt dann Optionen und Stellung', async () => {
    const { engine, sent, say } = setup();
    const { done } = engine.search({ ...REQUEST, moves: ['e2e4'], turn: 'b', elo: 1500 });
    expect(sent).toEqual(['uci']);

    say('uciok');
    expect(sent.slice(1)).toEqual([
      'setoption name Hash value 16',
      'ucinewgame',
      'setoption name MultiPV value 1',
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1500',
      `position fen ${START_FEN} moves e2e4`,
      'go depth 5',
    ]);

    say('info depth 5 score cp 20 pv e7e5\nbestmove e7e5');
    await expect(done).resolves.toMatchObject({
      best: 'e7e5',
      lines: [{ score: { kind: 'cp', value: -20 } }],
    });
  });

  it('startet die nächste Suche erst nach dem Ende der vorigen', async () => {
    const { engine, sent, say } = setup();
    say('uciok');
    const first = engine.search(REQUEST);
    const second = engine.search(REQUEST);
    const count = () => sent.filter((command) => command.startsWith('go')).length;
    expect(count()).toBe(1);

    first.stop();
    expect(sent.at(-1)).toBe('stop');
    say('bestmove e2e4');
    expect(count()).toBe(2);
    say('bestmove d2d4');
    await expect(first.done).resolves.toMatchObject({ best: 'e2e4' });
    await expect(second.done).resolves.toMatchObject({ best: 'd2d4' });
  });

  it('vergisst die vorige Partie nur, wenn eine neue beginnt', () => {
    const { engine, sent, say } = setup();
    const count = () => sent.filter((command) => command === 'ucinewgame').length;
    say('uciok');
    engine.search(REQUEST);
    say('bestmove e2e4');
    engine.search(REQUEST);
    say('bestmove e2e4');
    expect(count()).toBe(1);
    engine.newGame();
    engine.search(REQUEST);
    expect(count()).toBe(2);
  });

  it('hält andere Ausgaben nicht für die Bereitschaft', () => {
    const { engine, sent, say } = setup();
    engine.search(REQUEST);
    say('Stockfish 19 by the Stockfish developers');
    expect(sent).toEqual(['uci']);
  });

  it('verwirft eine wartende Suche beim Stoppen', async () => {
    const { engine, say } = setup();
    say('uciok');
    engine.search(REQUEST);
    const waiting = engine.search(REQUEST);
    waiting.stop();
    await expect(waiting.done).resolves.toEqual({ best: null, lines: [] });
  });

  it('bereitet eine neue Partie schon vor der ersten Suche vor', () => {
    const { engine, sent, say } = setup();
    say('uciok');
    expect(sent.at(-1)).toBe('ucinewgame');
    engine.search(REQUEST);
    engine.newGame();
    expect(sent.at(-1)).toBe('go depth 5');
    say('bestmove e2e4');
    expect(sent.at(-1)).toBe('ucinewgame');
  });

  it('meldet einen Ausfall und startet bei der nächsten Suche neu', async () => {
    const { engine, sent, say, fail } = setup();
    say('uciok');
    const running = engine.search(REQUEST);
    const waiting = engine.search(REQUEST);
    fail(new Error('kaputt'));
    const results = await Promise.allSettled([running.done, waiting.done]);
    expect(results.map(({ status }) => status)).toEqual(['rejected', 'rejected']);

    const next = engine.search(REQUEST);
    expect(sent.at(-1)).toBe('uci');
    say('uciok');
    expect(sent.filter((command) => command.includes('Hash'))).toHaveLength(2);
    say('bestmove e2e4');
    await expect(next.done).resolves.toMatchObject({ best: 'e2e4' });
  });
});

describe('Spielstufen', () => {
  const result = {
    best: 'e2e4',
    lines: ['e2e4', 'a2a3', 'g2g4'].map((move, index) => ({
      rank: index + 1,
      depth: 5,
      score: { kind: 'cp', value: -200 * index } as const,
      moves: [move],
    })),
  };

  it('spielt auf den oberen Stufen immer den Zug der Engine', () => {
    for (const level of LEVELS.slice(3)) {
      expect(pickMove(level, result, 'w', () => 0.999)).toBe('e2e4');
    }
  });

  it('macht auf den unteren Stufen seltener Fehler, je höher die Stufe ist', () => {
    const errors = [0, 1, 2].map((index) => {
      const tickets = Array.from({ length: 1000 }, (_, ticket) => ticket / 1000);
      return tickets.filter((t) => pickMove(levelAt(index), result, 'w', () => t) !== 'e2e4')
        .length;
    });
    expect(errors[0]).toBeGreaterThan(errors[1] ?? 0);
    expect(errors[1]).toBeGreaterThan(errors[2] ?? 0);
  });

  it('setzt auch auf der untersten Stufe eher matt, als nur Material zu gewinnen', () => {
    const lines = [
      { rank: 1, depth: 3, score: { kind: 'mate', value: 1, winner: 'w' }, moves: ['a1a8'] },
      { rank: 2, depth: 3, score: { kind: 'cp', value: 900 }, moves: ['a1a7'] },
    ] as const;
    const tickets = Array.from({ length: 100 }, (_, ticket) => ticket / 100);
    const mates = tickets.filter(
      (t) => pickMove(levelAt(0), { best: 'a1a8', lines }, 'w', () => t) === 'a1a8',
    );
    expect(mates.length).toBeGreaterThan(85);
  });

  it('begrenzt die Tiefe passend zur Wertungszahl', () => {
    const depths = LEVELS.filter(({ limits }) => limits.elo).map(({ limits }) => limits.depth ?? 0);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
    expect(new Set(depths).size).toBe(depths.length);
  });

  it('denkt bei knapper Zeit kürzer nach', () => {
    expect(limitsWithClock(levelAt(9), 600_000, 0).movetime).toBe(3000);
    expect(limitsWithClock(levelAt(9), 10_000, 0).movetime).toBe(400);
    expect(limitsWithClock(levelAt(9), 500, 30_000).movetime).toBe(200);
    expect(limitsWithClock(levelAt(0), 10_000, 0)).toEqual({ ...levelAt(0).limits, movetime: 400 });
  });
});
