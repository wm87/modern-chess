import { describe, expect, it } from 'vitest';
import { App } from '../../src/app/app';
import { initialState } from '../../src/app/state';
import type { Setup } from '../../src/app/state';
import { startPosition } from '../../src/core/fen';
import { newGame } from '../../src/core/game';
import { LEVELS } from '../../src/engine/levels';

/** What the engine takes on top of its thinking time to report the move. */
const OVERHEAD = 30;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Lets the computer play one move with little time left on its clock. */
async function moveUnderPressure(level: number, remaining: number, increment: number) {
  let now = 0;
  let search = 0;
  const setup: Setup = {
    opponent: 'computer',
    color: 'b',
    level,
    time: { initial: 60_000, increment },
    coach: false,
    chess960: null,
  };
  const state = initialState(setup, newGame(startPosition()));
  if (!state.clock) throw new Error('Uhr fehlt');
  const app = new App(
    {
      engine: {
        newGame: () => undefined,
        search: ({ movetime = 0 }) => {
          search = movetime + OVERHEAD;
          return {
            done: Promise.resolve({ best: 'e2e4', lines: [] }),
            stop: () => undefined,
          };
        },
      },
      now: () => now,
      random: () => 0,
      // Search and pause run side by side, so the longer one counts.
      pause: (ms) => {
        now += Math.max(ms, search);
        return Promise.resolve();
      },
    },
    { ...state, clock: { ...state.clock, remaining: { w: remaining, b: 60_000 }, running: 'w' } },
  );
  app.resume();
  await settle();
  return app.state.game;
}

describe('Computer in Zeitnot', () => {
  const cases = [200, 500, 1000, 2000].flatMap((remaining) =>
    [0, 2000, 10_000, 30_000].map((increment) => [remaining, increment] as const),
  );

  it.each(cases)('zieht mit %i ms Restzeit und %i ms Zugabe rechtzeitig', async (...clock) => {
    for (const level of LEVELS.keys()) {
      const { outcome, plies } = await moveUnderPressure(level, ...clock);
      expect({ level, outcome, moves: plies.length }).toEqual({ level, outcome: null, moves: 1 });
    }
  });
});
