import { expect } from 'vitest';
import { isEngineTurn, shown, shownPosition } from '../../src/app/state';
import type { State } from '../../src/app/state';
import { restoreGame, saveGame } from '../../src/app/storage';
import { positionOf } from '../../src/core/game';
import { legalMoves } from '../../src/core/moves';
import { moveToUci } from '../../src/core/notation';
import { opposite } from '../../src/core/types';
import { ENGINE_FAILURE } from '../fake-engine';
import type { Job } from '../fake-engine';

/** Any other notice stems from an unexpected error. */
const NOTICES = [
  null,
  ENGINE_FAILURE,
  'Der Computer lehnt das Remis ab.',
  'Der Gegner hätte hier keinen Zug.',
];

function checkSearches(state: State, jobs: ReadonlySet<Job>, label: string): void {
  const { analysing, progress, thinking, warning } = state;
  const { game, ply } = shown(state);
  const computer = isEngineTurn(state);
  const [job] = jobs;

  // A review searches all positions at once, the coach those before and after the move.
  const limit = progress !== null ? state.game.plies.length + 1 : thinking ? 2 : 1;
  expect(jobs.size, label).toBeLessThanOrEqual(limit);
  // The computer never gets stuck without telling the player.
  expect(thinking, label).toBe(computer && !warning && state.notice !== ENGINE_FAILURE);
  const busy = thinking || progress !== null || (analysing && !computer && !warning);
  if (busy) expect(jobs.size, label).toBeGreaterThan(0);
  if (job?.endless) {
    const played = game.plies.slice(0, ply).map(({ move }) => moveToUci(move));
    expect(job.request.moves, label).toEqual(played);
  }
}

function checkClock(state: State, label: string): void {
  const { clock, game, warning } = state;
  if (!clock) return;
  const { turn } = positionOf(game);
  if (game.outcome || warning || game.plies.length === 0) {
    expect(clock.running, label).toBeNull();
  } else if (isEngineTurn(state)) {
    // The clock rests while the coach checks the player's move.
    expect([null, turn], label).toContain(clock.running);
  } else {
    expect(clock.running, label).toBe(turn);
  }
}

/** Hint, threat and engine lines must fit the position on the board. */
function checkFindings(state: State, label: string): void {
  const { hint, lines, threat } = state;
  const position = shownPosition(state);
  const legal = legalMoves(position);
  const ucis = legal.map(moveToUci);
  for (const { moves } of lines) expect(ucis, label).toContain(moves[0]);
  if (hint) {
    const found = legal.some(({ from, to }) => from === hint.from && to === hint.to);
    expect(found, label).toBe(true);
  }
  if (threat) {
    const passed = { ...position, turn: opposite(position.turn), enPassant: null };
    const found = legalMoves(passed).some(
      ({ from, to }) => from === threat.from && to === threat.to,
    );
    expect(found, label).toBe(true);
  }
}

/** Rules that hold in every state, no matter how the player got there. */
export function checkState(state: State, jobs: ReadonlySet<Job>, label: string): void {
  const { game, notice, ply, sideline } = state;
  expect(NOTICES, label).toContain(notice);
  expect(ply, label).toBeGreaterThanOrEqual(0);
  expect(ply, label).toBeLessThanOrEqual(game.plies.length);
  if (sideline) {
    expect(sideline.ply, label).toBeLessThanOrEqual(sideline.game.plies.length);
    expect(sideline.from, label).toBeLessThanOrEqual(sideline.game.plies.length);
  }
  checkSearches(state, jobs, label);
  checkClock(state, label);
  checkFindings(state, label);
}

export function checkStorage(state: State, now: number, label: string): void {
  const restored = restoreGame(saveGame(state, now));
  expect(restored?.setup, label).toEqual(state.setup);
  expect(restored?.game, label).toEqual(state.game);
  expect(restored?.variations, label).toEqual(state.variations);
  expect(restored?.assisted, label).toBe(state.assisted);
}
