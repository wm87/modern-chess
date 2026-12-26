import { chess960Position } from '../core/chess960';
import { flaggedColor, pauseClock, pressClock, startClock, timeLeft } from '../core/clock';
import { startPosition, toFen } from '../core/fen';
import {
  agreeDraw,
  claimDraw,
  flagFall,
  newGame,
  playMove,
  positionOf,
  resign,
  takeBack,
  withPlies,
} from '../core/game';
import type { Game } from '../core/game';
import { moveToSan, moveToUci, parseUci } from '../core/notation';
import { chancesOf } from '../core/review';
import type { Claim } from '../core/status';
import { opposite } from '../core/types';
import type { Move, Position } from '../core/types';
import { addVariation, pathOf, rebaseVariations } from '../core/variations';
import type { Variation } from '../core/variations';
import type { SearchEngine } from '../engine/engine';
import { levelAt, limitsWithClock, pickMove } from '../engine/levels';
import type { Probe } from '../engine/tablebase';
import {
  canMove,
  canShowThreat,
  initialState,
  isEngineTurn,
  isExploring,
  isLive,
  shown,
  shownPosition,
} from './state';
import type { Setup, Sideline, State } from './state';
import {
  REVIEW_MODES,
  Runner,
  claimIfWorthwhile,
  findBlunder,
  requestAt,
  reviewGame,
} from './tasks';
import type { ReviewMode } from './tasks';

export type Listener = (state: State, previous: State) => void;

export interface Services {
  readonly engine: SearchEngine;
  /** Current time in milliseconds. */
  readonly now: () => number;
  readonly random: () => number;
  readonly pause: (ms: number) => Promise<void>;
  /** Looks up positions in the endgame tables. */
  readonly probe?: Probe;
}

export interface Options {
  /** Number of lines the analysis shows. */
  readonly lines: number;
  readonly review: ReviewMode;
  /** Whether positions with few pieces may be looked up online. */
  readonly tablebase: boolean;
}

/** Keeps weak levels from answering before the player's piece has landed. */
const ANSWER_DELAY = 450;
const HINT_DEPTH = 18;
const THREAT_DEPTH = 16;
const DRAW_DEPTH = 14;
/** The computer does not discuss a draw before this many half-moves. */
const DRAW_MIN_PLIES = 30;
const DEFAULT_OPTIONS: Options = { lines: 3, review: 'quick', tablebase: false };

/** Findings about the position on the board, which expire as soon as it changes. */
const UNKNOWN = { hint: null, threat: null, table: null, lines: [] } as const;
/** Everything that expires with a change to the game itself. */
const CLEARED = { ...UNKNOWN, warning: null, review: null, notice: null } as const;

type Task = (isCurrent: () => boolean) => Promise<void>;

/** Runs the game: applies moves, keeps the clock and puts the engine to work. */
export class App {
  readonly #services: Services;
  readonly #listeners = new Set<Listener>();
  #engine: SearchEngine;
  #runner: Runner;
  #options = DEFAULT_OPTIONS;
  #state: State;
  /** Changes as soon as running background work becomes obsolete. */
  #task = 0;
  #paused = false;

  constructor(services: Services, state: State) {
    this.#services = services;
    this.#engine = services.engine;
    this.#runner = new Runner(services.engine);
    this.#state = state;
  }

