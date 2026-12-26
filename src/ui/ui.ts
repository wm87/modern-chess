import type { App } from '../app/app';
import type { PuzzleTrainer } from '../app/puzzle-trainer';
import type { PuzzleState } from '../app/puzzles';
import { shown, shownPosition } from '../app/state';
import type { Setup, State } from '../app/state';
import { importGame, recordResult, saveGame } from '../app/storage';
import type { Statistics } from '../app/storage';
import { toFen } from '../core/fen';
import { positionOf } from '../core/game';
import type { Game } from '../core/game';
import { legalMoves } from '../core/moves';
import { findOpening } from '../core/openings';
import type { OpeningBook } from '../core/openings';
import { toPgn } from '../core/pgn';
import { parseSquare } from '../core/squares';
import type { Move, Position } from '../core/types';
import type { EngineOptions } from '../engine/browser';
import type { BoardScene } from '../scene/board-scene';
import { AnalysisPanel, ScoreBar } from './analysis-panel';
import { arrowsFor, isSameArrows } from './arrows';
import { gameContent, puzzleContent } from './board-content';
import type { BoardContent } from './board-content';
import { Controls } from './controls';
import { openPromotion, openStatistics } from './dialogs';
import { create, createButton, setText } from './dom';
import { EndCard } from './end-card';
import { openExchange } from './exchange-dialog';
import { openNewGame } from './game-dialogs';
import { HtmlBoard } from './html-board';
import { Message } from './message';
import { MoveList } from './move-list';
import { PlayerBar, playerName } from './player-bar';
import { THEMES, readPreferences } from './preferences';
import type { Memory, Preferences } from './preferences';
import { PuzzlePanel } from './puzzle-panel';
import { ReviewPanel } from './review-panel';
import { Selection } from './selection';
import { openSettings } from './settings-dialog';
import { Sound } from './sound';
import type { Cue } from './sound';
import type { Arrow } from './stage';
import { VariationList } from './variation-list';

function cueForMove(game: Game | null, previous: Game | null): Cue | null {
  if (game?.plies.length !== (previous?.plies.length ?? 0) + 1) return null;
  const last = game.plies.at(-1);
  if (last?.san.endsWith('+')) return 'check';
  return last?.move.captured ? 'capture' : 'move';
}

function cueFor(state: State, previous: State): Cue | null {
  if (state.game.outcome && !previous.game.outcome) return 'end';
  if (previous.sideline && !state.sideline) return null;
  return cueForMove(shown(state).game, shown(previous).game);
}

const cueForPuzzle = (state: PuzzleState, previous: PuzzleState): Cue | null =>
  state.feedback === 'solved' && previous.feedback !== 'solved'
    ? 'solved'
    : cueForMove(state.game, previous.game);

const sitsAsBlack = ({ opponent, color }: Setup): boolean =>
  opponent === 'computer' && color === 'b';

/** Connects the game with everything visible on the page. */
export class Ui {
  readonly element = create('div', 'app');
  readonly #app: App;
  readonly #trainer: PuzzleTrainer;
  readonly #memory: Memory;
  readonly #now: () => number;
  readonly #replaceEngine: (options: EngineOptions) => void;
  readonly #sound = new Sound();
  readonly #selection: Selection;
  readonly #flat: HtmlBoard;
  readonly #stage = create('div', 'stage');
  readonly #scoreBar = new ScoreBar();
  readonly #top = new PlayerBar();
  readonly #bottom = new PlayerBar();
  readonly #opening = create('p', 'opening');
  readonly #message: Message;
  readonly #moves: MoveList;
  readonly #analysis: AnalysisPanel;
  readonly #review: ReviewPanel;
  readonly #variations: VariationList;
  readonly #controls: Controls;
  readonly #endCard: EndCard;
  readonly #panel = create('aside', 'panel');
  readonly #puzzlePanel: PuzzlePanel;
  readonly #puzzleButton: HTMLButtonElement;
  readonly #viewButton: HTMLButtonElement;
  readonly #cameraButton: HTMLButtonElement;
  #scene: BoardScene | null = null;
  #preferences: Preferences;
  #book: OpeningBook = {};
  #flipped: boolean;
  #solving = false;
  #puzzleFlipped = false;
  /** Position the selectable moves belong to, `null` while the board is locked. */
  #playable: Position | null = null;
  #arrows: readonly Arrow[] = [];

