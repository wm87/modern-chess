import { parseFen } from '../src/core/fen';
import { applyMove, legalMoves } from '../src/core/moves';
import { moveToUci, parseUci } from '../src/core/notation';
import type { Position } from '../src/core/types';
import type {
  OnLines,
  Search,
  SearchEngine,
  SearchRequest,
  SearchResult,
} from '../src/engine/engine';

/** Small generator with a seed, so that every failure can be repeated. */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Job {
  readonly request: SearchRequest;
  /** Searches without a limit only end when they are stopped. */
  readonly endless: boolean;
  readonly finish: () => void;
  readonly crash: () => void;
}

export const ENGINE_FAILURE = 'Die Engine ist ausgefallen.';

/** Answers with random legal moves, but only when the test tells it to. */
export class FakeEngine implements SearchEngine {
  readonly jobs = new Set<Job>();
  readonly #random: () => number;
  readonly #positions = new Map<string, Position>();

  constructor(random: () => number) {
    this.#random = random;
  }

  newGame(): void {
    this.#positions.clear();
  }

  search(request: SearchRequest, onLines?: OnLines): Search {
    const result = this.#answer(this.#positionAfter(request, request.moves.length));
    let resolve: (result: SearchResult) => void = () => undefined;
    let reject: (error: Error) => void = () => undefined;
    const done = new Promise<SearchResult>((settle, fail) => {
      resolve = settle;
      reject = fail;
    });
    const job: Job = {
      request,
      endless: request.depth === undefined && request.movetime === undefined,
      finish: () => {
        this.jobs.delete(job);
        resolve(result);
      },
      crash: () => {
        this.jobs.delete(job);
        reject(new Error(ENGINE_FAILURE));
      },
    };
    this.jobs.add(job);
    queueMicrotask(() => onLines?.(result.lines));
    return { done, stop: job.finish };
  }

  #answer(position: Position): SearchResult {
    const moves = legalMoves(position).map(moveToUci);
    const lines = Array.from({ length: Math.min(3, moves.length) }, (_, index) => {
      const [move = ''] = moves.splice(Math.floor(this.#random() * moves.length), 1);
      const value = Math.round((this.#random() - 0.5) * 800);
      return { rank: index + 1, depth: 1, score: { kind: 'cp', value } as const, moves: [move] };
    });
    return { best: lines[0]?.moves[0] ?? null, lines };
  }

  /** Fails if the app ever sends a move that is not possible. */
  #positionAfter(request: SearchRequest, count: number): Position {
    const { fen, moves, chess960 } = request;
    const key = `${fen} ${moves.slice(0, count).join(' ')}`;
    const known = this.#positions.get(key);
    if (known) return known;

    const uci = moves[count - 1];
    let position: Position;
    if (uci === undefined) {
      position = parseFen(fen, chess960);
    } else {
      const before = this.#positionAfter(request, count - 1);
      const move = parseUci(before, uci);
      if (!move) throw new Error(`Die Engine bekam den unmöglichen Zug ${uci}.`);
      position = applyMove(before, move);
    }
    this.#positions.set(key, position);
    return position;
  }
}
