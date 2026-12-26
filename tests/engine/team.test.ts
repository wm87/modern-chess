import { describe, expect, it } from 'vitest';
import { START_FEN } from '../../src/core/fen';
import type { SearchRequest } from '../../src/engine/engine';
import { EngineTeam } from '../../src/engine/team';
import { ENGINE_FAILURE, FakeEngine, createRandom } from '../fake-engine';

const FIXED: SearchRequest = { fen: START_FEN, moves: [], turn: 'w', depth: 5 };
const ENDLESS: SearchRequest = { fen: START_FEN, moves: [], turn: 'w' };

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

class Member extends FakeEngine {
  closed = false;

  close(): void {
    this.closed = true;
  }
}

function setup(limit: number) {
  const main = new Member(createRandom(1));
  const helpers: Member[] = [];
  const team = new EngineTeam(
    main,
    () => {
      const helper = new Member(createRandom(helpers.length + 2));
      helpers.push(helper);
      return helper;
    },
    limit,
  );
  const loads = () => helpers.map(({ jobs }) => jobs.size);
  const finishAll = () => {
    for (const { jobs } of helpers) for (const job of jobs) job.finish();
  };
  return { main, helpers, team, loads, finishAll };
}

describe('Engine-Team', () => {
  it('gibt nur Suchen ohne feste Tiefe an die Haupt-Engine', () => {
    const { main, team, loads } = setup(4);
    team.search(ENDLESS);
    team.search({ ...ENDLESS, movetime: 3000 });
    expect([main.jobs.size, loads()]).toEqual([2, [0, 0]]);
    team.search(FIXED);
    team.search({ ...ENDLESS, elo: 1500, movetime: 100 });
    expect([main.jobs.size, loads()]).toEqual([2, [1, 1]]);
  });

  it('rechnet nebeneinander bis zur Obergrenze und rückt dann nach', async () => {
    const { team, loads, finishAll } = setup(3);
    const searches = Array.from({ length: 5 }, () => team.search(FIXED).done);
    expect(loads()).toEqual([1, 1, 1]);
    finishAll();
    await settle();
    expect(loads()).toEqual([1, 1, 0]);
    finishAll();
    await expect(Promise.all(searches)).resolves.toHaveLength(5);
  });

  it('behält danach nur zwei Helfer', async () => {
    const { helpers, team, finishAll } = setup(4);
    for (let count = 0; count < 4; count += 1) team.search(FIXED);
    expect(helpers).toHaveLength(4);
    finishAll();
    await settle();
    expect(helpers.filter(({ closed }) => !closed)).toHaveLength(2);
  });

  it('verwirft wartende Suchen und startet für abgebrochene keine neuen Helfer', async () => {
    const { helpers, team, loads } = setup(4);
    const first = [team.search(FIXED), team.search(FIXED)];
    for (const { stop } of first) stop();
    const next = [team.search(FIXED), team.search(FIXED)];
    expect(helpers).toHaveLength(2);
    await settle();
    expect(loads()).toEqual([1, 1]);
    expect(next).toHaveLength(2);

    const single = setup(1);
    single.team.search(FIXED);
    const waiting = single.team.search(FIXED);
    waiting.stop();
    await expect(waiting.done).resolves.toEqual({ best: null, lines: [] });
  });

  it('meldet einen Ausfall und rechnet mit der nächsten Suche weiter', async () => {
    const { helpers, team, loads } = setup(1);
    const broken = team.search(FIXED).done;
    const next = team.search(FIXED).done;
    for (const job of helpers[0]?.jobs ?? []) job.crash();
    await expect(broken).rejects.toThrow(ENGINE_FAILURE);
    await settle();
    expect(loads()).toEqual([1]);
    for (const job of helpers[0]?.jobs ?? []) job.finish();
    await expect(next).resolves.toHaveProperty('best');
  });

  it('schließt am Ende alle Engines', () => {
    const { main, helpers, team } = setup(4);
    team.close();
    expect([main, ...helpers].every(({ closed }) => closed)).toBe(true);
  });
});
