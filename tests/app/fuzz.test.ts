import { describe, it } from 'vitest';
import { App } from '../../src/app/app';
import { initialState, shown, shownPosition } from '../../src/app/state';
import type { Setup } from '../../src/app/state';
import { startPosition } from '../../src/core/fen';
import { announcedClaims, gameStatus, newGame } from '../../src/core/game';
import { applyMove, legalMoves } from '../../src/core/moves';
import { moveToUci } from '../../src/core/notation';
import { LEVELS } from '../../src/engine/levels';
import { FakeEngine, createRandom } from '../fake-engine';
import { checkState, checkStorage } from './invariants';

/** FUZZ_RUNS=1000 searches more thoroughly than the regular test run. */
const RUNS = Number(process.env.FUZZ_RUNS ?? 40);
const STEPS = 100;

interface Action {
  readonly name: string;
  readonly weight: number;
  readonly run: () => void;
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Uses the app in random order and checks it after every single step. */
async function operate(seed: number): Promise<void> {
  const random = createRandom(seed);
  const below = (limit: number): number => Math.floor(random() * limit);
  const pick = <T>(items: readonly T[]): T | undefined => items[below(items.length)];
  const createSetup = (): Setup => ({
    opponent: random() < 0.8 ? 'computer' : 'human',
    color: random() < 0.5 ? 'w' : 'b',
    level: below(LEVELS.length),
    time: random() < 0.6 ? { initial: 20_000, increment: 1000 } : null,
    coach: random() < 0.5,
    chess960: random() < 0.3 ? below(960) : null,
  });

  let now = 0;
  const engine = new FakeEngine(random);
  const app = new App(
    { engine, now: () => now, random, pause: () => Promise.resolve() },
    initialState(createSetup(), newGame(startPosition())),
  );

  const finishSearch = (): void => {
    const limited = [...engine.jobs].filter(({ endless }) => !endless);
    for (const job of limited.slice(0, 1 + below(12))) job.finish();
  };
  const play = (): void => {
    const move = pick(legalMoves(shownPosition(app.state)));
    if (move) app.play(move);
  };
  const explore = (): void => {
    let position = shownPosition(app.state);
    const moves: string[] = [];
    for (let count = 1 + below(4); count > 0; count -= 1) {
      const move = pick(legalMoves(position));
      if (!move) break;
      moves.push(moveToUci(move));
      position = applyMove(position, move);
    }
    app.explore(moves);
  };
  const claim = (): void => {
    const [direct] = gameStatus(app.state.game).claims;
    const [announced] = announcedClaims(app.state.game);
    if (direct) app.claim(direct);
    else if (announced) app.claim(announced.claim, announced.move);
  };
  const wait = (): void => {
    now += below(3000);
    app.tick();
  };
  /** Time spent on puzzles must not cost any time in the game. */
  const pause = (): void => {
    app.pause();
    const { clock } = app.state;
    now += 100_000;
    app.tick();
    if (app.state.clock !== clock || engine.jobs.size > 0) throw new Error('Keine echte Pause');
    app.resume();
  };
  const goTo = (): void => app.goTo(below(shown(app.state).game.plies.length + 3) - 1);
  const openVariation = (): void => {
    const variation = pick(app.state.variations);
    if (variation) app.openVariation(variation);
  };
  const removeVariation = (): void => {
    const variation = pick(app.state.variations);
    if (variation) app.removeVariation(variation);
  };

  const actions: readonly Action[] = [
    { name: 'finishSearch', weight: 40, run: finishSearch },
    { name: 'play', weight: 30, run: play },
    { name: 'wait', weight: 8, run: wait },
    { name: 'goTo', weight: 6, run: goTo },
    { name: 'keepMove', weight: 6, run: () => app.keepMove() },
    { name: 'takeBack', weight: 5, run: () => app.takeBack() },
    { name: 'explore', weight: 4, run: explore },
    { name: 'toggleSideline', weight: 4, run: () => app.toggleSideline() },
    { name: 'toggleAnalysis', weight: 4, run: () => app.toggleAnalysis() },
    { name: 'requestHint', weight: 4, run: () => app.requestHint() },
    { name: 'requestThreat', weight: 4, run: () => app.requestThreat() },
    { name: 'review', weight: 3, run: () => app.review() },
    { name: 'dismissNotice', weight: 4, run: () => app.dismissNotice() },
    { name: 'crash', weight: 2, run: () => [...engine.jobs][0]?.crash() },
    { name: 'claim', weight: 2, run: claim },
    { name: 'openVariation', weight: 2, run: openVariation },
    { name: 'removeVariation', weight: 1, run: removeVariation },
    { name: 'offerDraw', weight: 1, run: () => app.offerDraw() },
    { name: 'resign', weight: 1, run: () => app.resign() },
    { name: 'pause', weight: 2, run: pause },
    { name: 'start', weight: 1, run: () => app.start(createSetup()) },
    { name: 'useEngine', weight: 1, run: () => app.useEngine(engine) },
  ];
  const deck = actions.flatMap((action) => new Array<Action>(action.weight).fill(action));

  app.start(createSetup());
  for (let step = 0; step < STEPS; step += 1) {
    const action = pick(deck);
    const label = `Folge ${seed}, Schritt ${step}: ${action?.name ?? ''}`;
    action?.run();
    await settle();
    checkState(app.state, engine.jobs, label);
    if (step % 25 === 24) checkStorage(app.state, now, label);
  }
}

describe('Zufällige Bedienfolgen', () => {
  it(`halten in ${RUNS} Durchläufen alle Regeln ein`, { timeout: 600_000 }, async () => {
    for (let seed = 1; seed <= RUNS; seed += 1) await operate(seed);
  });
});
