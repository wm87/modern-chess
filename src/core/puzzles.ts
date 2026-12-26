import { parseFen } from './fen';
import { newGame, playMove, positionOf } from './game';
import type { Game } from './game';
import { moveToUci, parseUci } from './notation';

/** Themes to choose from, named as in the Lichess database. */
export const PUZZLE_THEMES = [
  'mateIn1',
  'mateIn2',
  'mateIn3',
  'mateIn4',
  'fork',
  'pin',
  'skewer',
  'discoveredAttack',
  'hangingPiece',
  'trappedPiece',
  'deflection',
  'attraction',
  'sacrifice',
  'intermezzo',
  'quietMove',
  'defensiveMove',
  'zugzwang',
  'backRankMate',
  'smotheredMate',
  'advancedPawn',
  'promotion',
  'opening',
  'endgame',
] as const;

export type PuzzleTheme = (typeof PUZZLE_THEMES)[number];

export interface Puzzle {
  readonly id: string;
  /** Position before the opponent's move that creates the task. */
  readonly fen: string;
  /** Moves in UCI notation, beginning with the opponent's. */
  readonly moves: readonly string[];
  readonly rating: number;
  readonly themes: readonly PuzzleTheme[];
}

export type Verdict = 'wrong' | 'right' | 'solved';

export interface Progress {
  readonly rating: number;
  readonly solved: number;
  readonly failed: number;
  /** Puzzles solved in a row. */
  readonly streak: number;
  readonly best: number;
  /** Puzzles already shown, the latest one last. */
  readonly seen: readonly string[];
}

export const NEW_PROGRESS: Progress = {
  rating: 1200,
  solved: 0,
  failed: 0,
  streak: 0,
  best: 0,
  seen: [],
};

export const MIN_RATING = 400;
/** Puzzles closest to the wanted rating among which chance decides. */
const CHOICES = 30;
const SEEN_LIMIT = 5000;

/** One puzzle per line, with the fields separated by tabs. */
export function parsePuzzles(text: string): Puzzle[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const [id, fen, moves, rating, names = ''] = line.split('\t');
    if (!id || !fen || !moves || !rating) return [];
    const listed = names.split(' ');
    const themes = PUZZLE_THEMES.filter((theme) => listed.includes(theme));
    return [{ id, fen, moves: moves.split(' '), rating: Number(rating), themes }];
  });
}

export const startPuzzle = ({ fen }: Puzzle): Game => newGame(parseFen(fen));

/** Plays the next move of the solution. */
export function playNext({ id, moves }: Puzzle, game: Game): Game {
  const move = parseUci(positionOf(game), moves[game.plies.length] ?? '');
  if (!move) throw new Error(`Die Aufgabe ${id} enthält einen ungültigen Zug.`);
  return playMove(game, move);
}

/** Judges the latest move. Several mates may be possible, all other solutions are unique. */
export function judgeMove({ moves }: Puzzle, { plies, outcome }: Game): Verdict {
  if (outcome?.reason === 'checkmate') return 'solved';
  const last = plies.at(-1);
  if (!last || moveToUci(last.move) !== moves[plies.length - 1]) return 'wrong';
  return plies.length === moves.length ? 'solved' : 'right';
}

/** Adjusts the rating as after a game against an opponent as strong as the puzzle. */
export function recordPuzzle(progress: Progress, puzzle: Puzzle, success: boolean): Progress {
  const { rating, solved, failed, best } = progress;
  // The first results count more, so that the rating soon fits the player.
  const weight = Math.max(20, 120 - 8 * (solved + failed));
  const expected = 1 / (1 + 10 ** ((puzzle.rating - rating) / 400));
  const streak = success ? progress.streak + 1 : 0;
  return {
    ...progress,
    rating: Math.max(MIN_RATING, Math.round(rating + weight * (Number(success) - expected))),
    solved: solved + Number(success),
    failed: failed + Number(!success),
    streak,
    best: Math.max(best, streak),
  };
}

export const markSeen = (progress: Progress, { id }: Puzzle): Progress => ({
  ...progress,
  seen: [...progress.seen.filter((other) => other !== id), id].slice(-SEEN_LIMIT),
});

/** Picks a puzzle near the wanted rating, preferably one that has not been shown yet. */
export function choosePuzzle(
  puzzles: readonly Puzzle[],
  wanted: { readonly rating: number; readonly theme: PuzzleTheme | null },
  seen: readonly string[],
  random: () => number,
): Puzzle | null {
  const { rating, theme } = wanted;
  const known = new Set(seen);
  const suitable = puzzles.filter(({ themes }) => theme === null || themes.includes(theme));
  const fresh = suitable.filter(({ id }) => !known.has(id));
  const distance = (puzzle: Puzzle): number => Math.abs(puzzle.rating - rating);
  const nearest = (fresh.length > 0 ? fresh : suitable)
    .toSorted((a, b) => distance(a) - distance(b))
    .slice(0, CHOICES);
  return nearest[Math.floor(random() * nearest.length)] ?? null;
}
