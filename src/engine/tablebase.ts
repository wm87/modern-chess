import { toFen } from '../core/fen';
import type { Position } from '../core/types';

export type Verdict = 'win' | 'draw' | 'loss' | 'unknown';

export interface TableMove {
  readonly uci: string;
  /** Result for the player who makes the move. */
  readonly verdict: Verdict;
}

export interface TableResult {
  /** Result for the side to move with best play. */
  readonly verdict: Verdict;
  /** Full moves until mate, if the table knows. */
  readonly mateIn: number | null;
  /** Best moves first. */
  readonly moves: readonly TableMove[];
}

/** Resolves with `null` if the position is not covered by the tables. */
export type Probe = (position: Position) => Promise<TableResult | 'failed' | null>;

/** Public server of Lichess: https://github.com/lichess-org/lila-tablebase */
const SERVER = 'https://tablebase.lichess.ovh/standard';
const MAX_PIECES = 7;
const TIMEOUT = 5000;

const REVERSED: Readonly<Record<Verdict, Verdict>> = {
  win: 'loss',
  loss: 'win',
  draw: 'draw',
  unknown: 'unknown',
};

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

function readVerdict(category: unknown): Verdict {
  switch (category) {
    case 'win':
    case 'syzygy-win':
    case 'maybe-win':
      return 'win';
    case 'loss':
    case 'syzygy-loss':
    case 'maybe-loss':
      return 'loss';
    // The 50-move rule turns these wins and losses into draws.
    case 'cursed-win':
    case 'blessed-loss':
    case 'draw':
      return 'draw';
    default:
      return 'unknown';
  }
}

export function parseTable(data: unknown): TableResult | null {
  if (!isObject(data) || !Array.isArray(data.moves)) return null;
  const moves = data.moves.flatMap((move: unknown) =>
    isObject(move) && typeof move.uci === 'string'
      ? // The server rates the position after the move, where the opponent is to move.
        [{ uci: move.uci, verdict: REVERSED[readVerdict(move.category)] }]
      : [],
  );
  const mateIn = typeof data.dtm === 'number' ? Math.ceil(Math.abs(data.dtm) / 2) : null;
  return { verdict: readVerdict(data.category), mateIn, moves };
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  return response.json();
}

/** Remembers answers, so that browsing back and forth causes no further requests. */
export function createProbe(load: (url: string) => Promise<unknown> = fetchJson): Probe {
  const known = new Map<string, TableResult>();
  return async (position) => {
    const pieces = position.board.filter((piece) => piece !== null).length;
    if (pieces > MAX_PIECES || position.castling.length > 0) return null;

    const fen = toFen(position).replaceAll(' ', '_');
    const cached = known.get(fen);
    if (cached) return cached;
    try {
      const result = parseTable(await load(`${SERVER}?fen=${fen}`));
      if (!result) return 'failed';
      known.set(fen, result);
      return result;
    } catch {
      return 'failed';
    }
  };
}
