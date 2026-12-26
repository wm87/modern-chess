import { shownPosition } from '../app/state';
import type { State } from '../app/state';
import { formatTime, timeLeft } from '../core/clock';
import { positionOf } from '../core/game';
import { materialLead } from '../core/material';
import { opposite } from '../core/types';
import type { Color } from '../core/types';
import { LEVELS } from '../engine/levels';
import { create, setText } from './dom';
import { COLOR_NAMES, PIECE_NAMES } from './text';

const LOW_TIME = 20_000;

export function playerName({ setup }: State, color: Color): string {
  if (setup.opponent === 'human') return COLOR_NAMES[color];
  return color === setup.color ? 'Du' : `Computer (${LEVELS[setup.level]?.name ?? ''})`;
}

/** Name, material lead and clock of one side. */
export class PlayerBar {
  readonly element = create('div', 'player');
  readonly #name = create('span', 'player-name');
  readonly #thinking = create('span', 'player-thinking', 'denkt nach …');
  readonly #material = create('span', 'player-material');
  readonly #clock = create('span', 'player-clock');
  #color: Color = 'w';

  constructor() {
    this.#clock.setAttribute('role', 'timer');
    this.element.append(this.#name, this.#thinking, this.#material, this.#clock);
  }

  render(state: State, color: Color, now: number): void {
    this.#color = color;
    const { game, setup, thinking } = state;
    const position = positionOf(game);
    this.element.dataset.color = color;
    this.element.classList.toggle('active', !game.outcome && position.turn === color);
    setText(this.#name, playerName(state, color));
    this.#thinking.hidden = !(thinking && setup.opponent === 'computer' && color !== setup.color);

    const { pieces, points } = materialLead(shownPosition(state).board, color);
    this.#material.replaceChildren(
      ...pieces.map((type) => {
        const image = create('img');
        image.src = `${import.meta.env.BASE_URL}pieces/${opposite(color)}${type.toUpperCase()}.svg`;
        image.alt = PIECE_NAMES[type];
        return image;
      }),
      ...(points > 0 ? [`+${points}`] : []),
    );
    this.tick(state, now);
  }

  tick({ clock }: State, now: number): void {
    this.#clock.hidden = !clock;
    if (!clock) return;
    const left = timeLeft(clock, this.#color, now);
    setText(this.#clock, formatTime(left));
    this.#clock.classList.toggle('low', left < LOW_TIME);
  }
}
