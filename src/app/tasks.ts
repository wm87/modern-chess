import { toFen } from '../core/fen';
import { announcedClaims, claimDraw, gameStatus, positionOf } from '../core/game';
import type { Game } from '../core/game';
import { moveToSan, moveToUci, parseUci } from '../core/notation';
import { averageAccuracy, chancesOf, gradeMove, winLoss } from '../core/review';
import type { Grade, Score } from '../core/review';
import type { Color, Move } from '../core/types';
import type {
  OnLines,
  Search,
  SearchEngine,
  SearchLimits,
  SearchRequest,
  SearchResult,
} from '../engine/engine';

const COACH_DEPTH = 16;

export const REVIEW_MODES = {
  quick: { name: 'Schnell (Tiefe 14)', limits: { depth: 14 } },
  thorough: { name: 'Gründlich (Tiefe 18)', limits: { depth: 18 } },
  // A time limit lets the engine use all threads, which a fixed depth does not.
  pro: { name: 'Profi (3 Sekunden pro Stellung)', limits: { movetime: 3000 } },
} as const satisfies Record<string, { name: string; limits: SearchLimits }>;

export type ReviewMode = keyof typeof REVIEW_MODES;

/** Resolves with `null` if the search was cancelled in the meantime. */
export type Run = (request: SearchRequest, onLines?: OnLines) => Promise<SearchResult | null>;

/**
 * Searches several positions, side by side if the engine can do so. Progress is
 * reported from 0 to 1. Resolves with `null` if the searches were cancelled.
 */
export type RunAll = (
  requests: readonly SearchRequest[],
  onProgress?: (progress: number) => void,
) => Promise<readonly SearchResult[] | null>;

/** Keeps track of the searches whose results still matter. */
export class Runner {
  readonly #engine: SearchEngine;
  readonly #current = new Set<Search>();

  constructor(engine: SearchEngine) {
    this.#engine = engine;
  }

  readonly run: Run = (request, onLines) => {
    this.cancel();
    return this.#start(request, onLines);
  };

  readonly runAll: RunAll = async (requests, onProgress) => {
    this.cancel();
    const finished: SearchResult[] = [];
    const searches = requests.map(async (request) => {
      const result = await this.#start(request);
      if (!result) return [];
      finished.push(result);
      onProgress?.(finished.length / requests.length);
      return [result];
    });
    try {
      const results = (await Promise.all(searches)).flat();
      return results.length === requests.length ? results : null;
    } catch (error) {
      // The other searches would otherwise go on for nothing.
      this.cancel();
      throw error;
    }
  };

  cancel(): void {
    const searches = [...this.#current];
    this.#current.clear();
    for (const search of searches) search.stop();
  }

  async #start(request: SearchRequest, onLines?: OnLines): Promise<SearchResult | null> {
    const search = this.#engine.search(request, (lines) => {
      if (this.#current.has(search)) onLines?.(lines);
    });
    this.#current.add(search);
    const result = await search.done;
    return this.#current.delete(search) ? result : null;
  }
}

export const requestAt = (game: Game, ply: number, limits: SearchLimits): SearchRequest => ({
  ...limits,
  fen: toFen(game.start),
  moves: game.plies.slice(0, ply).map(({ move }) => moveToUci(move)),
  turn: positionOf(game, ply).turn,
  chess960: game.start.chess960,
});

function sanAt(game: Game, ply: number, uci: string | null): string | null {
  const position = positionOf(game, ply);
  const move = uci === null ? null : parseUci(position, uci);
  return move && moveToSan(position, move);
}

export interface Warning {
  readonly san: string;
  /** What the engine would have played instead. */
  readonly better: string;
}

/** Checks whether the latest move was a blunder. */
export async function findBlunder(runAll: RunAll, game: Game): Promise<Warning | 'fine' | null> {
  const count = game.plies.length;
  const last = game.plies.at(-1);
  if (!last) return 'fine';

  const limits = { depth: COACH_DEPTH };
  const results = await runAll([
    requestAt(game, count - 1, limits),
    requestAt(game, count, limits),
  ]);
  if (!results) return null;

  const [before, after] = results;
  const expected = before?.lines[0]?.score;
  const actual = after?.lines[0]?.score;
  const better = sanAt(game, count - 1, before?.best ?? null);
  if (!expected || !actual || better === null) return 'fine';
  const loss = winLoss(expected, actual, last.move.color);
  return gradeMove(loss, better === last.san) === 'blunder' ? { san: last.san, better } : 'fine';
}

/**
 * Lets the computer claim a draw, but only if playing on promises no more.
 * @returns The finished game or `null` if the move should be played.
 */
export function claimIfWorthwhile(game: Game, move: Move, score: Score | undefined): Game | null {
  if (!score || chancesOf(score, move.color) > 50) return null;
  const [claim] = gameStatus(game).claims;
  if (claim) return claimDraw(game, claim);
  const uci = moveToUci(move);
  const announced = announcedClaims(game).find((option) => moveToUci(option.move) === uci);
  return announced ? claimDraw(game, announced.claim, announced.move) : null;
}

export interface ReviewedPly {
  readonly score: Score;
  readonly loss: number;
  readonly grade: Grade;
  readonly best: string | null;
  /** Best continuation instead of the move, in UCI notation. */
  readonly line: readonly string[];
}

export interface Review {
  readonly plies: readonly ReviewedPly[];
  readonly accuracy: Readonly<Record<Color, number | null>>;
}

/** Evaluates every position of a game. Progress is reported from 0 to 1. */
export async function reviewGame(
  runAll: RunAll,
  game: Game,
  limits: SearchLimits,
  onProgress: (progress: number) => void,
): Promise<Review | null> {
  const requests = [
    requestAt(game, 0, limits),
    ...game.plies.map((_, index) => requestAt(game, index + 1, limits)),
  ];
  const results = await runAll(requests, onProgress);
  if (!results) return null;

  const even: Score = { kind: 'cp', value: 0 };
  const plies = game.plies.map(({ move, san }, index): ReviewedPly => {
    const before = results[index];
    const score = results[index + 1]?.lines[0]?.score ?? even;
    const best = sanAt(game, index, before?.best ?? null);
    const loss = best === san ? 0 : winLoss(before?.lines[0]?.score ?? even, score, move.color);
    const line = before?.lines[0]?.moves ?? [];
    return { score, loss, grade: gradeMove(loss, best === san), best, line };
  });
  const lossesOf = (color: Color): number[] =>
    plies.filter((_, index) => game.plies[index]?.move.color === color).map(({ loss }) => loss);
  return {
    plies,
    accuracy: { w: averageAccuracy(lossesOf('w')), b: averageAccuracy(lossesOf('b')) },
  };
}
