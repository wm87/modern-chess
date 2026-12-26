import { fileName, isLightSquare, rankName, squareName } from '../core/squares';
import type { Piece, Square } from '../core/types';
import { createSvg } from './dom';
import { arrowOutline, cellOf, diffBoards, squareInCell } from './stage';
import type { BoardView, Cell, Point, Stage, StageEvents } from './stage';
import { describePiece } from './text';

/** Pixels a pointer has to travel before a click becomes a drag. */
const DRAG_THRESHOLD = 5;
const FIRST_FOCUS: Square = 12;

const ARROWS: Readonly<Record<string, Cell>> = {
  ArrowUp: { column: 0, row: -1 },
  ArrowDown: { column: 0, row: 1 },
  ArrowLeft: { column: -1, row: 0 },
  ArrowRight: { column: 1, row: 0 },
};

interface Drag {
  readonly from: Square;
  readonly x: number;
  readonly y: number;
  active: boolean;
}

const place = (piece: HTMLElement, { column, row }: Cell, x = 0, y = 0): void => {
  piece.style.transform = `translate(calc(${column * 100}% + ${x}px), calc(${row * 100}% + ${y}px))`;
};

function createPiece({ color, type }: Piece): HTMLImageElement {
  const image = document.createElement('img');
  image.className = 'piece';
  image.src = `${import.meta.env.BASE_URL}pieces/${color}${type.toUpperCase()}.svg`;
  image.alt = '';
  image.draggable = false;
  return image;
}

