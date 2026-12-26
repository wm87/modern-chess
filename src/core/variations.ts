import type { Game, Ply } from './game';
import { moveToUci } from './notation';

/** A line that leaves the game after the given number of half-moves. */
export interface Variation {
  readonly from: number;
  readonly plies: readonly Ply[];
}

/** Number of moves two lines have in common from their beginning. */
export function sharedLength(a: readonly Ply[], b: readonly Ply[]): number {
  const index = a.findIndex((ply, position) => {
    const other = b[position];
    return !other || moveToUci(ply.move) !== moveToUci(other.move);
  });
  return index < 0 ? a.length : index;
}

/** All moves of a variation, starting at the beginning of the game. */
export const pathOf = (game: Game, { from, plies }: Variation): Ply[] => [
  ...game.plies.slice(0, from),
  ...plies,
];

const contains = (outer: Variation, inner: Variation): boolean =>
  outer.from === inner.from && sharedLength(inner.plies, outer.plies) === inner.plies.length;

/**
 * Keeps a line, unless the game or another variation already contains it.
 * Shorter versions of the same line are replaced.
 */
export function addVariation(
  variations: readonly Variation[],
  game: Game,
  path: readonly Ply[],
): readonly Variation[] {
  const from = sharedLength(path, game.plies);
  if (from === path.length) return variations;
  const added: Variation = { from, plies: path.slice(from) };
  if (variations.some((variation) => contains(variation, added))) return variations;
  return [...variations.filter((variation) => !contains(added, variation)), added];
}

/** Attaches all variations to the game again after moves were played or taken back. */
export const rebaseVariations = (
  variations: readonly Variation[],
  before: Game,
  after: Game,
): readonly Variation[] =>
  variations.reduce<readonly Variation[]>(
    (kept, variation) => addVariation(kept, after, pathOf(before, variation)),
    [],
  );
