import { describe, expect, it } from 'vitest';
import { App } from '../../src/app/app';
import { initialState, shown } from '../../src/app/state';
import type { Setup, State } from '../../src/app/state';
import { restoreGame, saveGame } from '../../src/app/storage';
import { START_FEN } from '../../src/core/fen';
import { positionOf } from '../../src/core/game';
import { parseSan } from '../../src/core/notation';
import type { SearchRequest } from '../../src/engine/engine';
import type { TableResult } from '../../src/engine/tablebase';
import { arrowsFor } from '../../src/ui/arrows';
import { play } from '../helpers';

const SETUP: Setup = {
  opponent: 'human',
  color: 'w',
  level: 9,
  time: null,
  coach: false,
  chess960: null,
};
const TABLE: TableResult = { verdict: 'draw', mateIn: null, moves: [] };
const SHUFFLE = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(sans: string[], change: Partial<Setup> = {}, best = 'e2e4', fen = START_FEN) {
  const requests: SearchRequest[] = [];
  const app = new App(
    {
      engine: {
        newGame: () => undefined,
        search: (request, onLines) => {
          requests.push(request);
          const score = { kind: 'cp', value: 0 } as const;
          const lines = [{ rank: 1, depth: 1, score, moves: [best] }];
          queueMicrotask(() => onLines?.(lines));
          const endless = request.depth === undefined && request.movetime === undefined;
          return {
            done: endless ? new Promise(() => undefined) : Promise.resolve({ best, lines }),
            stop: () => undefined,
          };
        },
      },
      now: () => 0,
      random: () => 0,
      pause: () => Promise.resolve(),
      probe: () => Promise.resolve(TABLE),
    },
    initialState({ ...SETUP, ...change }, play(fen, ...sans)),
  );
  const move = (san: string) => {
    const { game, ply } = shown(app.state);
    const found = parseSan(positionOf(game, ply), san);
    if (!found) throw new Error(`${san} ist nicht möglich`);
    app.play(found);
  };
  const sansShown = () => shown(app.state).game.plies.map((entry) => entry.san);
  return { app, requests, move, sansShown };
}

describe('Analysebrett', () => {
  it('schaltet beim Öffnen die Analyse ein', () => {
    const { app } = setup(['e4']);
    app.toggleSideline();
    expect(app.state.analysing).toBe(true);
  });

  it('greift nicht ein, wenn während der Analyse in der Partie gezogen wird', () => {
    const { app, move } = setup(['e4']);
    app.toggleAnalysis();
    move('e5');
    expect(app.state.sideline).toBeNull();
    expect(app.state.game.plies).toHaveLength(2);
  });

  it('lässt die Partie unverändert', () => {
    const { app, move, sansShown } = setup(['e4', 'e5']);
    app.toggleSideline();
    move('Nf3');
    move('Nc6');
    expect(sansShown()).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(app.state.game.plies).toHaveLength(2);

    app.toggleSideline();
    expect(sansShown()).toEqual(['e4', 'e5']);
    expect(app.state).toMatchObject({ analysing: false, assisted: true });
  });

  it('zweigt beim Zurückblättern an der gezeigten Stelle ab', () => {
    const { app, move, sansShown } = setup(['e4', 'e5', 'Nf3']);
    app.toggleAnalysis();
    app.goTo(1);
    move('c5');
    expect(sansShown()).toEqual(['e4', 'c5']);
    app.takeBack();
    app.takeBack();
    expect(sansShown()).toEqual(['e4']);
    expect(app.state.game.plies).toHaveLength(3);
  });

  it('folgt der Partie, wenn der ausprobierte Zug dort gespielt wurde', () => {
    const { app, move } = setup(['e4', 'e5']);
    app.toggleAnalysis();
    app.goTo(0);
    move('e4');
    expect(app.state).toMatchObject({ sideline: null, ply: 1 });
  });

  it('spielt eine angeklickte Variante bis zum gewählten Zug', () => {
    const { app, requests, sansShown } = setup([]);
    app.explore(['e2e4', 'e7e5', 'g1f3']);
    expect(sansShown()).toEqual(['e4', 'e5', 'Nf3']);
    expect(app.state.analysing).toBe(true);
    expect(requests.at(-1)?.moves).toEqual(['e2e4', 'e7e5', 'g1f3']);
  });
});

