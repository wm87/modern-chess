import type { App } from '../app/app';
import { canMove, canShowThreat, shown } from '../app/state';
import type { State } from '../app/state';
import { announcedClaims, gameStatus } from '../core/game';
import type { AnnouncedClaim, Game } from '../core/game';
import type { Claim } from '../core/status';
import { openClaims, openConfirm } from './dialogs';
import { create, createButton } from './dom';
import { CLAIM_NAMES } from './text';

interface Claims {
  readonly game: Game;
  /** Draw that can be claimed as the position stands. */
  readonly now: Claim | undefined;
  readonly announced: readonly AnnouncedClaim[];
}

/** Buttons for browsing through the game and for everything besides moving. */
export class Controls {
  readonly element = create('div', 'controls');
  readonly #app: App;
  readonly #first: HTMLButtonElement;
  readonly #previous: HTMLButtonElement;
  readonly #next: HTMLButtonElement;
  readonly #last: HTMLButtonElement;
  readonly #undo: HTMLButtonElement;
  readonly #hint: HTMLButtonElement;
  readonly #threat: HTMLButtonElement;
  readonly #analysis: HTMLButtonElement;
  readonly #board: HTMLButtonElement;
  readonly #review: HTMLButtonElement;
  readonly #draw: HTMLButtonElement;
  readonly #resign: HTMLButtonElement;
  #claims: Claims | null = null;

  constructor(app: App) {
    this.#app = app;
    this.#first = this.#createStep('⏮', 'Zum Anfang', () => 0);
    this.#previous = this.#createStep('◀', 'Einen Zug zurück', (ply) => ply - 1);
    this.#next = this.#createStep('▶', 'Einen Zug vor', (ply) => ply + 1);
    this.#last = this.#createStep('⏭', 'Zur letzten Stellung', (_, count) => count);

    this.#undo = createButton('Zurücknehmen', () => {
      app.takeBack();
    });
    this.#hint = createButton('Tipp', () => {
      app.requestHint();
    });
    this.#threat = createButton('Was droht?', () => {
      app.requestThreat();
    });
    this.#analysis = createButton('Analyse', () => {
      app.toggleAnalysis();
    });
    this.#board = createButton('Analysebrett', () => {
      app.toggleSideline();
    });
    this.#review = createButton('Auswerten', () => {
      app.review();
    });
    this.#draw = createButton('Remis anbieten', () => {
      this.#requestDraw();
    });
    this.#resign = createButton('Aufgeben', () => {
      openConfirm('Partie wirklich aufgeben?', 'Aufgeben', () => {
        app.resign();
      });
    });

    this.element.append(
      create('div', 'steps', this.#first, this.#previous, this.#next, this.#last),
      create(
        'div',
        'actions',
        this.#undo,
        this.#hint,
        this.#threat,
        this.#analysis,
        this.#board,
        this.#review,
        this.#draw,
        this.#resign,
      ),
    );
  }

  render(state: State): void {
    const { game, setup, analysing, progress, sideline, warning } = state;
    const { ply, game: visible } = shown(state);
    const movable = canMove(state);
    this.#first.disabled = this.#previous.disabled = ply === 0;
    this.#last.disabled = this.#next.disabled = ply === visible.plies.length;

    const own = game.plies.some(
      ({ move }) => setup.opponent === 'human' || move.color === setup.color,
    );
    this.#undo.disabled = sideline
      ? sideline.game.plies.length <= sideline.from
      : !own || game.outcome?.reason === 'timeout';
    this.#hint.disabled = !movable;
    this.#threat.disabled = !canShowThreat(state);
    this.#analysis.setAttribute('aria-pressed', String(analysing));
    this.#board.disabled = warning !== null;
    this.#board.textContent = sideline ? 'Zurück zur Partie' : 'Analysebrett';
    this.#board.classList.toggle('primary', sideline !== null);
    this.#review.disabled =
      sideline !== null ||
      game.plies.length === 0 ||
      progress !== null ||
      (!game.outcome && setup.opponent === 'computer');
    this.#resign.disabled = game.outcome !== null || game.plies.length === 0;

    const { now, announced } = this.#claimsOf(game);
    const claimable = movable && (now !== undefined || announced.length > 0);
    const claimText = now ? CLAIM_NAMES[now] : 'Remis reklamieren …';
    this.#draw.disabled = !movable;
    this.#draw.textContent = claimable ? claimText : 'Remis anbieten';
    this.#draw.classList.toggle('primary', claimable);
  }

  /** Remembers the result, as the analysis redraws several times a second. */
  #claimsOf(game: Game): Claims {
    if (this.#claims?.game !== game) {
      const [now] = gameStatus(game).claims;
      this.#claims = { game, now, announced: announcedClaims(game) };
    }
    return this.#claims;
  }

  #createStep(
    symbol: string,
    label: string,
    target: (ply: number, count: number) => number,
  ): HTMLButtonElement {
    const button = createButton(symbol, () => {
      const { ply, game } = shown(this.#app.state);
      this.#app.goTo(target(ply, game.plies.length));
    });
    button.setAttribute('aria-label', label);
    button.title = label;
    return button;
  }

  #requestDraw(): void {
    const { game, setup } = this.#app.state;
    const { now, announced } = this.#claimsOf(game);
    if (now) {
      this.#app.claim(now);
    } else if (announced.length > 0) {
      openClaims(announced, ({ claim, move }) => {
        this.#app.claim(claim, move);
      });
    } else if (setup.opponent === 'human') {
      openConfirm('Einigen sich beide auf Remis?', 'Remis vereinbaren', () => {
        this.#app.offerDraw();
      });
    } else {
      this.#app.offerDraw();
    }
  }
}
