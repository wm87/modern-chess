import type { App } from '../app/app';
import type { Setup, State } from '../app/state';
import type { Outcome } from '../core/game';
import { create, createButton, setText } from './dom';
import { COLOR_NAMES, describeOutcome, titleOf } from './text';

/** Parts of the state that change as soon as the player turns to something else. */
const CONTEXT = ['game', 'ply', 'sideline', 'analysing', 'progress'] as const;

function describeResult(outcome: Outcome, { opponent, color }: Setup): string {
  const { winner } = outcome;
  if (!winner) return describeOutcome(outcome);
  const side = COLOR_NAMES[winner];
  if (opponent === 'human') return `${side} hat gewonnen.`;
  return winner === color
    ? `Du hast mit ${side} gewonnen.`
    : `Der Computer hat mit ${side} gewonnen.`;
}

/** Announces the end of a game in the middle of the board. */
export class EndCard {
  readonly element = create('section', 'end-card');
  readonly #title = create('h2');
  readonly #text = create('p');

  constructor(app: App) {
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'Partieende');
    this.element.append(
      this.#title,
      this.#text,
      create(
        'div',
        'end-actions',
        createButton(
          'Noch einmal',
          () => {
            app.start({ ...app.state.setup });
          },
          'button primary',
        ),
        createButton('Partie auswerten', () => {
          // The computer may have won while the player was trying out other moves.
          if (app.state.sideline) app.toggleSideline();
          app.review();
        }),
        createButton('Brett ansehen', () => {
          this.hide();
        }),
      ),
    );
  }

  /** Games that were already over when they were loaded are not announced. */
  render(state: State, previous: State | null): void {
    if (!previous) return;
    const { game, setup } = state;
    if (game.outcome && !previous.game.outcome && setup === previous.setup) {
      setText(this.#title, titleOf(game.outcome));
      setText(this.#text, describeResult(game.outcome, setup));
      this.element.hidden = false;
    } else if (CONTEXT.some((key) => state[key] !== previous[key])) {
      this.hide();
    }
  }

  hide(): void {
    this.element.hidden = true;
  }
}
