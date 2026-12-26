import type { Move, Square } from '../core/types';
import type { BoardView, StageEvents } from './stage';

/** Turns clicks and drags into moves. Shared by the flat and the 3D board. */
export class Selection implements StageEvents {
  readonly #play: (moves: readonly Move[]) => void;
  readonly #changed: () => void;
  #legal: readonly Move[] = [];
  #selected: Square | null = null;

  /**
   * @param play Receives more than one move if a pawn promotes and the player
   *   still has to choose a piece.
   */
  constructor(play: (moves: readonly Move[]) => void, changed: () => void) {
    this.#play = play;
    this.#changed = changed;
  }

  get view(): Pick<BoardView, 'selected' | 'targets' | 'movable'> {
    const targets = this.#legal.filter(({ from }) => from === this.#selected);
    return {
      selected: this.#selected,
      targets: new Set(targets.map(({ to }) => to)),
      movable: new Set(this.#legal.map(({ from }) => from)),
    };
  }

  /** An empty list locks the board. */
  setLegal(legal: readonly Move[]): void {
    if (legal === this.#legal) return;
    this.#legal = legal;
    this.#selected = null;
  }

  pick(square: Square): void {
    if (this.#selected !== null && this.view.targets.has(square)) {
      this.drop(this.#selected, square);
      return;
    }
    const selectable = square !== this.#selected && this.view.movable.has(square);
    this.#select(selectable ? square : null);
  }

  grab(square: Square): void {
    if (this.view.movable.has(square)) this.#select(square);
  }

  drop(from: Square, to: Square): void {
    const moves = this.#legal.filter((move) => move.from === from && move.to === to);
    if (moves.length === 0) return;
    this.#select(null);
    this.#play(moves);
  }

  clear(): void {
    this.#select(null);
  }

  #select(square: Square | null): void {
    if (square === this.#selected) return;
    this.#selected = square;
    this.#changed();
  }
}
