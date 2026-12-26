// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../src/app/app';
import { PuzzleTrainer } from '../../src/app/puzzle-trainer';
import { initialState } from '../../src/app/state';
import type { Setup } from '../../src/app/state';
import { START_FEN, parseFen } from '../../src/core/fen';
import { newGame } from '../../src/core/game';
import { Ui } from '../../src/ui/ui';
import { MATE_IN_TWO } from '../puzzle-samples';

const SETUP: Setup = {
  opponent: 'computer',
  color: 'w',
  level: 9,
  time: null,
  coach: false,
  chess960: null,
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(change: Partial<Setup> = {}, fen = START_FEN) {
  const stored = new Map([['preferences', '{"view":"2d","sound":false}']]);
  const app = new App(
    {
      engine: {
        newGame: () => undefined,
        search: () => ({
          done: Promise.resolve({ best: 'e7e5', lines: [] }),
          stop: () => undefined,
        }),
      },
      now: () => 0,
      random: () => 0,
      pause: () => Promise.resolve(),
    },
    initialState({ ...SETUP, ...change }, newGame(parseFen(fen))),
  );
  const memory = {
    read: (key: string) => stored.get(key) ?? null,
    write: (key: string, value: string) => void stored.set(key, value),
  };
  const trainer = new PuzzleTrainer(
    {
      load: () => Promise.resolve([MATE_IN_TWO]),
      save: (text) => memory.write('puzzles', text),
      random: () => 0,
      pause: () => Promise.resolve(),
    },
    null,
  );
  const ui = new Ui(app, trainer, memory, () => 0);
  document.body.replaceChildren(ui.element);

  const click = (selector: string) => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`${selector} fehlt`);
    element.click();
  };
  const press = (label: string) => {
    const button = [...document.querySelectorAll('button')].findLast(
      ({ textContent }) => textContent === label,
    );
    if (!button) throw new Error(`Knopf „${label}“ fehlt`);
    button.click();
  };
  const text = (selector: string) => document.querySelector(selector)?.textContent ?? '';
  const play = (from: string, to: string) => {
    click(`[data-square="${from}"]`);
    click(`[data-square="${to}"]`);
  };
  return { app, stored, press, text, play };
}

