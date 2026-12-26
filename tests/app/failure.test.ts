import { describe, expect, it } from 'vitest';
import { App } from '../../src/app/app';
import { initialState } from '../../src/app/state';
import type { Setup } from '../../src/app/state';
import { startPosition } from '../../src/core/fen';
import { newGame } from '../../src/core/game';
import { parseSan } from '../../src/core/notation';
import { ENGINE_FAILURE, FakeEngine, createRandom } from '../fake-engine';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('Ausfall der Engine', () => {
  it.each([false, true])('kostet keine Zeit und lässt sich beheben, Trainer: %s', async (coach) => {
    const setup: Setup = {
      opponent: 'computer',
      color: 'w',
      level: 9,
      time: { initial: 60_000, increment: 0 },
      coach,
      chess960: null,
    };
    let now = 0;
    const engine = new FakeEngine(createRandom(1));
    const app = new App(
      { engine, now: () => now, random: () => 0, pause: () => Promise.resolve() },
      initialState(setup, newGame(startPosition())),
    );
    const move = parseSan(startPosition(), 'e4');
    if (!move) throw new Error('e4 ist nicht möglich');

    app.play(move);
    for (const job of engine.jobs) job.crash();
    await settle();
    expect(app.state).toMatchObject({ thinking: false, notice: ENGINE_FAILURE });
    now = 120_000;
    app.tick();
    expect(app.state.game.outcome).toBeNull();

    app.dismissNotice();
    expect(app.state).toMatchObject({ thinking: true, notice: null });
    for (const job of engine.jobs) job.finish();
    await settle();
    expect(app.state.game.plies).toHaveLength(2);
    expect(app.state.clock?.running).toBe('w');
  });
});