  constructor(
    app: App,
    trainer: PuzzleTrainer,
    memory: Memory,
    now: () => number,
    replaceEngine: (options: EngineOptions) => void = () => undefined,
  ) {
    this.#app = app;
    this.#trainer = trainer;
    this.#memory = memory;
    this.#now = now;
    this.#replaceEngine = replaceEngine;
    this.#preferences = readPreferences(memory.read('preferences'));
    this.#flipped = sitsAsBlack(app.state.setup);

    this.#selection = new Selection(
      (moves) => {
        const [move] = moves;
        if (moves.length > 1) openPromotion(moves, (chosen) => this.#play(chosen));
        else if (move) this.#play(move);
      },
      () => this.#renderBoard(),
    );
    this.#flat = new HtmlBoard(this.#selection);
    const goTo = (ply: number): void => app.goTo(ply);
    this.#moves = new MoveList(goTo);
    this.#analysis = new AnalysisPanel((moves) => app.explore(moves));
    this.#review = new ReviewPanel({
      goTo,
      exploreFrom: (ply, moves) => {
        app.goTo(ply);
        app.explore(moves);
      },
    });
    this.#variations = new VariationList(app);
    this.#controls = new Controls(app);
    this.#message = new Message(app);
    this.#endCard = new EndCard(app);
    this.#puzzlePanel = new PuzzlePanel(trainer, () => this.togglePuzzles());
    this.#puzzleButton = createButton('Aufgaben', () => this.togglePuzzles());
    this.#viewButton = createButton('', () => this.toggleView());
    this.#cameraButton = createButton('Kamera zurücksetzen', () => this.#scene?.resetCamera());

    this.#build();
    this.#showPuzzles(false);
    this.#applyPreferences();
    app.subscribe((state, previous) => this.#update(state, previous));
    trainer.subscribe((state, previous) => this.#updatePuzzle(state, previous));
    this.#render(app.state, null);
  }

  setBook(book: OpeningBook): void {
    this.#book = book;
    this.#renderOpening(this.#app.state);
    this.#analysis.render(this.#app.state, book);
  }

  /** Has to be called several times a second to keep the clocks going. */
  tick(): void {
    this.#app.tick();
    this.#top.tick(this.#app.state, this.#now());
    this.#bottom.tick(this.#app.state, this.#now());
  }

  save(): void {
    this.#memory.write('game', saveGame(this.#app.state, this.#now()));
  }

  openNewGame(): void {
    openNewGame(this.#app.state.setup, (setup) => {
      this.#app.start(setup);
    });
  }

  /** Whether puzzles are on the board instead of the game. */
  get solving(): boolean {
    return this.#solving;
  }

  /** The game waits with its clock stopped while puzzles are being solved. */
  togglePuzzles(): void {
    this.#endCard.hide();
    if (this.#solving) {
      this.#showPuzzles(false);
      this.#app.resume();
    } else {
      this.#app.pause();
      this.#showPuzzles(true);
      void this.#trainer.open();
    }
    this.#renderBoard();
  }

  requestHint(): void {
    if (this.#solving) this.#trainer.requestHint();
    else this.#app.requestHint();
  }

  flip(): void {
    if (this.#solving) {
      this.#puzzleFlipped = !this.#puzzleFlipped;
      this.#renderBoard();
      return;
    }
    this.#flipped = !this.#flipped;
    this.#render(this.#app.state, null);
  }

  toggleView(): void {
    this.#setPreferences({ view: this.#preferences.view === '3d' ? '2d' : '3d' });
  }

  /** Closes the message about the end of the game and lifts the selection. */
  dismiss(): void {
    this.#endCard.hide();
    this.#selection.clear();
  }

  #play(move: Move): void {
    if (this.#solving) this.#trainer.play(move);
    else this.#app.play(move);
  }

  #showPuzzles(solving: boolean): void {
    this.#solving = solving;
    this.element.dataset.mode = solving ? 'puzzles' : 'game';
    this.#panel.hidden = solving;
    this.#puzzlePanel.element.hidden = !solving;
    this.#puzzleButton.setAttribute('aria-pressed', String(solving));
  }

  #updatePuzzle(state: PuzzleState, previous: PuzzleState): void {
    if (state.puzzle !== previous.puzzle) {
      // The opponent makes the first move, the player sits at the bottom.
      this.#puzzleFlipped = state.game?.start.turn === 'w';
    }
    this.#puzzlePanel.render(state);
    if (!this.#solving) return;
    const cue = cueForPuzzle(state, previous);
    if (cue) this.#sound.play(cue);
    this.#renderBoard();
  }

  #openExchange(): void {
    const { state } = this.#app;
    openExchange({
      pgn: this.#exportPgn(state),
      fen: toFen(shownPosition(state)),
      onImport: (text, againstComputer) => {
        const imported = importGame(text, againstComputer);
        this.#app.start(
          {
            ...state.setup,
            opponent: againstComputer ? 'computer' : 'human',
            color: positionOf(imported.game).turn,
            time: null,
            chess960: null,
          },
          imported,
        );
      },
    });
  }

  #exportPgn(state: State): string {
    const opening = findOpening(this.#book, state.game);
    const today = new Date();
    const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
      .map((part) => String(part).padStart(2, '0'))
      .join('.');
    return toPgn(
      state.game,
      {
        Event: 'Freie Partie',
        Site: 'Modern Chess',
        Date: date,
        White: playerName(state, 'w'),
        Black: playerName(state, 'b'),
        ...(opening ? { ECO: opening.eco, Opening: opening.name } : {}),
      },
      state.variations,
    );
  }

  #statistics(): Statistics {
    try {
      const saved: unknown = JSON.parse(this.#memory.read('statistics') ?? '{}');
      return typeof saved === 'object' && saved !== null ? (saved as Statistics) : {};
    } catch {
      return {};
    }
  }

  #setPreferences(change: Partial<Preferences>): void {
    const before = this.#preferences;
    const after = { ...before, ...change };
    this.#preferences = after;
    this.#memory.write('preferences', JSON.stringify(after));
    if (after.theme !== before.theme) this.#scene?.setColors(THEMES[after.theme]);
    this.#applyPreferences();
    this.#render(this.#app.state, null);
    if (
      after.edition !== before.edition ||
      after.threads !== before.threads ||
      after.hash !== before.hash
    ) {
      this.#replaceEngine(after);
    }
  }

  #applyPreferences(): void {
    const { view, theme, sound, lines } = this.#preferences;
    const colors = THEMES[theme];
    this.#sound.enabled = sound;
    this.element.style.setProperty('--square-light', colors.light);
    this.element.style.setProperty('--square-dark', colors.dark);
    // Reserves the space, so that nothing jumps while the lines are being replaced.
    this.element.style.setProperty('--lines', String(lines));
    this.#app.configure(this.#preferences);
    this.#showView(view);
    if (view === '3d' && !this.#scene) void this.#loadScene();
  }

  #showView(view: Preferences['view']): void {
    const { dataset } = this.#stage;
    const ready = view === '2d' || this.#scene !== null;
    // Only a flat board that is already in use stays until the 3D scene is ready.
    // Otherwise it would flash up every time the page loads.
    dataset.view = ready ? view : dataset.view === '2d' ? '2d' : 'loading';
    this.#viewButton.textContent = view === '3d' ? '2D-Brett' : '3D-Brett';
    this.#cameraButton.hidden = view === '2d';
    if (dataset.view === '3d') this.#renderBoard();
  }

  async #loadScene(): Promise<void> {
    try {
      const { BoardScene } = await import('../scene/board-scene');
      if (this.#scene) return;
      this.#scene = new BoardScene(this.#selection, THEMES[this.#preferences.theme]);
      this.#stage.append(this.#scene.element);
      this.#showView(this.#preferences.view);
    } catch {
      // Without WebGL the flat board remains, which offers the same functions.
      this.#preferences = { ...this.#preferences, view: '2d' };
      this.#showView('2d');
    }
  }

  #build(): void {
    const header = create(
      'header',
      'header',
      create('h1', '', 'Modern Chess'),
      create(
        'nav',
        'menu',
        createButton('Neue Partie', () => this.openNewGame(), 'button primary'),
        this.#puzzleButton,
        this.#viewButton,
        createButton('Brett drehen', () => this.flip()),
        this.#cameraButton,
        createButton('PGN / FEN', () => this.#openExchange()),
        createButton('Statistik', () => {
          openStatistics(this.#statistics(), () => this.#memory.write('statistics', '{}'));
        }),
        createButton('Einstellungen', () => {
          openSettings(this.#preferences, (change) => this.#setPreferences(change));
        }),
      ),
    );

    this.#stage.append(
      create('p', 'loading', '3D-Brett wird geladen …'),
      this.#flat.element,
      this.#endCard.element,
    );
    // The hidden flat board handles the keyboard, the 3D board shows the focus.
    this.#flat.element.addEventListener('focusin', ({ target }) => {
      const focused = target instanceof HTMLElement && target.matches(':focus-visible');
      this.#scene?.setCursor(focused ? parseSquare(target.dataset.square ?? '') : null);
    });
    this.#flat.element.addEventListener('focusout', () => this.#scene?.setCursor(null));

    const table = create(
      'section',
      'table',
      this.#top.element,
      create('div', 'board-row', this.#scoreBar.element, this.#stage),
      this.#bottom.element,
    );
    table.setAttribute('aria-label', 'Spielbrett');
    this.#panel.append(
      this.#message.element,
      this.#opening,
      this.#analysis.element,
      this.#moves.element,
      this.#variations.element,
      this.#controls.element,
      this.#review.element,
    );
    const main = create('main', 'main', table, this.#panel, this.#puzzlePanel.element);
    this.element.append(header, main);
  }

  #update(state: State, previous: State): void {
    if (state.setup !== previous.setup) {
      this.#showPuzzles(false);
      this.#flipped = sitsAsBlack(state.setup);
    } else {
      const cue = cueFor(state, previous);
      if (cue) this.#sound.play(cue);
      if (state.game.outcome && !previous.game.outcome) {
        const statistics = recordResult(this.#statistics(), state);
        this.#memory.write('statistics', JSON.stringify(statistics));
      }
    }
    this.#render(state, previous);
    if (
      state.game !== previous.game ||
      state.clock !== previous.clock ||
      state.variations !== previous.variations
    ) {
      this.save();
    }
  }

  /** Without a previous state everything is drawn again. */
  #render(state: State, previous: State | null): void {
    const now = this.#now();
    this.#top.render(state, this.#flipped ? 'w' : 'b', now);
    this.#bottom.render(state, this.#flipped ? 'b' : 'w', now);
    this.#scoreBar.render(state, this.#flipped);
    this.#message.render(state, previous);
    this.#endCard.render(state, previous);
    this.#variations.render(state, previous);
    this.#controls.render(state);
    this.#analysis.render(state, this.#book);
    if (
      state.review !== previous?.review ||
      state.progress !== previous.progress ||
      state.ply !== previous.ply ||
      state.sideline !== previous.sideline
    ) {
      this.#review.render(state);
    }

    const { arrows: wanted } = this.#preferences;
    const arrows = arrowsFor(wanted ? state : { ...state, lines: [], review: null });
    const sameArrows = isSameArrows(arrows, this.#arrows);
    this.#arrows = arrows;
    if (
      !sameArrows ||
      state.game !== previous?.game ||
      state.ply !== previous.ply ||
      state.sideline !== previous.sideline ||
      state.analysing !== previous.analysing ||
      state.hint !== previous.hint ||
      state.review !== previous.review ||
      state.warning !== previous.warning
    ) {
      this.#moves.render(state);
      this.#renderOpening(state);
      this.#renderBoard();
    }
  }

  #renderOpening(state: State): void {
    const { game, ply } = shown(state);
    const opening = findOpening(this.#book, game, ply);
    const { chess960 } = state.setup;
    const variant = chess960 === null ? '' : `Schach960 · Startstellung ${chess960}`;
    setText(this.#opening, opening ? `${opening.eco} · ${opening.name}` : variant);
  }

  /** Until the first puzzle has been loaded, the game stays visible but locked. */
  #content(): BoardContent {
    const game = gameContent(this.#app.state, this.#flipped, this.#arrows);
    if (!this.#solving) return game;
    return puzzleContent(this.#trainer.state, this.#puzzleFlipped) ?? { ...game, playable: false };
  }

  #renderBoard(): void {
    const { playable, ...content } = this.#content();
    const position = playable ? content.position : null;
    if (position !== this.#playable) {
      this.#playable = position;
      this.#selection.setLegal(position ? legalMoves(position) : []);
    }

    const view = { ...content, ...this.#selection.view };
    this.#flat.render(view);
    if (this.#stage.dataset.view === '3d') this.#scene?.render(view);
  }
}
