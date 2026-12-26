import type { Color } from './types';

/** Engine score from White's point of view. */
export type Score =
  | { readonly kind: 'cp'; readonly value: number }
  /** Moves until mate, negative if Black mates. Zero needs the winner. */
  | { readonly kind: 'mate'; readonly value: number; readonly winner: Color };

export type Grade = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/**
 * Expected score of White in percent. The curve was fitted by Lichess to real
 * games: https://lichess.org/page/accuracy
 */
export function winPercent(score: Score): number {
  if (score.kind === 'mate') return score.winner === 'w' ? 100 : 0;
  return 100 / (1 + Math.exp(-0.00368208 * score.value));
}

/** Expected score of one side in percent. */
export const chancesOf = (score: Score, color: Color): number =>
  color === 'w' ? winPercent(score) : 100 - winPercent(score);

/** Percentage points the player gave away with a move. */
export function winLoss(before: Score, after: Score, color: Color): number {
  const change = winPercent(before) - winPercent(after);
  return Math.max(0, color === 'w' ? change : -change);
}

export function gradeMove(loss: number, playedBest: boolean): Grade {
  if (playedBest) return 'best';
  if (loss >= 15) return 'blunder';
  if (loss >= 10) return 'mistake';
  if (loss >= 5) return 'inaccuracy';
  return 'good';
}

/** Accuracy of a single move from 0 to 100, using the published Lichess formula. */
export const moveAccuracy = (loss: number): number =>
  Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

/** Plain average over all moves of a player, or `null` without any moves. */
export function averageAccuracy(losses: readonly number[]): number | null {
  if (losses.length === 0) return null;
  return losses.reduce((sum, loss) => sum + moveAccuracy(loss), 0) / losses.length;
}

export function formatScore(score: Score): string {
  if (score.kind === 'mate') {
    if (score.value === 0) return 'Matt';
    return `${score.winner === 'w' ? '' : '-'}M${Math.abs(score.value)}`;
  }
  const pawns = (Math.abs(score.value) / 100).toFixed(1).replace('.', ',');
  if (pawns === '0,0') return pawns;
  return `${score.value > 0 ? '+' : '-'}${pawns}`;
}
