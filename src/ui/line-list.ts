import { lineToSan } from '../core/notation';
import { formatScore } from '../core/review';
import type { Position } from '../core/types';
import type { EngineLine } from '../engine/uci';
import { create, createButton, setText } from './dom';
import { numberMoves } from './text';

const PREVIEW_MOVES = 8;

/** Tries out moves in UCI notation on the analysis board. */
export type Explore = (moves: readonly string[]) => void;

interface Row {
  readonly element: HTMLElement;
  readonly score: HTMLElement;
  readonly buttons: readonly HTMLButtonElement[];
  position: Position | null;
  moves: readonly string[];
}

/**
 * Best lines of the engine. The elements are reused, because the lines change
 * several times a second and a replaced button would swallow the click.
 */
export class LineList {
  readonly element = create('ol', 'lines');
  readonly #explore: Explore;
  readonly #waiting = create('li', 'line-waiting', 'Stellung wird berechnet …');
  readonly #rows: Row[] = [];

  constructor(explore: Explore) {
    this.#explore = explore;
    this.element.setAttribute('aria-label', 'Beste Züge');
    this.element.append(this.#waiting);
  }

  render(position: Position, lines: readonly EngineLine[]): void {
    this.#waiting.hidden = lines.length > 0;
    while (this.#rows.length < lines.length) this.#addRow();
    this.#rows.forEach((row, index) => {
      const line = lines[index];
      row.element.hidden = !line;
      if (line) this.#fill(row, position, line);
    });
  }

  #addRow(): void {
    const buttons = Array.from({ length: PREVIEW_MOVES }, (_, index) =>
      createButton(
        '',
        () => {
          this.#explore(row.moves.slice(0, index + 1));
        },
        'line-move',
      ),
    );
    const score = create('strong', 'line-score');
    const element = create('li', 'line', score, create('span', 'line-moves', ...buttons));
    const row: Row = { element, score, buttons, position: null, moves: [] };
    this.#rows.push(row);
    this.element.append(element);
  }

  #fill(row: Row, position: Position, { score, moves }: EngineLine): void {
    setText(row.score, formatScore(score));
    const preview = moves.slice(0, PREVIEW_MOVES);
    if (row.position === position && row.moves.join() === preview.join()) return;

    row.position = position;
    row.moves = preview;
    const labels = numberMoves(position, lineToSan(position, preview));
    row.buttons.forEach((button, index) => {
      setText(button, labels[index] ?? '');
      button.hidden = index >= labels.length;
    });
  }
}
