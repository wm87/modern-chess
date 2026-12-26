import { winLoss } from '../core/review';
import type { Score } from '../core/review';
import type { Color } from '../core/types';
import type { SearchLimits, SearchResult } from './engine';

export type Tier = 'Anfänger' | 'Fortgeschrittene' | 'Profis' | 'Weltmeister';

export interface Level {
  readonly name: string;
  readonly tier: Tier;
  readonly hint: string;
  readonly limits: SearchLimits;
  /**
   * Stockfish cannot play below about 1320 Elo. Weaker levels therefore pick
   * among all moves at random. The higher the spread, the worse the moves.
   */
  readonly spread?: number;
}

/** The largest number of lines Stockfish accepts, enough for every position. */
const ALL_MOVES = 256;

/** Range of ratings Stockfish can be limited to. */
const MIN_ELO = 1320;
const MAX_ELO = 3190;

/**
 * Limited to a rating, Stockfish settles on its move at a fixed depth. Stopping
 * there makes a level play alike on slow and fast devices. It also makes it weaker
 * than its nominal rating: at 1500, searching on for 300 ms gained about 120 points
 * in 100 games. The formula is taken from "struct Skill" in Stockfish's search.h.
 */
export function limitedTo(elo: number): SearchLimits {
  const share = (elo - MIN_ELO) / (MAX_ELO - MIN_ELO);
  const skill = ((37.2473 * share - 40.8525) * share + 22.2943) * share - 0.311438;
  const depth = 1 + Math.floor(Math.min(19, Math.max(0, skill)));
  return { elo, depth, movetime: 2000 };
}

export const LEVELS: readonly Level[] = [
  {
    name: 'Einsteiger',
    tier: 'Anfänger',
    hint: 'Kennt die Regeln und lässt oft Figuren stehen',
    limits: { depth: 4, lines: ALL_MOVES },
    spread: 12,
  },
  {
    name: 'Lernender',
    tier: 'Anfänger',
    hint: 'Sieht einfache Drohungen, macht aber viele Fehler',
    limits: { depth: 5, lines: ALL_MOVES },
    spread: 8.5,
  },
  {
    name: 'Hobbyspieler',
    tier: 'Anfänger',
    hint: 'Spielt ordentlich und patzt gelegentlich',
    limits: { depth: 6, lines: ALL_MOVES },
    spread: 6.5,
  },
  {
    name: 'Vereinsspieler',
    tier: 'Fortgeschrittene',
    hint: 'Stockfish, gedrosselt auf etwa 1500 Elo',
    limits: limitedTo(1500),
  },
  {
    name: 'Turnierspieler',
    tier: 'Fortgeschrittene',
    hint: 'Stockfish, gedrosselt auf etwa 1850 Elo',
    limits: limitedTo(1850),
  },
  {
    name: 'Meisterkandidat',
    tier: 'Profis',
    hint: 'Stockfish, gedrosselt auf etwa 2150 Elo',
    limits: limitedTo(2150),
  },
  {
    name: 'Internationaler Meister',
    tier: 'Profis',
    hint: 'Stockfish, gedrosselt auf etwa 2450 Elo',
    limits: limitedTo(2450),
  },
  {
    name: 'Großmeister',
    tier: 'Profis',
    hint: 'Stockfish, gedrosselt auf etwa 2650 Elo',
    limits: limitedTo(2650),
  },
  {
    name: 'Weltmeister',
    tier: 'Weltmeister',
    hint: 'Stockfish, gedrosselt auf etwa 2850 Elo',
    limits: limitedTo(2850),
  },
  {
    name: 'Stockfish',
    tier: 'Weltmeister',
    hint: 'Ohne Drosselung, bis zu 3 Sekunden pro Zug',
    limits: { movetime: 3000 },
  },
  {
    name: 'Stockfish Maximum',
    tier: 'Weltmeister',
    hint: 'Ohne Drosselung, bis zu 10 Sekunden pro Zug',
    limits: { movetime: 10_000 },
  },
];

export function levelAt(index: number): Level {
  const level = LEVELS[index];
  if (!level) throw new Error(`Die Spielstufe ${index} gibt es nicht.`);
  return level;
}

/** Milliseconds that may pass between the end of a search and the move on the board. */
const OVERHEAD = 50;
const MIN_SEARCH = 10;

/** Shortens the thinking time so that the computer does not lose on time. */
export function limitsWithClock(
  { limits }: Level,
  remaining: number,
  increment: number,
): SearchLimits {
  // The increment is only credited after the move, so it cannot be spent in advance.
  const available = remaining / 2 - OVERHEAD;
  const affordable = Math.max(MIN_SEARCH, Math.min(remaining / 25 + increment * 0.6, available));
  return { ...limits, movetime: Math.min(limits.movetime ?? Infinity, affordable) };
}

/** Value of a mate in pawns. The closer the mate, the more it counts. */
const MATE_PAWNS = 100;
const MAX_PAWNS = 60;
const PAWN_WEIGHT = 0.5;

function pawnsFor(score: Score, color: Color): number {
  const white =
    score.kind === 'mate'
      ? (score.winner === 'w' ? 1 : -1) * (MATE_PAWNS - Math.min(20, Math.abs(score.value)))
      : Math.max(-MAX_PAWNS, Math.min(MAX_PAWNS, score.value / 100));
  return color === 'w' ? white : -white;
}

/**
 * How much worse a move is than the best one. Winning chances alone hardly differ
 * once a game is decided, so weak levels would shuffle around instead of mating.
 */
const regret = (best: Score, score: Score, color: Color): number =>
  winLoss(best, score, color) + PAWN_WEIGHT * (pawnsFor(best, color) - pawnsFor(score, color));

export function pickMove(
  level: Level,
  { best, lines }: SearchResult,
  turn: Color,
  random: () => number,
): string | null {
  const { spread } = level;
  const top = lines[0];
  if (spread === undefined || !top) return best;

  const options = lines.flatMap(({ moves: [move], score }) =>
    move === undefined
      ? []
      : [{ move, weight: Math.exp(-regret(top.score, score, turn) / spread) }],
  );
  let ticket = random() * options.reduce((sum, { weight }) => sum + weight, 0);
  for (const { move, weight } of options) {
    ticket -= weight;
    if (ticket < 0) return move;
  }
  return best;
}
