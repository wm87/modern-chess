import type { Game } from '../core/game';
import { MIN_RATING, NEW_PROGRESS, PUZZLE_THEMES } from '../core/puzzles';
import type { Progress, Puzzle, PuzzleTheme, Verdict } from '../core/puzzles';
import type { Hint } from './state';

/** Difference between the wanted puzzle and the player's rating. */
export const DIFFICULTIES = { easier: -250, matched: 0, harder: 250 } as const;

export type Difficulty = keyof typeof DIFFICULTIES;

export interface PuzzleOptions {
  /** `null` mixes all themes. */
  readonly theme: PuzzleTheme | null;
  readonly difficulty: Difficulty;
}

export interface PuzzleState {
  /** The board is locked while watching, as moves are being played on it. */
  readonly phase: 'idle' | 'loading' | 'failed' | 'watch' | 'solve' | 'done';
  readonly puzzle: Puzzle | null;
  readonly game: Game | null;
  readonly feedback: Verdict | 'shown' | null;
  /** Both squares are the same as long as only the piece is given away. */
  readonly hint: Hint | null;
  /** Whether the result still counts. */
  readonly rated: boolean;
  /** Change of the rating through this puzzle. */
  readonly change: number | null;
  readonly progress: Progress;
  readonly options: PuzzleOptions;
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

function parseObject(text: string | null): Readonly<Record<string, unknown>> {
  try {
    const value: unknown = JSON.parse(text ?? '{}');
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export const savePuzzles = ({ progress, options }: PuzzleState): string =>
  JSON.stringify({ ...progress, ...options });

/** Falls back to the defaults for everything missing or damaged. */
export function readPuzzles(text: string | null): Pick<PuzzleState, 'progress' | 'options'> {
  const saved = parseObject(text);
  const count = (key: 'rating' | 'solved' | 'failed' | 'streak' | 'best'): number => {
    const value = saved[key];
    return isCount(value) ? value : NEW_PROGRESS[key];
  };
  const { seen, difficulty } = saved;
  return {
    progress: {
      rating: Math.max(MIN_RATING, count('rating')),
      solved: count('solved'),
      failed: count('failed'),
      streak: count('streak'),
      best: count('best'),
      seen: Array.isArray(seen) ? seen.filter((id) => typeof id === 'string') : [],
    },
    options: {
      theme: PUZZLE_THEMES.find((theme) => theme === saved.theme) ?? null,
      difficulty: difficulty === 'easier' || difficulty === 'harder' ? difficulty : 'matched',
    },
  };
}
