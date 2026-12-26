import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { positionOf } from '../../src/core/game';
import {
  NEW_PROGRESS,
  PUZZLE_THEMES,
  choosePuzzle,
  judgeMove,
  markSeen,
  parsePuzzles,
  playNext,
  recordPuzzle,
  startPuzzle,
} from '../../src/core/puzzles';
import type { Puzzle } from '../../src/core/puzzles';
import { continueWith } from '../helpers';
import { MATE_IN_TWO, TWO_MATES } from '../puzzle-samples';

const puzzleOf = (id: string, rating: number, themes: Puzzle['themes'] = []): Puzzle => ({
  ...MATE_IN_TWO,
  id,
  rating,
  themes,
});

describe('Beurteilung der Züge', () => {
  const begun = playNext(MATE_IN_TWO, startPuzzle(MATE_IN_TWO));

  it('erkennt richtige und falsche Züge und das Ende der Lösung', () => {
    const right = continueWith(begun, 'Be6+');
    expect(judgeMove(MATE_IN_TWO, right)).toBe('right');
    expect(judgeMove(MATE_IN_TWO, continueWith(begun, 'Bb3'))).toBe('wrong');
    const solved = continueWith(playNext(MATE_IN_TWO, right), 'Qf8#');
    expect(judgeMove(MATE_IN_TWO, solved)).toBe('solved');
  });

  it('lässt jedes Matt gelten', () => {
    const game = playNext(TWO_MATES, startPuzzle(TWO_MATES));
    expect(judgeMove(TWO_MATES, continueWith(game, 'Ra8#'))).toBe('solved');
    expect(judgeMove(TWO_MATES, continueWith(game, 'Rb8#'))).toBe('solved');
  });
});

describe('Wertung', () => {
  it('steigt durch schwere Aufgaben stärker als durch leichte', () => {
    const hard = recordPuzzle(NEW_PROGRESS, puzzleOf('a', 1600), true);
    const easy = recordPuzzle(NEW_PROGRESS, puzzleOf('b', 800), true);
    expect(hard.rating).toBeGreaterThan(easy.rating);
    expect(easy.rating).toBeGreaterThan(NEW_PROGRESS.rating);
  });

  it('zählt Serien und behält die beste', () => {
    const results = [true, true, true, false, true];
    const puzzle = puzzleOf('a', 1200);
    const progress = results.reduce((all, ok) => recordPuzzle(all, puzzle, ok), NEW_PROGRESS);
    expect(progress).toMatchObject({ solved: 4, failed: 1, streak: 1, best: 3 });
  });

  it('fällt nicht unter das Minimum', () => {
    const lowest = { ...NEW_PROGRESS, rating: 400 };
    expect(recordPuzzle(lowest, puzzleOf('a', 400), false).rating).toBe(400);
  });
});

describe('Auswahl', () => {
  const ratings = Array.from({ length: 200 }, (_, index) => 400 + index * 10);
  const puzzles = ratings.map((rating) =>
    puzzleOf(`p${rating}`, rating, rating % 100 === 0 ? ['fork'] : []),
  );
  const choose = (theme: 'fork' | 'pin' | null, seen: string[] = [], random = 0.99) =>
    choosePuzzle(puzzles, { rating: 1200, theme }, seen, () => random);

  it('bleibt in der Nähe der Wertung', () => {
    for (const random of [0, 0.3, 0.6, 0.99]) {
      expect(Math.abs((choose(null, [], random)?.rating ?? 0) - 1200)).toBeLessThanOrEqual(150);
    }
  });

  it('beachtet das Thema', () => {
    expect(choose('fork')?.themes).toEqual(['fork']);
    expect(choose('pin')).toBeNull();
  });

  it('wiederholt Aufgaben erst, wenn alle gezeigt wurden', () => {
    const all = puzzles.map(({ id }) => id);
    expect(choose(null, all.slice(1))?.id).toBe('p400');
    expect(choose(null, all)).not.toBeNull();
  });

  it('merkt sich jede Aufgabe nur einmal', () => {
    const twice = [puzzleOf('a', 1), puzzleOf('b', 1), puzzleOf('a', 1)];
    expect(twice.reduce(markSeen, NEW_PROGRESS).seen).toEqual(['b', 'a']);
  });
});

describe('Mitgelieferte Aufgaben', () => {
  const puzzles = parsePuzzles(readFileSync('public/puzzles.tsv', 'utf8'));

  it('decken alle Themen und jede Stärke ab', () => {
    expect(puzzles.length).toBeGreaterThan(5000);
    expect(new Set(puzzles.map(({ id }) => id)).size).toBe(puzzles.length);
    for (const theme of PUZZLE_THEMES) {
      const amount = puzzles.filter(({ themes }) => themes.includes(theme)).length;
      expect(amount, theme).toBeGreaterThan(100);
    }
    for (let rating = 400; rating < 2800; rating += 200) {
      const amount = puzzles.filter((puzzle) => Math.abs(puzzle.rating - rating) < 100).length;
      expect(amount, String(rating)).toBeGreaterThan(50);
    }
  });

  it('lassen sich nach den Regeln bis zum Ende spielen', { timeout: 60_000 }, () => {
    // Every tenth puzzle is enough here, scripts/build-puzzles.mjs checks all of them.
    for (const puzzle of puzzles.filter((_, index) => index % 10 === 0)) {
      let game = startPuzzle(puzzle);
      const player = positionOf(playNext(puzzle, game)).turn;
      while (game.plies.length < puzzle.moves.length) game = playNext(puzzle, game);
      expect(judgeMove(puzzle, game), puzzle.id).toBe('solved');
      expect(game.plies.at(-1)?.move.color, puzzle.id).toBe(player);
    }
  });
});
