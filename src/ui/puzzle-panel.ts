import type { PuzzleTrainer } from '../app/puzzle-trainer';
import { DIFFICULTIES } from '../app/puzzles';
import type { Difficulty, PuzzleState } from '../app/puzzles';
import { PUZZLE_THEMES } from '../core/puzzles';
import { create, createButton, setText } from './dom';
import { DIFFICULTY_NAMES, THEME_NAMES, describePuzzle } from './puzzle-text';
import { numberMoves } from './text';

const NOTE = 'Es zählt der erste Versuch. Aufgaben mit Tipp ändern deine Wertung nicht.';

function createSelect(
  title: string,
  options: readonly (readonly [value: string, label: string])[],
  selected: string,
): [field: HTMLElement, select: HTMLSelectElement] {
  const select = create('select');
  for (const [value, label] of options) {
    const option = create('option', '', label);
    option.value = value;
    select.append(option);
  }
  select.value = selected;
  return [create('label', 'field', title, select), select];
}

/** Takes the place of the game's panel while puzzles are being solved. */
export class PuzzlePanel {
  readonly element = create('aside', 'panel');
  readonly #trainer: PuzzleTrainer;
  readonly #status = create('p', 'puzzle-status');
  readonly #moves = create('p', 'puzzle-moves');
  readonly #details = create('p', 'note');
  readonly #rating = create('strong');
  readonly #change = create('span', 'puzzle-change');
  readonly #solved = create('strong');
  readonly #streak = create('strong');
  readonly #hint: HTMLButtonElement;
  readonly #solution: HTMLButtonElement;
  readonly #repeat: HTMLButtonElement;
  readonly #next: HTMLButtonElement;

  constructor(trainer: PuzzleTrainer, onLeave: () => void) {
    this.#trainer = trainer;
    this.#status.setAttribute('role', 'status');
    this.#hint = createButton('Tipp', () => trainer.requestHint());
    this.#solution = createButton('Lösung zeigen', () => trainer.showSolution());
    this.#repeat = createButton('Wiederholen', () => trainer.repeat());
    this.#next = createButton('', () => {
      if (trainer.state.phase === 'failed') void trainer.open();
      else trainer.next();
    });

    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'Taktikaufgaben');
    this.element.append(
      create('h2', '', 'Taktikaufgaben'),
      this.#status,
      this.#moves,
      this.#details,
      create('div', 'actions', this.#hint, this.#solution, this.#repeat, this.#next),
      this.#createScores(),
      ...this.#createChoices(),
      create('p', 'note', NOTE),
      createButton('Zurück zur Partie', onLeave),
    );
    this.render(trainer.state);
  }

  render(state: PuzzleState): void {
    const { phase, puzzle, game, feedback, change, progress } = state;
    if (puzzle) this.element.dataset.puzzle = puzzle.id;
    setText(this.#status, describePuzzle(state));
    this.#status.dataset.feedback = feedback ?? '';
    const sans = game?.plies.map(({ san }) => san) ?? [];
    setText(this.#moves, game ? numberMoves(game.start, sans).join(' ') : '');

    // Before the end the themes would give away what to look for.
    const themes = puzzle?.themes.map((theme) => THEME_NAMES[theme]) ?? [];
    const details = [`Schwierigkeit ${puzzle?.rating ?? ''}`, ...themes].join(' · ');
    setText(this.#details, phase === 'done' ? details : '');

    setText(this.#rating, String(progress.rating));
    setText(this.#change, change === null ? '' : `${change < 0 ? '−' : '+'}${Math.abs(change)}`);
    this.#change.classList.toggle('loss', change !== null && change < 0);
    setText(this.#solved, `${progress.solved} von ${progress.solved + progress.failed}`);
    setText(this.#streak, `${progress.streak} (beste ${progress.best})`);

    this.#hint.disabled = this.#solution.disabled = phase !== 'solve';
    this.#repeat.disabled = phase !== 'done';
    this.#next.disabled = phase !== 'done' && phase !== 'failed';
    this.#next.classList.toggle('primary', !this.#next.disabled);
    setText(this.#next, phase === 'failed' ? 'Erneut laden' : 'Nächste Aufgabe');
  }

  #createScores(): HTMLElement {
    return create(
      'div',
      'puzzle-scores',
      create('p', '', 'Wertung', create('span', '', this.#rating, ' ', this.#change)),
      create('p', '', 'Gelöst', this.#solved),
      create('p', '', 'Serie', this.#streak),
    );
  }

  #createChoices(): HTMLElement[] {
    const { options } = this.#trainer.state;
    const difficulties = Object.keys(DIFFICULTIES) as Difficulty[];
    const [themeField, theme] = createSelect(
      'Thema',
      [['', 'Alle Themen'], ...PUZZLE_THEMES.map((id) => [id, THEME_NAMES[id]] as const)],
      options.theme ?? '',
    );
    const [difficultyField, difficulty] = createSelect(
      'Schwierigkeit',
      difficulties.map((id) => [id, DIFFICULTY_NAMES[id]] as const),
      options.difficulty,
    );
    const apply = (): void => {
      this.#trainer.configure({
        theme: PUZZLE_THEMES.find((id) => id === theme.value) ?? null,
        difficulty: difficulties.find((id) => id === difficulty.value) ?? 'matched',
      });
    };
    theme.addEventListener('change', apply);
    difficulty.addEventListener('change', apply);
    return [themeField, difficultyField];
  }
}
