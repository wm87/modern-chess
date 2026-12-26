import { moveToSan, parseUci } from '../core/notation';
import { continuations } from '../core/openings';
import type { OpeningBook } from '../core/openings';
import { opposite } from '../core/types';
import type { Position } from '../core/types';
import type { TableResult, Verdict } from '../engine/tablebase';
import { create, createButton } from './dom';
import type { Explore } from './line-list';
import { COLOR_NAMES, germanSan } from './text';

const MAX_MOVES = 6;

const VERDICTS: Readonly<Record<Verdict, string>> = {
  win: 'gewinnt',
  draw: 'Remis',
  loss: 'verliert',
  unknown: 'unbekannt',
};

function describeTable(position: Position, { verdict, mateIn }: TableResult): string {
  if (verdict === 'unknown') return 'Endspieldatenbank: Ergebnis unbekannt';
  if (verdict === 'draw') return 'Endspieldatenbank: Remis bei bestem Spiel';
  const winner = verdict === 'win' ? position.turn : opposite(position.turn);
  const mate = mateIn === null ? '' : `, Matt in ${mateIn}`;
  return `Endspieldatenbank: ${COLOR_NAMES[winner]} gewinnt${mate}`;
}

/** Known moves from the opening book and the endgame tables. */
export class ReferenceList {
  readonly element = create('div', 'reference');
  readonly #explore: Explore;
  #position: Position | null = null;
  #table: TableResult | 'failed' | null = null;
  #book: OpeningBook | null = null;

  constructor(explore: Explore) {
    this.#explore = explore;
  }

  render(position: Position, table: TableResult | 'failed' | null, book: OpeningBook): void {
    if (position === this.#position && table === this.#table && book === this.#book) return;
    this.#position = position;
    this.#table = table;
    this.#book = book;
    this.element.replaceChildren(
      ...this.#bookSection(position, book),
      ...(table ? this.#tableSection(position, table) : []),
    );
  }

  #bookSection(position: Position, book: OpeningBook): Node[] {
    const known = continuations(book, position).slice(0, MAX_MOVES);
    if (known.length === 0) return [];
    const rows = known.map(({ uci, san, opening, variations }) =>
      this.#row(
        uci,
        san,
        opening?.name ?? '',
        variations === 1 ? '1 Variante' : `${variations} Varianten`,
      ),
    );
    return [create('h3', '', 'Eröffnungsbuch'), create('ul', 'reference-moves', ...rows)];
  }

  #tableSection(position: Position, table: TableResult | 'failed'): Node[] {
    if (table === 'failed') return [create('p', 'note', 'Endspieldatenbank nicht erreichbar.')];
    const rows = table.moves.slice(0, MAX_MOVES).flatMap(({ uci, verdict }) => {
      const move = parseUci(position, uci);
      return move ? [this.#row(uci, moveToSan(position, move), VERDICTS[verdict], '')] : [];
    });
    return [
      create('h3', 'table-verdict', describeTable(position, table)),
      create('ul', 'reference-moves', ...rows),
    ];
  }

  #row(uci: string, san: string, name: string, count: string): HTMLElement {
    const button = createButton(
      germanSan(san),
      () => {
        this.#explore([uci]);
      },
      'line-move',
    );
    return create('li', '', button, create('span', '', name), create('span', 'note', count));
  }
}
