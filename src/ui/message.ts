import type { App } from '../app/app';
import { isEngineTurn, shownPosition } from '../app/state';
import type { State } from '../app/state';
import { isInCheck } from '../core/attacks';
import { positionOf } from '../core/game';
import { create, createButton, setText } from './dom';
import { COLOR_NAMES, describeOutcome, germanSan } from './text';

function describeTurn({ game, setup }: State): string {
  const position = positionOf(game);
  const check = isInCheck(position) ? 'Schach! ' : '';
  if (setup.opponent === 'human') return `${check}${COLOR_NAMES[position.turn]} ist am Zug`;
  return position.turn === setup.color ? `${check}Du bist am Zug` : 'Der Computer ist am Zug';
}

export function describeState(state: State): string {
  const { game, sideline } = state;
  if (sideline) {
    const { outcome } = sideline.game;
    const atEnd = sideline.ply === sideline.game.plies.length;
    const turn = `${COLOR_NAMES[shownPosition(state).turn]} ist am Zug`;
    return `Analysebrett · ${outcome && atEnd ? describeOutcome(outcome) : turn}`;
  }
  if (game.outcome) return describeOutcome(game.outcome);
  const last = game.plies.at(-1);
  const turn = describeTurn(state);
  return last ? `${germanSan(last.san)} · ${turn}` : turn;
}

/** Status of the game, which screen readers announce, plus warnings and notices. */
export class Message {
  readonly element = create('div', 'message');
  readonly #app: App;
  readonly #status = create('p', 'status');
  readonly #threat = create('p', 'threat');
  readonly #notice = create('div', 'notice');

  constructor(app: App) {
    this.#app = app;
    this.#status.setAttribute('role', 'status');
    this.#notice.setAttribute('role', 'alert');
    this.#threat.setAttribute('role', 'status');
    this.element.append(this.#status, this.#threat, this.#notice);
  }

  render(state: State, previous: State | null): void {
    setText(this.#status, describeState(state));
    const { warning, notice, threat } = state;
    setText(this.#threat, threat ? `Drohung: ${germanSan(threat.san)}` : '');
    if (warning === previous?.warning && notice === previous.notice) return;

    this.#notice.hidden = !warning && !notice;
    if (warning) {
      this.#notice.replaceChildren(
        create(
          'p',
          '',
          `${germanSan(warning.san)} ist ein grober Fehler. Besser wäre ${germanSan(warning.better)}.`,
        ),
        createButton(
          'Zurücknehmen',
          () => {
            this.#app.takeBack();
          },
          'button primary',
        ),
        createButton('Trotzdem spielen', () => {
          this.#app.keepMove();
        }),
      );
    } else if (notice) {
      this.#notice.replaceChildren(
        create('p', '', notice),
        createButton(isEngineTurn(state) ? 'Erneut versuchen' : 'Verstanden', () => {
          this.#app.dismissNotice();
        }),
      );
    } else {
      this.#notice.replaceChildren();
    }
  }
}