/** Flat board made of buttons, usable with mouse, touch, keyboard and screen reader. */
export class HtmlBoard implements Stage {
  readonly element = document.createElement('div');
  readonly #events: StageEvents;
  readonly #layer = document.createElement('div');
  readonly #arrows = createSvg('svg', {
    viewBox: '0 0 8 8',
    class: 'arrows',
    'aria-hidden': 'true',
  });
  readonly #buttons: readonly HTMLButtonElement[];
  readonly #pieces = new Map<Square, HTMLElement>();
  #view: BoardView | null = null;
  #drag: Drag | null = null;
  #ignoreClick = false;

  constructor(events: StageEvents) {
    this.#events = events;
    this.#layer.className = 'pieces';
    this.#buttons = Array.from({ length: 64 }, (_, square) => this.#createButton(square));

    const { element } = this;
    element.className = 'board';
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', 'Schachbrett');
    element.append(...this.#buttons, this.#layer, this.#arrows);
    element.addEventListener('pointerdown', (event) => {
      this.#startDrag(event);
    });
    element.addEventListener('pointermove', (event) => {
      this.#moveDrag(event);
    });
    element.addEventListener('pointerup', (event) => {
      this.#endDrag(this.#squareAt(event));
    });
    element.addEventListener('pointercancel', () => {
      this.#endDrag(null);
    });
  }

  render(view: BoardView): void {
    this.#movePieces(view);
    this.#view = view;
    if (this.#drag && !view.movable.has(this.#drag.from)) this.#endDrag(null);

    for (const [square, piece] of this.#pieces) {
      const dragged = this.#drag?.active === true && this.#drag.from === square;
      if (!dragged) place(piece, cellOf(square, view.flipped));
    }
    this.#buttons.forEach((button, square) => {
      this.#renderSquare(button, square, view);
    });
    this.#renderArrows(view);
  }

  #createButton(square: Square): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.square = squareName(square);
    button.classList.add('square', isLightSquare(square) ? 'light' : 'dark');
    button.tabIndex = square === FIRST_FOCUS ? 0 : -1;
    button.addEventListener('click', () => {
      if (!this.#ignoreClick) this.#events.pick(square);
    });
    button.addEventListener('focus', () => {
      for (const other of this.#buttons) other.tabIndex = other === button ? 0 : -1;
    });
    button.addEventListener('keydown', (event) => {
      const step = ARROWS[event.key];
      if (!step || !this.#view) return;
      event.preventDefault();
      event.stopPropagation();
      const { flipped } = this.#view;
      const { column, row } = cellOf(square, flipped);
      const next = squareInCell({ column: column + step.column, row: row + step.row }, flipped);
      if (next !== null) this.#buttons[next]?.focus();
    });
    return button;
  }

  #movePieces({ position: { board } }: BoardView): void {
    const { moved, removed, added } = diffBoards(this.#view?.position.board ?? [], board);
    const travelling = moved.map(({ from, to }) => ({ to, piece: this.#pieces.get(from) }));
    for (const square of removed) this.#pieces.get(square)?.remove();
    for (const square of [...removed, ...moved.map(({ from }) => from)]) {
      this.#pieces.delete(square);
    }
    for (const { to, piece } of travelling) {
      if (piece) this.#pieces.set(to, piece);
    }
    for (const square of added) {
      const piece = board[square];
      if (!piece) continue;
      const image = createPiece(piece);
      this.#pieces.set(square, image);
      this.#layer.append(image);
    }
  }

  #renderArrows({ arrows, flipped }: BoardView): void {
    const centerOf = (square: Square): Point => {
      const { column, row } = cellOf(square, flipped);
      return { x: column + 0.5, y: row + 0.5 };
    };
    this.#arrows.replaceChildren(
      ...arrows.map(({ from, to, kind }) => {
        const outline = arrowOutline(centerOf(from), centerOf(to), kind);
        const points = outline.map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
        const move = `${squareName(from)}${squareName(to)}`;
        return createSvg('polygon', { points, 'data-kind': kind, 'data-move': move });
      }),
    );
  }

  #renderSquare(button: HTMLButtonElement, square: Square, view: BoardView): void {
    const { position, flipped, selected, targets, movable, lastMove, check, hint } = view;
    const { column, row } = cellOf(square, flipped);
    const piece = position.board[square];
    const isTarget = targets.has(square);

    button.style.gridArea = `${row + 1} / ${column + 1}`;
    button.dataset.file = row === 7 ? fileName(square) : '';
    button.dataset.rank = column === 0 ? rankName(square) : '';
    button.classList.toggle('selected', square === selected);
    button.classList.toggle('movable', movable.has(square));
    button.classList.toggle('target', isTarget);
    button.classList.toggle('occupied', Boolean(piece));
    button.classList.toggle('last', square === lastMove?.from || square === lastMove?.to);
    button.classList.toggle('check', square === check);
    button.classList.toggle('hint', square === hint?.from || square === hint?.to);

    const label = [
      squareName(square),
      piece ? describePiece(piece) : 'leer',
      ...(square === selected ? ['ausgewählt'] : []),
      ...(isTarget ? ['mögliches Ziel'] : []),
      ...(square === check ? ['im Schach'] : []),
    ].join(', ');
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
  }

  #squareAt({ clientX, clientY }: PointerEvent): Square | null {
    const { left, top, width, height } = this.element.getBoundingClientRect();
    const column = Math.floor(((clientX - left) / width) * 8);
    const row = Math.floor(((clientY - top) / height) * 8);
    return squareInCell({ column, row }, this.#view?.flipped ?? false);
  }

  #startDrag(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) return;
    const from = this.#squareAt(event);
    if (from === null || !this.#view?.movable.has(from)) return;
    this.#drag = { from, x: event.clientX, y: event.clientY, active: false };
  }

  #moveDrag(event: PointerEvent): void {
    const drag = this.#drag;
    const piece = drag && this.#pieces.get(drag.from);
    if (!drag || !piece || !this.#view) return;

    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    if (!drag.active) {
      if (Math.hypot(x, y) < DRAG_THRESHOLD) return;
      drag.active = true;
      this.element.setPointerCapture(event.pointerId);
      piece.classList.add('dragging');
      this.#events.grab(drag.from);
    }
    place(piece, cellOf(drag.from, this.#view.flipped), x, y);
  }

  #endDrag(target: Square | null): void {
    const drag = this.#drag;
    this.#drag = null;
    if (!drag?.active || !this.#view) return;

    const piece = this.#pieces.get(drag.from);
    if (piece) {
      piece.classList.remove('dragging');
      place(piece, cellOf(drag.from, this.#view.flipped));
    }
    // The browser reports a click right after the drag, which must not count.
    this.#ignoreClick = true;
    setTimeout(() => {
      this.#ignoreClick = false;
    }, 0);
    if (target !== null) this.#events.drop(drag.from, target);
  }
}