beforeEach(() => {
  // jsdom does not implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

describe('Oberfläche', () => {
  it('spielt einen Zug samt Antwort und schreibt beide mit', async () => {
    const { play, stored, text } = setup();
    play('e2', 'e4');
    await settle();
    expect(text('.moves')).toBe('1.e4e5');
    expect(text('.status')).toBe('e5 · Du bist am Zug');
    expect(stored.get('game')).toContain('"e2e4","e7e5"');
  });

  it('fragt bei einer Umwandlung nach der Figur', () => {
    const { app, play, press } = setup({ opponent: 'human' }, '7k/P7/8/8/8/8/8/K7 w - - 0 1');
    play('a7', 'a8');
    expect(app.state.game.plies).toHaveLength(0);
    press('Springer');
    expect(app.state.game.plies[0]?.san).toBe('a8=N');
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('startet eine neue Partie mit den gewählten Einstellungen', () => {
    const { app, press } = setup();
    press('Neue Partie');
    const human = document.querySelector<HTMLInputElement>('input[value="human"]');
    const time = document.querySelector<HTMLSelectElement>('select[name="time"]');
    if (!human || !time) throw new Error('Formular unvollständig');
    human.click();
    time.value = '3';
    press('Partie starten');
    expect(app.state.setup).toMatchObject({
      opponent: 'human',
      time: { initial: 300_000, increment: 0 },
    });
  });

  it('gibt erst nach Rückfrage auf und zählt die Niederlage', async () => {
    const { play, press, stored, text } = setup();
    play('e2', 'e4');
    await settle();
    press('Aufgeben');
    expect(text('.status')).toContain('am Zug');
    press('Aufgeben');
    expect(text('.status')).toBe('Schwarz gewinnt durch Aufgabe');
    expect(JSON.parse(stored.get('statistics') ?? '')).toEqual({
      Stockfish: { wins: 0, draws: 0, losses: 1 },
    });
  });

  describe('Partieende', () => {
    const card = () => document.querySelector<HTMLElement>('.end-card');
    const playFoolsMate = (play: (from: string, to: string) => void) => {
      play('f2', 'f3');
      play('e7', 'e5');
      play('g2', 'g4');
      expect(card()?.hidden).toBe(true);
      play('d8', 'h4');
    };

    it('verkündet Schachmatt auf dem Brett und startet auf Wunsch neu', () => {
      const { app, play, press, text } = setup({ opponent: 'human' });
      playFoolsMate(play);
      expect(card()?.hidden).toBe(false);
      expect(text('.end-card h2')).toBe('Schachmatt!');
      expect(text('.end-card p')).toBe('Schwarz hat gewonnen.');
      press('Noch einmal');
      expect(card()?.hidden).toBe(true);
      expect(app.state.game).toMatchObject({ plies: [], outcome: null });
    });

    it('macht Platz, sobald man das Brett ansehen oder blättern will', () => {
      const { app, play, press } = setup({ opponent: 'human' });
      playFoolsMate(play);
      press('Brett ansehen');
      expect(card()?.hidden).toBe(true);
      app.takeBack();
      play('d8', 'h4');
      expect(card()?.hidden).toBe(false);
      app.goTo(1);
      expect(card()?.hidden).toBe(true);
    });

    it('nennt Patt und den Sieg des Computers beim Namen', async () => {
      const stalemate = setup({ opponent: 'human' }, '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1');
      stalemate.play('f1', 'f7');
      expect(stalemate.text('.end-card h2')).toBe('Patt!');
      expect(stalemate.text('.end-card p')).toBe('Remis durch Patt');

      const { app, play, text } = setup();
      play('e2', 'e4');
      await settle();
      app.resign();
      expect(text('.end-card h2')).toBe('Aufgegeben');
      expect(text('.end-card p')).toBe('Der Computer hat mit Schwarz gewonnen.');
    });
  });

  it('löst eine Aufgabe und kehrt zur unveränderten Partie zurück', async () => {
    const { app, play, press, stored, text } = setup({ opponent: 'human' });
    play('e2', 'e4');
    const { game } = app.state;
    press('Aufgaben');
    await settle();
    expect(text('.puzzle-status')).toBe('Finde den besten Zug für Weiß.');
    play('a2', 'e6');
    await settle();
    expect(text('.puzzle-status')).toBe('Richtig! Wie geht es weiter?');
    play('f7', 'f8');
    expect(text('.puzzle-status')).toBe('Gelöst!');
    expect(text('.puzzle-moves')).toBe('17… Kd7 18. Le6+ Kd8 19. Df8#');
    expect(stored.get('puzzles')).toContain('"solved":1');

    press('Zurück zur Partie');
    expect(app.state.game).toBe(game);
    play('e7', 'e5');
    expect(app.state.game.plies).toHaveLength(2);
  });

  it('beendet die Aufgaben, sobald eine neue Partie beginnt', async () => {
    const { app, play, press } = setup();
    press('Aufgaben');
    await settle();
    press('Neue Partie');
    press('Partie starten');
    play('e2', 'e4');
    await settle();
    expect(app.state.game.plies).toHaveLength(2);
  });

  it('meldet Fehler beim Import, ohne die Partie zu verlieren', () => {
    const { app, press, text } = setup();
    const before = app.state.game;
    press('PGN / FEN');
    const input = document.querySelector<HTMLTextAreaElement>('textarea:not([readonly])');
    if (!input) throw new Error('Eingabefeld fehlt');
    input.value = '1. e4 e5 2. Ke3';
    press('Laden');
    expect(text('.error')).toBe('Zug 2. Ke3 ist nicht möglich.');
    expect(app.state.game).toBe(before);
    input.value = '1. e4 e5 2. Nf3';
    press('Laden');
    expect(app.state.game.plies).toHaveLength(3);
  });
});
