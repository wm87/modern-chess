import { shown } from '../app/state';
import type { State } from '../app/state';
import { parseSquare } from '../core/squares';
import type { Arrow, ArrowKind } from './stage';

function toArrow(uci: string | undefined, kind: ArrowKind): Arrow[] {
  const from = parseSquare(uci?.slice(0, 2) ?? '');
  const to = parseSquare(uci?.slice(2, 4) ?? '');
  return from === null || to === null ? [] : [{ from, to, kind }];
}

/** Moves worth showing on the board, the most important one last. */
export function arrowsFor(state: State): Arrow[] {
  const { lines, hint, threat, review, sideline } = state;
  const [best, ...others] = lines.map(({ moves }) => moves[0]);
  const reviewed = sideline ? undefined : review?.plies[shown(state).ply]?.line[0];
  const arrows = [
    ...others.reverse().flatMap((uci) => toArrow(uci, 'alternative')),
    ...toArrow(best ?? reviewed, 'best'),
    ...(hint ? [{ from: hint.from, to: hint.to, kind: 'best' } as const] : []),
    ...(threat ? [{ from: threat.from, to: threat.to, kind: 'threat' } as const] : []),
  ];
  // Promotions to different pieces would otherwise lie on top of each other.
  return arrows.filter(
    ({ from, to }, index) =>
      !arrows.slice(index + 1).some((later) => later.from === from && later.to === to),
  );
}

export const isSameArrows = (a: readonly Arrow[], b: readonly Arrow[]): boolean =>
  a.length === b.length &&
  a.every(({ from, to, kind }, index) => {
    const other = b[index];
    return other?.from === from && other.to === to && other.kind === kind;
  });