  get state(): State {
    return this.#state;
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  configure(options: Options): void {
    const before = this.#options;
    this.#options = options;
    if (options.lines === before.lines && options.tablebase === before.tablebase) return;
    if (!this.#state.analysing) return;
    this.#update({ lines: [], table: null });
    this.#refresh();
  }

  /** Continues with another engine, which also takes over a search in progress. */
  useEngine(engine: SearchEngine): void {
    this.#interrupt();
    this.#engine = engine;
    this.#runner = new Runner(engine);
    if (!this.#paused) this.resume();
  }

  /** Imported games start from a prepared position and do not count in the statistics. */
  start(setup: Setup, imported?: Pick<State, 'game' | 'variations'>): void {
    this.#interrupt();
    this.#engine.newGame();
    this.#paused = false;
    const { chess960 } = setup;
    const position = chess960 === null ? startPosition() : chess960Position(chess960);
    const { game, variations } = imported ?? { game: newGame(position), variations: [] };
    this.#update({ ...initialState(setup, game), variations, assisted: imported !== undefined });
    this.#advance();
  }

  /** Stops clock and engine, for example while the player solves puzzles. */
  pause(): void {
    this.#interrupt();
    this.#paused = true;
    const { clock } = this.#state;
    if (clock) this.#update({ clock: pauseClock(clock, this.#services.now()) });
  }

  /** Continues a restored or paused game. */
  resume(): void {
    this.#paused = false;
    const { clock, game, warning } = this.#state;
    // The clock rests until the player has responded to the coach.
    if (warning) return;
    if (clock && !game.outcome && game.plies.length > 0) {
      this.#update({ clock: startClock(clock, positionOf(game).turn, this.#services.now()) });
    }
    this.#advance();
  }

  /** Plays a move in the game or, while exploring, on the analysis board. */
  play(move: Move): void {
    if (isExploring(this.#state)) {
      this.explore([moveToUci(move)]);
      return;
    }
    this.tick();
    if (!canMove(this.#state)) return;
    this.#interrupt();
    this.#commit(move);
    if (this.#state.setup.coach && isEngineTurn(this.#state)) {
      this.#work((isCurrent) => this.#checkMove(isCurrent));
    } else {
      this.#advance();
    }
  }

  /** Has to be called regularly, as the clock itself has no timer. */
  tick(): void {
    const { clock, game } = this.#state;
    if (!clock || game.outcome) return;
    const loser = flaggedColor(clock, this.#services.now());
    if (loser) this.#finish(flagFall(game, loser));
  }

  /** Plays a move although the coach advised against it. */
  keepMove(): void {
    const { warning, clock, game } = this.#state;
    if (!warning) return;
    this.#update({
      warning: null,
      clock: clock && startClock(clock, positionOf(game).turn, this.#services.now()),
    });
    this.#advance();
  }

  /** Returns to the player's previous decision, including the computer's answer. */
  takeBack(): void {
    const { setup, game, clock, sideline } = this.#state;
    if (sideline) {
      const line = takeBack(sideline.game);
      if (line.plies.length < sideline.from) return;
      this.#showSideline({ ...sideline, game: line, ply: line.plies.length });
      return;
    }
    if (game.outcome?.reason === 'timeout') return;
    const index = game.plies.findLastIndex(
      ({ move }) => setup.opponent === 'human' || move.color === setup.color,
    );
    if (index < 0) return;

    this.#interrupt();
    const now = this.#services.now();
    const earlier = takeBack(game, game.plies.length - index);
    const { turn } = positionOf(earlier);
    this.#update({
      ...CLEARED,
      game: earlier,
      variations: rebaseVariations(this.#state.variations, game, earlier),
      clock: clock && (index > 0 ? startClock(clock, turn, now) : pauseClock(clock, now)),
      ply: index,
      assisted: true,
    });
    this.#advance();
  }

  resign(): void {
    const { setup, game } = this.#state;
    if (game.outcome) return;
    const loser = setup.opponent === 'computer' ? setup.color : positionOf(game).turn;
    this.#finish(resign(game, loser));
  }

  /** @param announced Move that would bring about the claimed position. */
  claim(claim: Claim, announced?: Move): void {
    if (canMove(this.#state)) this.#finish(claimDraw(this.#state.game, claim, announced));
  }

  offerDraw(): void {
    const { setup, game } = this.#state;
    if (!canMove(this.#state)) return;
    if (setup.opponent === 'human') this.#finish(agreeDraw(game));
    else this.#work(() => this.#considerDraw());
  }

  /** Browses through the game without changing it. */
  goTo(ply: number): void {
    const { sideline } = this.#state;
    const current = shown(this.#state);
    const target = Math.min(current.game.plies.length, Math.max(0, ply));
    if (target === current.ply) return;
    const change = sideline ? { sideline: { ...sideline, ply: target } } : { ply: target };
    this.#update({ ...UNKNOWN, ...change });
    this.#refresh();
  }

  /** Opens the analysis board at the current position or returns to the game. */
  toggleSideline(): void {
    if (this.#state.sideline) {
      // Back in a running game the engine must not keep giving away its moves.
      this.#showSideline(null, this.#state.analysing && this.#state.game.outcome !== null);
      return;
    }
    if (this.#state.warning) return;
    const { game, ply } = this.#state;
    const line = takeBack(game, game.plies.length - ply);
    this.#showSideline({ game: line, ply, from: ply }, true);
  }

  /** Tries out moves in UCI notation. The game itself stays as it is. */
  explore(moves: readonly string[]): void {
    if (this.#state.warning) return;
    const { game, ply } = shown(this.#state);
    const following = game.plies[ply];
    if (moves.length === 1 && following && moveToUci(following.move) === moves[0]) {
      this.goTo(ply + 1);
      return;
    }

    let line = takeBack(game, game.plies.length - ply);
    for (const uci of moves) {
      const move = parseUci(positionOf(line), uci);
      if (!move) break;
      line = playMove({ ...line, outcome: null }, move);
    }
    const { sideline, analysing } = this.#state;
    const from = Math.min(ply, sideline?.from ?? ply);
    this.#showSideline({ game: line, ply: line.plies.length, from }, sideline ? analysing : true);
  }

  /** Puts a saved variation on the analysis board, right after its first move. */
  openVariation(variation: Variation): void {
    if (this.#state.warning) return;
    const { game } = this.#state;
    const { from } = variation;
    const line = withPlies(game, pathOf(game, variation));
    this.#showSideline({ game: line, ply: from + 1, from }, true);
  }

  removeVariation(variation: Variation): void {
    const variations = this.#state.variations.filter((other) => other !== variation);
    this.#update({ variations });
  }

  /** Shows what the opponent would play if it were their turn. */
  requestThreat(): void {
    if (canShowThreat(this.#state)) this.#work((isCurrent) => this.#findThreat(isCurrent));
  }

  requestHint(): void {
    if (canMove(this.#state)) this.#work((isCurrent) => this.#findHint(isCurrent));
  }

  toggleAnalysis(): void {
    const { analysing, assisted, game } = this.#state;
    // A thinking opponent is left alone, the analysis follows after its move.
    const busy = isEngineTurn(this.#state);
    if (!busy) this.#interrupt();
    this.#update({ analysing: !analysing, lines: [], assisted: assisted || !game.outcome });
    if (!busy) this.#advance();
  }

  review(): void {
    const { game, setup, sideline } = this.#state;
    if (sideline || game.plies.length === 0) return;
    if (!game.outcome && setup.opponent === 'computer') return;
    this.#work(() => this.#review(game));
  }

  /** Also lets the computer try again if the engine has failed. */
  dismissNotice(): void {
    this.#update({ notice: null });
    const { thinking, warning } = this.#state;
    if (isEngineTurn(this.#state) && !thinking && !warning) this.resume();
  }

  async #answer(isCurrent: () => boolean): Promise<void> {
    const { game, setup, clock } = this.#state;
    const { now, random, pause } = this.#services;
    const position = positionOf(game);
    const level = levelAt(setup.level);
    const left = clock ? timeLeft(clock, position.turn, now()) : Infinity;
    const limits = clock ? limitsWithClock(level, left, clock.control.increment) : level.limits;

    this.#update({ thinking: true, notice: null });
    const [result] = await Promise.all([
      this.#runner.run(requestAt(game, game.plies.length, limits)),
      pause(Math.min(ANSWER_DELAY, left / 10)),
    ]);
    if (!result || !isCurrent()) return;
    this.tick();
    if (!isCurrent()) return;

    const uci = pickMove(level, result, position.turn, random);
    const move = uci === null ? null : parseUci(position, uci);
    if (!move) throw new Error('Die Schach-Engine hat keinen gültigen Zug geliefert.');
    this.#update({ thinking: false });
    const drawn = claimIfWorthwhile(game, move, result.lines[0]?.score);
    if (drawn) {
      this.#finish(drawn);
      return;
    }
    this.#commit(move);
    this.#advance();
  }

  async #checkMove(isCurrent: () => boolean): Promise<void> {
    const { game, clock } = this.#state;
    const now = this.#services.now();
    this.#update({ thinking: true, clock: clock && pauseClock(clock, now) });
    const verdict = await findBlunder(this.#runner.runAll, game);
    if (!verdict || !isCurrent()) return;

    if (verdict !== 'fine') {
      this.#update({ thinking: false, warning: verdict, sideline: null, assisted: true });
      return;
    }
    const { turn } = positionOf(game);
    this.#update({ clock: clock && startClock(clock, turn, this.#services.now()) });
    this.#advance();
  }

  async #findHint(isCurrent: () => boolean): Promise<void> {
    const { game } = this.#state;
    const ply = game.plies.length;
    const result = await this.#runner.run(requestAt(game, ply, { depth: HINT_DEPTH }));
    if (!result || !isCurrent()) return;
    const move = result.best === null ? null : parseUci(positionOf(game), result.best);
    if (move && this.#state.ply === ply) {
      this.#update({ hint: { from: move.from, to: move.to }, assisted: true });
    }
    this.#advance();
  }

  async #findThreat(isCurrent: () => boolean): Promise<void> {
    const position = shownPosition(this.#state);
    const passed: Position = { ...position, turn: opposite(position.turn), enPassant: null };
    const result = await this.#runner.run({
      fen: toFen(passed),
      moves: [],
      turn: passed.turn,
      chess960: passed.chess960,
      depth: THREAT_DEPTH,
    });
    if (!result || !isCurrent() || shownPosition(this.#state) !== position) return;

    const move = result.best === null ? null : parseUci(passed, result.best);
    const { assisted, game } = this.#state;
    this.#update({
      threat: move && { from: move.from, to: move.to, san: moveToSan(passed, move) },
      notice: move ? null : 'Der Gegner hätte hier keinen Zug.',
      assisted: assisted || !game.outcome,
    });
    this.#advance();
  }

  async #considerDraw(): Promise<void> {
    const { game, setup } = this.#state;
    const result = await this.#runner.run(
      requestAt(game, game.plies.length, { depth: DRAW_DEPTH }),
    );
    if (!result) return;
    const score = result.lines[0]?.score;
    const chances = score ? chancesOf(score, opposite(setup.color)) : 50;
    if (game.plies.length >= DRAW_MIN_PLIES && chances <= 50) {
      this.#finish(agreeDraw(game));
      return;
    }
    this.#update({ notice: 'Der Computer lehnt das Remis ab.' });
    this.#advance();
  }

  async #analyse(isCurrent: () => boolean): Promise<void> {
    const { game, ply } = shown(this.#state);
    if (this.#options.tablebase) void this.#lookUp(positionOf(game, ply), isCurrent);
    await this.#runner.run(requestAt(game, ply, { lines: this.#options.lines }), (lines) => {
      this.#update({ lines });
    });
  }

  async #lookUp(position: Position, isCurrent: () => boolean): Promise<void> {
    const table = await this.#services.probe?.(position);
    if (table && isCurrent()) this.#update({ table });
  }

  async #review(game: Game): Promise<void> {
    this.#update({ ...UNKNOWN, analysing: false, review: null, progress: 0 });
    const { limits } = REVIEW_MODES[this.#options.review];
    const review = await reviewGame(this.#runner.runAll, game, limits, (progress) => {
      this.#update({ progress });
    });
    if (review) this.#update({ review, progress: null });
  }

  #update(change: Partial<State>): void {
    const previous = this.#state;
    this.#state = { ...previous, ...change };
    for (const listener of this.#listeners) listener(this.#state, previous);
  }

  #interrupt(): void {
    this.#task += 1;
    this.#runner.cancel();
    if (this.#state.thinking || this.#state.progress !== null) {
      this.#update({ thinking: false, progress: null });
    }
  }

  #work(task: Task): void {
    this.#interrupt();
    const id = this.#task;
    const isCurrent = (): boolean => this.#task === id;
    task(isCurrent).catch((error: unknown) => {
      if (!isCurrent()) return;
      const notice = error instanceof Error ? error.message : 'Unbekannter Fehler.';
      const { clock } = this.#state;
      // The computer must not lose on time because its engine has failed.
      const stopped = clock && isEngineTurn(this.#state);
      this.#update({
        thinking: false,
        progress: null,
        analysing: false,
        clock: stopped ? pauseClock(clock, this.#services.now()) : clock,
        notice,
      });
    });
  }

  /** Starts whatever has to happen next in the current state. */
  #advance(): void {
    if (this.#paused || this.#state.warning) return;
    if (isEngineTurn(this.#state)) this.#work((isCurrent) => this.#answer(isCurrent));
    else if (this.#state.analysing) this.#work((isCurrent) => this.#analyse(isCurrent));
  }

  /** Restarts the analysis after another position came on the board. */
  #refresh(): void {
    // A thinking opponent is left alone, the analysis follows after its move.
    if (this.#state.analysing && !isEngineTurn(this.#state)) this.#advance();
  }

  #showSideline(sideline: Sideline | null, analysing = this.#state.analysing): void {
    if (!isEngineTurn(this.#state)) this.#interrupt();
    const { assisted, game, variations } = this.#state;
    this.#update({
      ...UNKNOWN,
      sideline,
      analysing,
      variations: sideline ? addVariation(variations, game, sideline.game.plies) : variations,
      assisted: assisted || !game.outcome,
    });
    this.#refresh();
  }

  #commit(move: Move): void {
    const state = this.#state;
    const now = this.#services.now();
    const game = playMove(state.game, move);
    const clock = state.clock && pressClock(state.clock, move.color, now);
    this.#update({
      ...CLEARED,
      game,
      variations: rebaseVariations(state.variations, state.game, game),
      clock: clock && game.outcome ? pauseClock(clock, now) : clock,
      ply: isLive(state) ? game.plies.length : state.ply,
    });
  }

  #finish(game: Game): void {
    this.#interrupt();
    const { clock } = this.#state;
    this.#update({
      ...CLEARED,
      game,
      clock: clock && pauseClock(clock, this.#services.now()),
      ply: game.plies.length,
      sideline: null,
    });
    this.#advance();
  }
}
