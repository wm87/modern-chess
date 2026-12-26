import { positionKey } from './fen';
import { applyMove, legalMoves } from './moves';
import { moveToSan, moveToUci } from './notation';
import { canStillMate, statusOf } from './status';
import type { Claim, Ending, Status } from './status';
import { opposite } from './types';
import type { Color, Move, Position } from './types';

export type Reason = Ending | Claim | 'agreement' | 'resignation' | 'timeout' | 'recorded';
export type Result = '1-0' | '0-1' | '1/2-1/2' | '*';

export interface Outcome {
  /** `null` means the game was drawn. */
  readonly winner: Color | null;
  readonly reason: Reason;
}

export interface Ply {
  readonly move: Move;
  readonly san: string;
  /** Position after the move. */
  readonly position: Position;
  readonly key: string;
}

export interface Game {
  readonly start: Position;
  readonly plies: readonly Ply[];
  readonly outcome: Outcome | null;
}

/** Position after the given number of half-moves, by default the latest one. */
export const positionOf = (game: Game, ply: number = game.plies.length): Position =>
  game.plies[ply - 1]?.position ?? game.start;

const historyOf = (game: Game): string[] => [
  positionKey(game.start),
  ...game.plies.map(({ key }) => key),
];

export const gameStatus = (game: Game): Status => statusOf(positionOf(game), historyOf(game));

export interface AnnouncedClaim {
  readonly move: Move;
  readonly san: string;
  readonly claim: Claim;
}

/**
 * Draws the player may claim by announcing a move without playing it
 * (FIDE Laws of Chess, articles 9.2.1 and 9.3.1).
 */
export function announcedClaims(game: Game): AnnouncedClaim[] {
  if (game.outcome) return [];
  const position = positionOf(game);
  const history = historyOf(game);
  const repeated = new Set(history).size < history.length;
  if (!repeated && position.halfmoves < 99) return [];

  const legal = legalMoves(position);
  return legal.flatMap((move) => {
    const next = applyMove(position, move);
    const [claim] = statusOf(next, [...history, positionKey(next)]).claims;
    return claim ? [{ move, san: moveToSan(position, move, legal), claim }] : [];
  });
}

function settle(game: Game): Game {
  const { ending } = gameStatus(game);
  if (!ending) return game;
  // Whoever is to move in a checkmate position has lost.
  const winner = ending === 'checkmate' ? opposite(positionOf(game).turn) : null;
  return { ...game, outcome: { winner, reason: ending } };
}

export const newGame = (start: Position): Game => settle({ start, plies: [], outcome: null });

export function playMove(game: Game, move: Move): Game {
  if (game.outcome) throw new Error('Die Partie ist bereits beendet.');

  const before = positionOf(game);
  const legal = legalMoves(before);
  const uci = moveToUci(move);
  const chosen = legal.find((candidate) => moveToUci(candidate) === uci);
  if (!chosen) throw new Error(`Der Zug ${uci} ist hier nicht erlaubt.`);

  const position = applyMove(before, chosen);
  const san = moveToSan(before, chosen, legal);
  const ply: Ply = { move: chosen, san, position, key: positionKey(position) };
  return settle({ ...game, plies: [...game.plies, ply] });
}

/** The same game with other moves, which have to be legal. */
export const withPlies = (game: Game, plies: readonly Ply[]): Game =>
  settle({ ...game, plies, outcome: null });

/** Removes the latest half-moves and reopens a finished game. */
export const takeBack = (game: Game, count = 1): Game => ({
  ...game,
  plies: game.plies.slice(0, Math.max(0, game.plies.length - count)),
  outcome: null,
});

const finish = (game: Game, winner: Color | null, reason: Reason): Game =>
  game.outcome ? game : { ...game, outcome: { winner, reason } };

export const resign = (game: Game, loser: Color): Game =>
  finish(game, opposite(loser), 'resignation');

export const agreeDraw = (game: Game): Game => finish(game, null, 'agreement');

/** @param announced Move that would bring about the claimed position. */
export function claimDraw(game: Game, claim: Claim, announced?: Move): Game {
  const valid = announced
    ? announcedClaims(game).some(
        (option) => option.claim === claim && moveToUci(option.move) === moveToUci(announced),
      )
    : gameStatus(game).claims.includes(claim);
  if (!valid) {
    throw new Error('Für dieses Remis sind die Bedingungen nicht erfüllt.');
  }
  return finish(game, null, claim);
}

/** Running out of time only loses if the opponent could still deliver mate. */
export function flagFall(game: Game, loser: Color): Game {
  const opponent = opposite(loser);
  const winner = canStillMate(positionOf(game).board, opponent) ? opponent : null;
  return finish(game, winner, 'timeout');
}

/** Adopts the result noted in a file, which does not tell how the game ended. */
export function adoptResult(game: Game, result: Result): Game {
  if (result === '*') return game;
  const winner = result === '1/2-1/2' ? null : result === '1-0' ? 'w' : 'b';
  return finish(game, winner, 'recorded');
}

export function resultOf({ outcome }: Game): Result {
  if (!outcome) return '*';
  if (!outcome.winner) return '1/2-1/2';
  return outcome.winner === 'w' ? '1-0' : '0-1';
}
