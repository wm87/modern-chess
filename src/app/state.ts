import { isInCheck } from '../core/attacks';
import { newClock } from '../core/clock';
import type { Clock, TimeControl } from '../core/clock';
import { positionOf } from '../core/game';
import type { Game } from '../core/game';
import type { Color, Position, Square } from '../core/types';
import type { Variation } from '../core/variations';
import type { TableResult } from '../engine/tablebase';
import type { EngineLine } from '../engine/uci';
import type { Review, Warning } from './tasks';

export interface Setup {
  readonly opponent: 'computer' | 'human';
  /** Color of the player at the device when playing the computer. */
  readonly color: Color;
  /** Index into the list of levels. */
  readonly level: number;
  readonly time: TimeControl | null;
  /** Warns about blunders before the computer answers. */
  readonly coach: boolean;
  /** Number of the Chess960 start position, `null` for the classic one. */
  readonly chess960: number | null;
}

export interface Hint {
  readonly from: Square;
  readonly to: Square;
}

/** What the opponent would play if it were their turn. */
export interface Threat extends Hint {
  readonly san: string;
}

/** Moves tried out on the analysis board. They never touch the game itself. */
export interface Sideline {
  readonly game: Game;
  readonly ply: number;
  /** Half-move at which the side line leaves the game. */
  readonly from: number;
}

export interface State {
  readonly setup: Setup;
  readonly game: Game;
  readonly clock: Clock | null;
  /** Half-move shown on the board, which may lie in the past. */
  readonly ply: number;
  /** Covers the game on the board while the analysis board is open. */
  readonly sideline: Sideline | null;
  /** Lines from the analysis board, saved and exported together with the game. */
  readonly variations: readonly Variation[];
  readonly thinking: boolean;
  readonly warning: Warning | null;
  readonly hint: Hint | null;
  readonly threat: Threat | null;
  /** Entry of the endgame tables for the position on the board. */
  readonly table: TableResult | 'failed' | null;
  readonly analysing: boolean;
  readonly lines: readonly EngineLine[];
  readonly review: Review | null;
  /** Progress of a running review from 0 to 1. */
  readonly progress: number | null;
  /** Whether the player used help. Such games do not count in the statistics. */
  readonly assisted: boolean;
  readonly notice: string | null;
}

export const initialState = (setup: Setup, game: Game): State => ({
  setup,
  game,
  clock: setup.time && newClock(setup.time),
  ply: game.plies.length,
  sideline: null,
  variations: [],
  thinking: false,
  warning: null,
  hint: null,
  threat: null,
  table: null,
  analysing: false,
  lines: [],
  review: null,
  progress: null,
  assisted: false,
  notice: null,
});

export const isLive = ({ game, ply }: State): boolean => ply === game.plies.length;

export const isEngineTurn = ({ setup, game }: State): boolean =>
  setup.opponent === 'computer' && !game.outcome && positionOf(game).turn !== setup.color;

/** Whether the person at the device may move a piece of the game right now. */
export const canMove = (state: State): boolean =>
  !state.game.outcome && !state.warning && !state.sideline && isLive(state) && !isEngineTurn(state);

/** Whether moves on the board belong to a side line instead of the game. */
export const isExploring = (state: State): boolean =>
  state.sideline !== null ||
  (state.analysing && !state.warning && (state.game.outcome !== null || !isLive(state)));

/** Game and half-move on the board, taken from the side line if one is open. */
export const shown = ({ game, ply, sideline }: State): Pick<State, 'game' | 'ply'> =>
  sideline ?? { game, ply };

export function shownPosition(state: State): Position {
  const { game, ply } = shown(state);
  return positionOf(game, ply);
}

/** A side in check cannot pass, so the question what is threatened makes no sense. */
export const canShowThreat = (state: State): boolean =>
  !state.warning && !isEngineTurn(state) && !isInCheck(shownPosition(state));
