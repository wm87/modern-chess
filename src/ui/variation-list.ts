import type { App } from '../app/app';
import type { State } from '../app/state';
import { positionOf } from '../core/game';
import { create, createButton } from './dom';
import { numberMoves } from './text';

/** Lines the player tried out, ready to be opened again or deleted. */
export class VariationList {
  readonly element = create('section', 'variations');
  readonly #app: App;
  readonly #list = create('ul');

  constructor(app: App) {
    this.#app = app;
    this.element.setAttribute('aria-label', 'Eigene Varianten');
    this.element.append(create('h3', '', 'Eigene Varianten'), this.#list);
  }

  render({ game, variations }: State, previous: State | null): void {
    if (variations === previous?.variations && game === previous.game) return;
    this.element.hidden = variations.length === 0;
    this.#list.replaceChildren(
      ...variations.map((variation) => {
        const sans = variation.plies.map(({ san }) => san);
        const label = numberMoves(positionOf(game, variation.from), sans).join(' ');
        const open = createButton(
          label,
          () => {
            this.#app.openVariation(variation);
          },
          'line-move variation',
        );
        open.title = label;
        const remove = createButton(
          '✕',
          () => {
            this.#app.removeVariation(variation);
          },
          'line-move',
        );
        remove.setAttribute('aria-label', `Variante ${label} löschen`);
        return create('li', '', open, remove);
      }),
    );
  }
}
