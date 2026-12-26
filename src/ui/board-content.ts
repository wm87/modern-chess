import type { PuzzleState } from '../app/puzzles';
import { canMove, isExploring, shown } from '../app/state';
import type { Hint, State } from '../app/state';
import { isInCheck, kingSquare } from '../core/attacks';
import { positionOf } from '../core/game';
import type { Game } from '../core/game';
import type { Arrow, BoardView } from './stage';

/** Everything on the board apart from the selection. */
export interface BoardContent extends Omit<BoardView, 'selected' | 'targets' | 'movable'> {
  /** Whether the person at the device may move pieces. */
  readonly playable: boolean;
}

interface Extras {
  readonly flipped: boolean;
  readonly playable: boolean;
  readonly hint: Hint | null;
  readonly arrows: readonly Arrow[];
}

function contentOf(game: Game, ply: number, extras: Extras): BoardContent {
  const position = positionOf(game, ply);
  return {
    ...extras,
    position,
    lastMove: game.plies[ply - 1]?.move ?? null,
    check: isInCheck(position) ? kingSquare(position.board, position.turn) : null,
  };
}

export function gameContent(
  state: State,
  flipped: boolean,
  arrows: readonly Arrow[],
): BoardContent {
  const { game, ply } = shown(state);
  const playable = canMove(state) || isExploring(state);
  return contentOf(game, ply, { flipped, playable, hint: state.hint, arrows });
}

/** Returns `null` until the first puzzle has been loaded. */
export function puzzleContent(
  { game, phase, hint }: PuzzleState,
  flipped: boolean,
): BoardContent | null {
  if (!game) return null;
  return contentOf(game, game.plies.length, {
    flipped,
    playable: phase === 'solve',
    hint,
    arrows: [],
  });
}
