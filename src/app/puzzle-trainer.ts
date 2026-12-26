import { playMove, positionOf } from '../core/game';
import type { Game } from '../core/game';
import { parseUci } from '../core/notation';
import {
  choosePuzzle,
  judgeMove,
  markSeen,
  playNext,
  recordPuzzle,
  startPuzzle,
} from '../core/puzzles';
import type { Puzzle } from '../core/puzzles';
import type { Move } from '../core/types';
import { DIFFICULTIES, readPuzzles, savePuzzles } from './puzzles';
import type { PuzzleOptions, PuzzleState } from './puzzles';

export interface PuzzleServices {
  readonly load: () => Promise<readonly Puzzle[]>;
  readonly save: (text: string) => void;
  readonly random: () => number;
  readonly pause: (ms: number) => Promise<void>;
}

type Listener = (state: PuzzleState, previous: PuzzleState) => void;

const FIRST_DELAY = 700;
const REPLY_DELAY = 450;
/** Time a move stays on the board before it is taken back or the next one follows. */
const LOOK_DELAY = 800;

/** Presents puzzles one after another and keeps track of the player's rating. */
export class PuzzleTrainer {
  readonly #services: PuzzleServices;
  readonly #listeners = new Set<Listener>();
  #puzzles: readonly Puzzle[] = [];
  #state: PuzzleState;
  /** Changes as soon as a planned move becomes obsolete. */
  #task = 0;

  constructor(services: PuzzleServices, saved: string | null) {
    this.#services = services;
    this.#state = {
      phase: 'idle',
      puzzle: null,
      game: null,
      feedback: null,
      hint: null,
      rated: true,
      change: null,
      ...readPuzzles(saved),
    };
  }

  get state(): PuzzleState {
    return this.#state;
  }

  subscribe(listener: Listener): void {
    this.#listeners.add(listener);
  }

  /** Loads the puzzles when they are needed for the first time. */
  async open(): Promise<void> {
    const { phase } = this.#state;
    if (phase !== 'idle' && phase !== 'failed') return;
    this.#update({ phase: 'loading' });
    try {
      this.#puzzles = await this.#services.load();
      this.next();
    } catch {
      this.#update({ phase: 'failed' });
    }
  }

  next(): void {
    const { options, progress } = this.#state;
    const { theme, difficulty } = options;
    const wanted = { theme, rating: progress.rating + DIFFICULTIES[difficulty] };
    const puzzle = choosePuzzle(this.#puzzles, wanted, progress.seen, this.#services.random);
    if (!puzzle) throw new Error('Es gibt keine passende Aufgabe.');
    this.#update({ progress: markSeen(progress, puzzle) });
    this.#begin(puzzle, true);
  }

  /** Starts the same puzzle again, which no longer counts. */
  repeat(): void {
    const { puzzle } = this.#state;
    if (puzzle) this.#begin(puzzle, false);
  }

  configure(options: PuzzleOptions): void {
    this.#update({ options });
    if (this.#state.puzzle) this.next();
  }

  play(move: Move): void {
    const { phase, puzzle, game } = this.#state;
    if (phase !== 'solve' || !puzzle || !game) return;
    const after = playMove(game, move);
    const feedback = judgeMove(puzzle, after);
    const phaseAfter = feedback === 'solved' ? 'done' : 'watch';
    this.#update({ game: after, feedback, hint: null, phase: phaseAfter });
    if (feedback === 'right') {
      this.#playNext(puzzle, after, REPLY_DELAY);
      return;
    }
    this.#record(puzzle, feedback === 'solved');
    if (feedback === 'wrong') {
      this.#later(LOOK_DELAY, () => {
        this.#update({ game, phase: 'solve' });
      });
    }
  }

  /** Gives away the piece first and its move when asked again. The puzzle no longer counts. */
  requestHint(): void {
    const { phase, puzzle, game, hint } = this.#state;
    if (phase !== 'solve' || !puzzle || !game) return;
    const move = parseUci(positionOf(game), puzzle.moves[game.plies.length] ?? '');
    if (!move) return;
    const { from, to } = move;
    this.#update({ hint: { from, to: hint ? to : from }, rated: false });
  }

  /** Gives up and plays the rest of the solution. */
  showSolution(): void {
    const { phase, puzzle, game } = this.#state;
    if (phase !== 'solve' || !puzzle || !game) return;
    this.#record(puzzle, false);
    this.#update({ phase: 'watch', feedback: 'shown', hint: null });
    this.#playNext(puzzle, game, LOOK_DELAY);
  }

  #begin(puzzle: Puzzle, rated: boolean): void {
    const game = startPuzzle(puzzle);
    const fresh = { feedback: null, hint: null, change: null } as const;
    this.#update({ ...fresh, puzzle, game, rated, phase: 'watch' });
    this.#playNext(puzzle, game, FIRST_DELAY);
  }

  /** Plays the opponent's move, or all remaining moves if the solution is shown. */
  #playNext(puzzle: Puzzle, game: Game, delay: number): void {
    this.#later(delay, () => {
      const after = playNext(puzzle, game);
      const showing = this.#state.feedback === 'shown';
      const finished = after.plies.length === puzzle.moves.length;
      this.#update({ game: after, phase: finished ? 'done' : showing ? 'watch' : 'solve' });
      if (showing && !finished) this.#playNext(puzzle, after, LOOK_DELAY);
    });
  }

  #later(delay: number, action: () => void): void {
    this.#task += 1;
    const id = this.#task;
    void this.#services.pause(delay).then(() => {
      if (this.#task === id) action();
    });
  }

  /** Only the first result of a puzzle counts. */
  #record(puzzle: Puzzle, success: boolean): void {
    const { rated, progress: before } = this.#state;
    if (!rated) return;
    const progress = recordPuzzle(before, puzzle, success);
    this.#update({ progress, change: progress.rating - before.rating, rated: false });
  }

  #update(change: Partial<PuzzleState>): void {
    const previous = this.#state;
    this.#state = { ...previous, ...change };
    const { progress, options } = this.#state;
    if (progress !== previous.progress || options !== previous.options) {
      this.#services.save(savePuzzles(this.#state));
    }
    for (const listener of this.#listeners) listener(this.#state, previous);
  }
}
