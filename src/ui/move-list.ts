import { shown } from '../app/state';
import type { State } from '../app/state';
import type { Review } from '../app/tasks';
import { positionOf } from '../core/game';
import type { Game } from '../core/game';
import { create, createButton } from './dom';
import { GRADE_GLYPHS, GRADE_NAMES, germanSan } from './text';

/** Moves of the game or of the side line. Clicking one shows the position after it. */
export class MoveList {
  readonly element = create('ol', 'moves');
  readonly #goTo: (ply: number) => void;
  #buttons: readonly HTMLButtonElement[] = [];
  #game: Game | null = null;
  #review: Review | null = null;

  constructor(goTo: (ply: number) => void) {
    this.#goTo = goTo;
    this.element.setAttribute('aria-label', 'Züge');
  }

  render(state: State): void {
    const { game, ply } = shown(state);
    const { sideline } = state;
    const review = sideline ? null : state.review;
    if (game !== this.#game || review !== this.#review) this.#build(game, review);
    this.#game = game;
    this.#review = review;

    this.#buttons.forEach((button, index) => {
      button.classList.toggle('explored', sideline !== null && index >= sideline.from);
      if (index === ply - 1) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    this.#reveal(this.#buttons[ply - 1]);
  }

  #build(game: Game, review: Review | null): void {
    const rows: HTMLElement[] = [];
    this.#buttons = game.plies.map(({ san, move }, index) => {
      if (move.color === 'w' || index === 0) {
        const number = create('span', 'move-number', `${positionOf(game, index).fullmoves}.`);
        const row = create('li', 'move-row', number);
        if (move.color === 'b') row.append(create('span', 'move-gap', '…'));
        rows.push(row);
      }
      const grade = review?.plies[index]?.grade;
      const label = germanSan(san) + (grade ? GRADE_GLYPHS[grade] : '');
      const button = createButton(
        label,
        () => {
          this.#goTo(index + 1);
        },
        'move',
      );
      if (grade) {
        button.dataset.grade = grade;
        button.title = GRADE_NAMES[grade];
      }
      rows.at(-1)?.append(button);
      return button;
    });
    this.element.replaceChildren(...rows);
  }

  /** Scrolls only the list, whereas scrollIntoView would move the whole page. */
  #reveal(button: HTMLElement | undefined): void {
    const list = this.element;
    const row = button?.parentElement;
    if (!row) {
      list.scrollTop = 0;
      return;
    }
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }
}
