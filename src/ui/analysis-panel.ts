import { shownPosition } from '../app/state';
import type { State } from '../app/state';
import type { OpeningBook } from '../core/openings';
import { formatScore, winPercent } from '../core/review';
import type { Score } from '../core/review';
import type { EngineLine } from '../engine/uci';
import { create, setText } from './dom';
import { LineList } from './line-list';
import type { Explore } from './line-list';
import { ReferenceList } from './reference-list';

/** Evaluation of the position on display, if one is known. */
export function currentScore({ lines, review, ply, sideline }: State): Score | null {
  const reviewed = sideline ? undefined : review?.plies[ply - 1]?.score;
  return lines[0]?.score ?? reviewed ?? null;
}

/** Vertical bar showing who is ahead. */
export class ScoreBar {
  readonly element = create('div', 'score-bar');
  readonly #fill = create('div', 'score-fill');
  readonly #label = create('span', 'score-label');

  constructor() {
    this.element.setAttribute('role', 'img');
    this.element.append(this.#fill, this.#label);
  }

  render(state: State, flipped: boolean): void {
    const score = currentScore(state);
    this.element.classList.toggle('empty', !score);
    this.element.classList.toggle('flipped', flipped);
    this.#fill.style.height = `${score ? winPercent(score) : 50}%`;
    this.#label.textContent = score ? formatScore(score) : '';
    this.element.setAttribute(
      'aria-label',
      score ? `Bewertung ${formatScore(score)}` : 'Keine Bewertung',
    );
  }
}

function describeSearch(line: EngineLine | undefined): string {
  if (!line) return 'Stockfish 19';
  const { depth, speed } = line;
  if (speed === undefined) return `Stockfish 19 · Tiefe ${depth}`;
  const amount =
    speed >= 1_000_000
      ? `${(speed / 1_000_000).toFixed(1).replace('.', ',')} Mio.`
      : `${Math.round(speed / 1000)} Tsd.`;
  return `Stockfish 19 · Tiefe ${depth} · ${amount} Stellungen/s`;
}

/** Best lines of the engine, opening book and endgame tables. */
export class AnalysisPanel {
  readonly element = create('section', 'analysis');
  readonly #info = create('p', 'engine-info');
  readonly #lines: LineList;
  readonly #reference: ReferenceList;

  constructor(explore: Explore) {
    this.#lines = new LineList(explore);
    this.#reference = new ReferenceList(explore);
    this.element.setAttribute('aria-label', 'Analyse');
    this.element.append(this.#info, this.#lines.element, this.#reference.element);
  }

  render(state: State, book: OpeningBook): void {
    this.element.hidden = !state.analysing;
    if (!state.analysing) return;
    const position = shownPosition(state);
    setText(this.#info, describeSearch(state.lines[0]));
    this.#lines.render(position, state.lines);
    this.#reference.render(position, state.table, book);
  }
}
