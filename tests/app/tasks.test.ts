import { describe, expect, it } from 'vitest';
import { Runner, findBlunder, requestAt, reviewGame } from '../../src/app/tasks';
import type { RunAll } from '../../src/app/tasks';
import { START_FEN } from '../../src/core/fen';
import type { Score } from '../../src/core/review';
import type { SearchResult } from '../../src/engine/engine';
import { ENGINE_FAILURE, FakeEngine, createRandom } from '../fake-engine';
import { play } from '../helpers';

const cp = (value: number): Score => ({ kind: 'cp', value });

const answer = (best: string, score: Score | null): SearchResult => ({
  best,
  lines: score ? [{ rank: 1, depth: 1, score, moves: [best] }] : [],
});

/** Answers by the number of moves played. */
const runWith = (...answers: SearchResult[]): RunAll =>
  new Runner({
    newGame: () => undefined,
    search: ({ moves }) => ({
      done: Promise.resolve(answers[moves.length] ?? answer('', null)),
      stop: () => undefined,
    }),
  }).runAll;

const cancelled: RunAll = () => Promise.resolve(null);

describe('Mehrere Suchen', () => {
  const requests = [0, 1, 2].map((ply) =>
    requestAt(play(START_FEN, 'e4', 'e5'), ply, { depth: 1 }),
  );

  it('liefern nach einem Abbruch nichts und halten alle an', async () => {
    const engine = new FakeEngine(createRandom(1));
    const runner = new Runner(engine);
    const results = runner.runAll(requests);
    expect(engine.jobs.size).toBe(3);
    runner.cancel();
    expect(engine.jobs.size).toBe(0);
    await expect(results).resolves.toBeNull();
  });

  it('enden gemeinsam, wenn eine ausfällt', async () => {
    const engine = new FakeEngine(createRandom(1));
    const results = new Runner(engine).runAll(requests);
    [...engine.jobs][1]?.crash();
    await expect(results).rejects.toThrow(ENGINE_FAILURE);
    expect(engine.jobs.size).toBe(0);
  });

  it('behalten ihre Reihenfolge, auch wenn die letzte zuerst fertig ist', async () => {
    const engine = new FakeEngine(createRandom(1));
    const results = new Runner(engine).runAll(requests);
    const turns = requests.map(({ moves }) => moves.length % 2 === 0);
    for (const job of [...engine.jobs].reverse()) job.finish();
    const bests = (await results)?.map(({ best }) => /[a-h][12][a-h]/.test(best ?? ''));
    expect(bests).toEqual(turns);
  });
});

describe('Auswertung einer Partie', () => {
  const game = play(START_FEN, 'e4', 'e5', 'Qh5', 'Ke7');
  const mate: Score = { kind: 'mate', value: 1, winner: 'w' };
  const answers = [
    answer('e2e4', cp(30)),
    answer('e7e5', cp(30)),
    answer('g1f3', cp(30)),
    answer('b8c6', cp(0)),
    answer('h5e5', mate),
  ];

  it('bewertet jeden Zug mit der Stellung danach und nennt den besseren', async () => {
    const review = await reviewGame(runWith(...answers), game, { depth: 1 }, () => undefined);
    expect(review?.plies.map(({ grade, best, score }) => [grade, best, score])).toEqual([
      ['best', 'e4', cp(30)],
      ['best', 'e5', cp(30)],
      ['good', 'Nf3', cp(0)],
      ['blunder', 'Nc6', mate],
    ]);
    expect(review?.plies[3]?.loss).toBeCloseTo(50);
    expect(review?.plies[3]?.line).toEqual(['b8c6']);
    expect(review?.accuracy.w).toBeGreaterThan(90);
    expect(review?.accuracy.b).toBeLessThan(60);
  });

  it('meldet den Fortschritt gleichmäßig zwischen 0 und 1', async () => {
    const steps: number[] = [];
    await reviewGame(runWith(...answers), game, { depth: 1 }, (step) => steps.push(step));
    expect(steps).toEqual([0.2, 0.4, 0.6, 0.8, 1]);
  });

  it('bricht ab, wenn die Suche abgebrochen wurde', async () => {
    await expect(reviewGame(cancelled, game, { depth: 1 }, () => undefined)).resolves.toBeNull();
  });
});

describe('Trainer', () => {
  const game = play(START_FEN, 'g4');
  const before = answer('e2e4', cp(30));
  const after = answer('e7e5', cp(-500));

  it('warnt nur bei einem großen Verlust', async () => {
    const warning = { san: 'g4', better: 'e4' };
    await expect(findBlunder(runWith(before, after), game)).resolves.toEqual(warning);
    const harmless = runWith(before, answer('e7e5', cp(0)));
    await expect(findBlunder(harmless, game)).resolves.toBe('fine');
  });

  it.each([
    ['vorher', answer('e2e4', null), after],
    ['nachher', before, answer('e7e5', null)],
  ])('schweigt, wenn die Bewertung %s fehlt', async (_, first, second) => {
    await expect(findBlunder(runWith(first, second), game)).resolves.toBe('fine');
  });

  it('liefert nichts, wenn die Suche abgebrochen wurde', async () => {
    await expect(findBlunder(cancelled, game)).resolves.toBeNull();
  });
});
