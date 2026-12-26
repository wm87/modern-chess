import { describe, expect, it } from 'vitest';
import { PuzzleTrainer } from '../../src/app/puzzle-trainer';
import { readPuzzles } from '../../src/app/puzzles';
import { positionOf } from '../../src/core/game';
import { parseUci } from '../../src/core/notation';
import { NEW_PROGRESS } from '../../src/core/puzzles';
import type { Puzzle } from '../../src/core/puzzles';
import { MATE_IN_TWO, TWO_MATES } from '../puzzle-samples';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function setup(puzzles: readonly Puzzle[] = [MATE_IN_TWO], saved: string | null = null) {
  const stored: string[] = [];
  const trainer = new PuzzleTrainer(
    {
      load: () => Promise.resolve(puzzles),
      save: (text) => stored.push(text),
      random: () => 0,
      pause: () => Promise.resolve(),
    },
    saved,
  );
  const play = async (uci: string) => {
    const { game } = trainer.state;
    const move = game && parseUci(positionOf(game), uci);
    if (!move) throw new Error(`${uci} ist nicht möglich`);
    trainer.play(move);
    await settle();
  };
  const moves = () => trainer.state.game?.plies.map(({ san }) => san);
  await trainer.open();
  await settle();
  return { trainer, stored, play, moves };
}

describe('Aufgaben lösen', () => {
  it('spielt die Züge des Gegners und wertet die Lösung', async () => {
    const { trainer, play, moves } = await setup();
    expect(trainer.state).toMatchObject({ phase: 'solve', feedback: null });
    expect(moves()).toEqual(['Kd7']);
    await play('a2e6');
    expect(trainer.state).toMatchObject({ phase: 'solve', feedback: 'right' });
    expect(moves()).toEqual(['Kd7', 'Be6+', 'Kd8']);
    await play('f7f8');
    expect(trainer.state).toMatchObject({ phase: 'done', feedback: 'solved' });
    expect(trainer.state.progress).toMatchObject({ solved: 1, failed: 0, streak: 1 });
    expect(trainer.state.change).toBeGreaterThan(0);
  });

  it('nimmt falsche Züge zurück und zählt nur den ersten Versuch', async () => {
    const { trainer, play, moves } = await setup();
    await play('a2b3');
    expect(trainer.state).toMatchObject({ phase: 'solve', feedback: 'wrong' });
    expect(moves()).toEqual(['Kd7']);
    const { rating } = trainer.state.progress;
    expect(rating).toBeLessThan(NEW_PROGRESS.rating);

    await play('a2b1');
    await play('a2e6');
    await play('f7f8');
    expect(trainer.state.feedback).toBe('solved');
    expect(trainer.state.progress).toMatchObject({ rating, solved: 0, failed: 1, streak: 0 });
  });

  it('verrät erst die Figur, dann den Zug und wertet danach nicht mehr', async () => {
    const { trainer, play } = await setup([TWO_MATES]);
    trainer.requestHint();
    expect(trainer.state.hint).toEqual({ from: 0, to: 0 });
    trainer.requestHint();
    expect(trainer.state.hint).toEqual({ from: 0, to: 56 });
    await play('a1a8');
    expect(trainer.state).toMatchObject({ feedback: 'solved', change: null, hint: null });
    expect(trainer.state.progress).toMatchObject({ rating: NEW_PROGRESS.rating, solved: 0 });
  });

  it('zeigt die Lösung bis zum Ende und zählt sie als Fehlversuch', async () => {
    const { trainer, moves } = await setup();
    trainer.showSolution();
    expect(trainer.state).toMatchObject({ phase: 'watch', feedback: 'shown' });
    await settle();
    expect(trainer.state.phase).toBe('done');
    expect(moves()).toEqual(['Kd7', 'Be6+', 'Kd8', 'Qf8#']);
    expect(trainer.state.progress.failed).toBe(1);
  });

  it('wertet Wiederholungen nicht', async () => {
    const { trainer, play } = await setup([TWO_MATES]);
    await play('b1b8');
    const { progress } = trainer.state;
    trainer.repeat();
    await settle();
    await play('a1a8');
    expect(trainer.state.progress).toBe(progress);
  });

  it('verwirft geplante Züge, wenn eine andere Aufgabe beginnt', async () => {
    const { trainer, moves } = await setup([MATE_IN_TWO, TWO_MATES]);
    const first = trainer.state.puzzle;
    trainer.showSolution();
    trainer.next();
    await settle();
    expect(trainer.state.puzzle).not.toBe(first);
    expect(moves()).toHaveLength(1);
    expect(trainer.state).toMatchObject({ phase: 'solve', feedback: null });
  });
});

describe('Laden und Speichern', () => {
  it('meldet einen Fehlschlag und lädt auf Wunsch erneut', async () => {
    let online = false;
    const trainer = new PuzzleTrainer(
      {
        load: () => (online ? Promise.resolve([TWO_MATES]) : Promise.reject(new Error('offline'))),
        save: () => undefined,
        random: () => 0,
        pause: () => Promise.resolve(),
      },
      null,
    );
    await trainer.open();
    expect(trainer.state.phase).toBe('failed');
    online = true;
    await trainer.open();
    await settle();
    expect(trainer.state.phase).toBe('solve');
  });

  it('stellt Fortschritt und Auswahl wieder her', async () => {
    const { trainer, stored, play } = await setup([TWO_MATES]);
    trainer.configure({ theme: 'mateIn1', difficulty: 'harder' });
    await settle();
    await play('a1a8');
    const { progress, options } = trainer.state;
    expect(readPuzzles(stored.at(-1) ?? null)).toEqual({ progress, options });
  });

  it('ersetzt beschädigte Angaben durch die Vorgaben', () => {
    const { progress, options } = readPuzzles(
      '{"rating":-5,"solved":"3","seen":[1,"a"],"theme":7}',
    );
    expect(progress).toEqual({ ...NEW_PROGRESS, seen: ['a'] });
    expect(options).toEqual({ theme: null, difficulty: 'matched' });
    for (const text of [null, '', 'null', '[]', '{']) {
      expect(readPuzzles(text).progress).toEqual(NEW_PROGRESS);
    }
  });
});
