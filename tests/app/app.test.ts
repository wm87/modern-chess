import { describe, expect, it } from 'vitest';
import { App } from '../../src/app/app';
import { initialState } from '../../src/app/state';
import type { Setup } from '../../src/app/state';
import { importGame, recordResult, restoreGame, saveGame } from '../../src/app/storage';
import { START_FEN, parseFen } from '../../src/core/fen';
import { newGame, positionOf } from '../../src/core/game';
import { parseSan } from '../../src/core/notation';
import { toPgn } from '../../src/core/pgn';
import type { SearchRequest } from '../../src/engine/engine';

const SETUP: Setup = {
  opponent: 'computer',
  color: 'w',
  level: 9,
  time: null,
  coach: false,
  chess960: null,
};

/** Best move and score in centipawns from White's view. */
type Script = (request: SearchRequest) => readonly [best: string, score: number];

function setup(change: Partial<Setup> = {}, script: Script = () => ['e7e5', 0]) {
  let now = 0;
  const app = new App(
    {
      engine: {
        newGame: () => undefined,
        search: (request) => {
          const [best, value] = script(request);
          const line = { rank: 1, depth: 1, score: { kind: 'cp', value }, moves: [best] } as const;
          return { done: Promise.resolve({ best, lines: [line] }), stop: () => undefined };
        },
      },
      now: () => now,
      random: () => 0,
      pause: () => Promise.resolve(),
    },
    initialState({ ...SETUP, ...change }, newGame(parseFen(START_FEN))),
  );
  return {
    app,
    play: async (san: string) => {
      const move = parseSan(positionOf(app.state.game), san);
      if (!move) throw new Error(`${san} ist nicht möglich`);
      app.play(move);
      await settle();
    },
    advance: (ms: number) => {
      now += ms;
      app.tick();
    },
    sans: () => app.state.game.plies.map(({ san }) => san),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('Partie gegen den Computer', () => {
  it('beantwortet den Zug des Spielers', async () => {
    const { app, play, sans } = setup();
    await play('e4');
    expect(sans()).toEqual(['e4', 'e5']);
    expect(app.state).toMatchObject({ thinking: false, ply: 2 });
  });

  it('eröffnet selbst, wenn der Spieler Schwarz hat', async () => {
    const { app, sans } = setup({ color: 'b' }, () => ['d2d4', 0]);
    app.resume();
    await settle();
    expect(sans()).toEqual(['d4']);
    app.takeBack();
    expect(sans()).toEqual(['d4']);
  });

  it('nimmt Zug und Antwort gemeinsam zurück', async () => {
    const { app, play, sans } = setup();
    await play('e4');
    app.takeBack();
    expect(sans()).toEqual([]);
    expect(app.state.assisted).toBe(true);
  });

  it('zieht nicht mehr, wenn die Partie während des Nachdenkens endet', async () => {
    const { app, play, sans } = setup();
    const pending = play('e4');
    app.resign();
    await pending;
    expect(sans()).toEqual(['e4']);
    expect(app.state.game.outcome).toEqual({ winner: 'b', reason: 'resignation' });
  });

  it('lehnt ein frühes Remisangebot ab', async () => {
    const { app } = setup();
    app.offerDraw();
    await settle();
    expect(app.state.game.outcome).toBeNull();
    expect(app.state.notice).toContain('lehnt');
  });
});

describe('Trainer', () => {
  const script: Script = ({ moves }) => (moves.length === 0 ? ['e2e4', 30] : ['e7e5', -500]);

  it('warnt vor einem groben Fehler, bevor der Computer antwortet', async () => {
    const { app, play, sans } = setup({ coach: true }, script);
    await play('g4');
    expect(app.state.warning).toEqual({ san: 'g4', better: 'e4' });
    expect(sans()).toEqual(['g4']);
    app.keepMove();
    await settle();
    expect(sans()).toEqual(['g4', 'e5']);
  });

  it('schweigt beim besten Zug', async () => {
    const { play, sans } = setup({ coach: true }, script);
    await play('e4');
    expect(sans()).toEqual(['e4', 'e5']);
  });
});

describe('Uhr', () => {
  it('beendet die Partie bei Zeitüberschreitung', async () => {
    const { app, play, advance } = setup({ time: { initial: 60_000, increment: 0 } });
    await play('e4');
    advance(59_999);
    expect(app.state.game.outcome).toBeNull();
    advance(1);
    expect(app.state.game.outcome).toEqual({ winner: 'b', reason: 'timeout' });
  });
});

describe('Speichern', () => {
  it('stellt Partie, Uhr und Einstellungen wieder her', async () => {
    const { app, play } = setup({ time: { initial: 60_000, increment: 1_000 } });
    await play('e4');
    const restored = restoreGame(saveGame(app.state, 5_000));
    expect(restored?.game).toEqual(app.state.game);
    expect(restored?.setup).toEqual(app.state.setup);
    expect(restored?.clock?.remaining).toEqual({ w: 56_000, b: 61_000 });
  });

  it.each([null, '', '{}', '{"fen":"x","moves":[]}'])('verwirft defekte Daten: %s', (text) => {
    expect(restoreGame(text)).toBeNull();
  });

  it('erkennt FEN und PGN beim Einfügen', () => {
    expect(importGame(START_FEN).game.plies).toHaveLength(0);
    expect(importGame('1. e4 e5').game.plies).toHaveLength(2);
  });

  it('übernimmt das Ergebnis aus dem PGN, außer die Partie soll weitergehen', () => {
    const resigned = '1. e4 e5 2. Nf3 1-0';
    const { game } = importGame(resigned);
    expect(game.outcome).toEqual({ winner: 'w', reason: 'recorded' });
    expect(toPgn(game)).toContain('2. Nf3 1-0');
    expect(importGame('1. e4 e5 1/2-1/2').game.outcome?.winner).toBeNull();
    expect(importGame(resigned, true).game.outcome).toBeNull();
    expect(importGame('1. f3 e5 2. g4 Qh4# 0-1', true).game.outcome?.reason).toBe('checkmate');
  });

  it('wertet neue Partien, importierte aber nicht', () => {
    const { app } = setup();
    app.start(SETUP);
    expect(app.state.assisted).toBe(false);
    app.start(SETUP, importGame('1. e4 e5'));
    expect(app.state.assisted).toBe(true);
  });

  it('zählt nur Partien ohne Hilfe', () => {
    const { app } = setup();
    app.resign();
    expect(recordResult({}, app.state)).toEqual({ Stockfish: { wins: 0, draws: 0, losses: 1 } });
    expect(recordResult({}, { ...app.state, assisted: true })).toEqual({});
  });
});
