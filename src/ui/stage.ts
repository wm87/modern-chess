import type { Hint } from '../app/state';
import { fileOf, rankOf, squareAt } from '../core/squares';
import type { Board, Move, Piece, Position, Square } from '../core/types';

/** Everything a board needs to know in order to draw itself. */
export interface BoardView {
  readonly position: Position;
  /** Whether Black sits at the bottom. */
  readonly flipped: boolean;
  readonly selected: Square | null;
  readonly targets: ReadonlySet<Square>;
  readonly movable: ReadonlySet<Square>;
  readonly lastMove: Move | null;
  /** Square of a king in check. */
  readonly check: Square | null;
  readonly hint: Hint | null;
  /** The most important arrow comes last, so that it is drawn on top. */
  readonly arrows: readonly Arrow[];
}

export type ArrowKind = 'best' | 'alternative' | 'threat';

export interface Arrow {
  readonly from: Square;
  readonly to: Square;
  readonly kind: ArrowKind;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

const ARROW_WIDTHS: Readonly<Record<ArrowKind, number>> = {
  best: 0.2,
  alternative: 0.12,
  threat: 0.2,
};

/** Outline of an arrow between the centers of two squares, each one unit wide. */
export function arrowOutline(start: Point, end: Point, kind: ArrowKind): Point[] {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const x = (end.x - start.x) / length;
  const y = (end.y - start.y) / length;
  const at = (distance: number, side: number): Point => ({
    x: start.x + x * distance - y * side,
    y: start.y + y * distance + x * side,
  });
  const half = ARROW_WIDTHS[kind] / 2;
  const head = half * 2.4;
  const tail = 0.3;
  const neck = length - 0.4;
  return [
    at(tail, -half),
    at(neck, -half),
    at(neck, -head),
    at(length - 0.05, 0),
    at(neck, head),
    at(neck, half),
    at(tail, half),
  ];
}

export interface StageEvents {
  /** A square was clicked, tapped or chosen with the keyboard. */
  pick(square: Square): void;
  /** A piece was picked up in order to drag it. */
  grab(square: Square): void;
  drop(from: Square, to: Square): void;
}

/** Implemented by the flat board and by the 3D scene. */
export interface Stage {
  readonly element: HTMLElement;
  render(view: BoardView): void;
}

export interface Cell {
  readonly column: number;
  readonly row: number;
}

/** Where a square appears on screen, counted from the top left. */
export const cellOf = (square: Square, flipped: boolean): Cell => ({
  column: flipped ? 7 - fileOf(square) : fileOf(square),
  row: flipped ? rankOf(square) : 7 - rankOf(square),
});

export function squareInCell({ column, row }: Cell, flipped: boolean): Square | null {
  if (column < 0 || column > 7 || row < 0 || row > 7) return null;
  return flipped ? squareAt(7 - column, row) : squareAt(column, 7 - row);
}

export interface BoardDiff {
  readonly moved: readonly { readonly from: Square; readonly to: Square }[];
  readonly removed: readonly Square[];
  readonly added: readonly Square[];
}

const isSame = (a: Piece | null | undefined, b: Piece): boolean =>
  a?.color === b.color && a.type === b.type;

/**
 * Finds out which pieces travelled between two boards. Works for any two
 * positions, so browsing and taking back are animated as well.
 */
export function diffBoards(before: Board, after: Board): BoardDiff {
  const removed: Square[] = [];
  before.forEach((piece, square) => {
    if (piece && !isSame(after[square], piece)) removed.push(square);
  });

  const moved: { from: Square; to: Square }[] = [];
  const added: Square[] = [];
  after.forEach((piece, to) => {
    if (!piece || isSame(before[to], piece)) return;
    const index = removed.findIndex((from) => isSame(before[from], piece));
    const [from] = index < 0 ? [] : removed.splice(index, 1);
    if (from === undefined) added.push(to);
    else moved.push({ from, to });
  });
  return { moved, removed, added };
}