describe('Auswertung', () => {
  it('beendet die laufende Analyse und liefert ein Ergebnis', async () => {
    const { app } = setup(['e4', 'e5']);
    app.toggleAnalysis();
    app.review();
    expect(app.state).toMatchObject({ analysing: false, progress: 0 });
    await settle();
    expect(app.state.progress).toBeNull();
    expect(app.state.review?.plies).toHaveLength(2);
  });
});

describe('Eigene Varianten', () => {
  const linesOf = (state: State) =>
    state.variations.map(({ from, plies }) => [from, ...plies.map(({ san }) => san)]);

  it('bleiben nach der Rückkehr zur Partie und nach dem Neuladen erhalten', () => {
    const { app, move } = setup(['e4', 'e5']);
    app.toggleSideline();
    move('Nf3');
    move('Nc6');
    app.takeBack();
    move('d6');
    app.toggleSideline();
    expect(linesOf(app.state)).toEqual([
      [2, 'Nf3', 'Nc6'],
      [2, 'Nf3', 'd6'],
    ]);
    const restored = restoreGame(saveGame(app.state, 0));
    expect(restored?.variations).toEqual(app.state.variations);
  });

  it('lassen sich wieder öffnen und löschen', () => {
    const { app, sansShown } = setup(['e4', 'e5']);
    app.goTo(1);
    app.explore(['c7c5', 'g1f3']);
    app.toggleSideline();
    const [variation] = app.state.variations;
    if (!variation) throw new Error('Variante fehlt');
    app.openVariation(variation);
    expect(sansShown()).toEqual(['e4', 'c5', 'Nf3']);
    expect(shown(app.state).ply).toBe(2);
    app.removeVariation(variation);
    expect(app.state.variations).toEqual([]);
  });
});

describe('Schach960', () => {
  it('beginnt mit der gewählten Stellung und meldet sie der Engine', async () => {
    const { app, requests } = setup([]);
    app.start({ ...SETUP, chess960: 0 });
    app.toggleAnalysis();
    await settle();
    expect(requests.at(-1)).toMatchObject({
      fen: 'bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w HFhf - 0 1',
      chess960: true,
    });
    const restored = restoreGame(saveGame(app.state, 0));
    expect(restored?.game).toEqual(app.state.game);
    expect(restored?.setup.chess960).toBe(0);
  });
});

describe('Nächste Züge', () => {
  it('zeigt den besten Zug als Pfeil', async () => {
    const { app } = setup([]);
    app.toggleAnalysis();
    await settle();
    expect(arrowsFor(app.state)).toEqual([{ from: 12, to: 28, kind: 'best' }]);
  });

  it('sucht die Drohung mit dem Gegner am Zug', async () => {
    const { app, requests } = setup([], {}, 'e7e5');
    app.requestThreat();
    await settle();
    expect(requests[0]?.fen).toContain(' b KQkq - ');
    expect(app.state.threat).toMatchObject({ san: 'e5', from: 52, to: 36 });
    expect(app.state.assisted).toBe(true);
    expect(arrowsFor(app.state).at(-1)?.kind).toBe('threat');
  });

  it('fragt die Endspieldatenbank nur nach Erlaubnis', async () => {
    const { app } = setup([]);
    app.toggleAnalysis();
    await settle();
    expect(app.state.table).toBeNull();
    app.configure({ lines: 3, review: 'quick', tablebase: true });
    await settle();
    expect(app.state.table).toBe(TABLE);
  });
});

describe('Remis', () => {
  it('reklamiert der Computer, wenn er nicht besser steht', async () => {
    const played = [...SHUFFLE, ...SHUFFLE.slice(0, 2)];
    const { app, move } = setup(played, { opponent: 'computer' }, 'f6g8');
    move('Ng1');
    await settle();
    expect(app.state.game.outcome).toEqual({ winner: null, reason: 'threefold' });
    expect(app.state.game.plies).toHaveLength(7);
  });
});
