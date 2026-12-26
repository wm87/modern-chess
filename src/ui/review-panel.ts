import type { State } from '../app/state';
import type { Review } from '../app/tasks';
import { positionOf } from '../core/game';
import { lineToSan } from '../core/notation';
import { winPercent } from '../core/review';
import type { Grade } from '../core/review';
import type { Color } from '../core/types';
import { create, createButton, createSvg } from './dom';
import { COLOR_NAMES, GRADE_NAMES, germanSan, numberMoves } from './text';

const COUNTED: readonly Grade[] = ['inaccuracy', 'mistake', 'blunder'];
const PREVIEW_MOVES = 8;

export interface ReviewEvents {
  goTo(ply: number): void;
  /** Tries out moves on the analysis board, starting after the given half-move. */
  exploreFrom(ply: number, moves: readonly string[]): void;
}

/** Accuracy of both sides, course of the game and a comment on the current move. */
export class ReviewPanel {
  readonly element = create('div', 'review');
  readonly #events: ReviewEvents;

  constructor(events: ReviewEvents) {
    this.#events = events;
  }

  render(state: State): void {
    const { review, progress, sideline } = state;
    if (progress !== null) {
      const bar = create('progress');
      bar.value = progress;
      const percent = Math.round(progress * 100);
      this.element.replaceChildren(`Partie wird ausgewertet … ${percent} %`, bar);
    } else if (review && !sideline) {
      this.element.replaceChildren(
        this.#createSummary(state, review),
        this.#createGraph(review, state.ply),
        this.#createComment(state, review),
      );
    } else {
      this.element.replaceChildren();
    }
  }

  #createSummary({ game }: State, { plies, accuracy }: Review): HTMLElement {
    const sides = (['w', 'b'] as const).map((color: Color) => {
      const own = plies.filter((_, index) => game.plies[index]?.move.color === color);
      const counts = COUNTED.map((grade) => {
        const count = own.filter((entry) => entry.grade === grade).length;
        return create('li', '', `${GRADE_NAMES[grade]}: ${count}`);
      });
      const value = accuracy[color];
      const text = value === null ? '–' : `${value.toFixed(1).replace('.', ',')} %`;
      return create(
        'div',
        'review-side',
        create('span', '', COLOR_NAMES[color]),
        create('strong', '', text),
        create('ul', '', ...counts),
      );
    });
    return create('div', 'review-sides', ...sides);
  }

  #createComment({ game, ply }: State, { plies }: Review): HTMLElement {
    const entry = plies[ply - 1];
    const san = game.plies[ply - 1]?.san;
    if (!entry || san === undefined) return create('p', 'review-comment', 'Ausgangsstellung');

    const comment = create(
      'div',
      'review-comment',
      `${germanSan(san)}: ${GRADE_NAMES[entry.grade]}`,
    );
    if (entry.best === null || entry.best === san) return comment;
    const start = positionOf(game, ply - 1);
    const line = entry.line.slice(0, PREVIEW_MOVES);
    const buttons = numberMoves(start, lineToSan(start, line)).map((label, index) =>
      createButton(
        label,
        () => {
          this.#events.exploreFrom(ply - 1, line.slice(0, index + 1));
        },
        'line-move',
      ),
    );
    comment.append(create('div', 'review-line', 'Besser: ', ...buttons));
    return comment;
  }

  /** Winning chances over the course of the game. */
  #createGraph({ plies }: Review, ply: number): SVGSVGElement {
    const values = [50, ...plies.map(({ score }) => winPercent(score))];
    const step = 100 / Math.max(1, values.length - 1);
    const points = values.map((value, index) => `${index * step},${100 - value}`).join(' ');
    const x = String(ply * step);
    const graph = createSvg(
      'svg',
      { viewBox: '0 0 100 100', preserveAspectRatio: 'none', class: 'graph', role: 'img' },
      createSvg('polygon', { points: `0,100 ${points} 100,100` }),
      createSvg('line', { x1: '0', y1: '50', x2: '100', y2: '50', class: 'graph-middle' }),
      createSvg('line', { x1: x, y1: '0', x2: x, y2: '100', class: 'graph-cursor' }),
    );
    graph.setAttribute('aria-label', 'Verlauf der Gewinnchancen von Weiß');
    graph.addEventListener('click', ({ clientX }) => {
      const { left, width } = graph.getBoundingClientRect();
      this.#events.goTo(Math.round(((clientX - left) / width) * plies.length));
    });
    return graph;
  }
}
