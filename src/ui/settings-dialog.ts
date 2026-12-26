import { REVIEW_MODES } from '../app/tasks';
import type { ReviewMode } from '../app/tasks';
import { isIsolated, maxThreads } from '../engine/browser';
import type { EngineOptions } from '../engine/browser';
import { footer, openDialog } from './dialogs';
import { create, createButton } from './dom';
import { HASH_SIZES, MAX_LINES, THEMES, THEME_IDS } from './preferences';
import type { Preferences } from './preferences';

type Choice<T> = readonly [value: T, label: string];

const EDITIONS: readonly Choice<EngineOptions['edition']>[] = [
  ['auto', 'Automatisch (voll ab Stufe 10)'],
  ['compact', 'Kompakt (2 MB, startet sofort)'],
  ['full', 'Voll (94 MB, stärkste Bewertung)'],
];
const THREAD_COUNTS = [1, 2, 4, 6, 8, 12, 16, 24, 32];

function createSelect<T>(
  title: string,
  choices: readonly Choice<T>[],
  selected: T,
  onChange: (value: T) => void,
): HTMLElement {
  const select = create('select');
  choices.forEach(([value, label], index) => {
    const option = create('option', '', label);
    option.value = String(index);
    option.selected = value === selected;
    select.append(option);
  });
  select.addEventListener('change', () => {
    const choice = choices[Number(select.value)];
    if (choice) onChange(choice[0]);
  });
  return create('label', 'field', title, select);
}

function createCheckbox(
  title: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
): HTMLElement {
  const input = create('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => {
    onChange(input.checked);
  });
  return create('label', 'option', input, title);
}

function createThemes(selected: string, onChange: (change: Partial<Preferences>) => void) {
  const options = THEME_IDS.map((id) => {
    const { name, light, dark } = THEMES[id];
    const input = create('input');
    input.type = 'radio';
    input.name = 'theme';
    input.checked = id === selected;
    input.addEventListener('change', () => {
      onChange({ theme: id });
    });
    const swatch = create('span', 'swatch');
    swatch.style.background = `linear-gradient(135deg, ${light} 50%, ${dark} 50%)`;
    return create('label', 'option', input, swatch, name);
  });
  return create('fieldset', '', create('legend', '', 'Brettfarben'), ...options);
}

function createEngineFields(
  { edition, threads, hash }: Preferences,
  onChange: (change: Partial<Preferences>) => void,
): HTMLElement[] {
  if (!isIsolated()) {
    const text = 'Dieser Server erlaubt Stockfish nur in der kompakten Ausgabe auf einem Kern.';
    return [create('p', 'note', text)];
  }
  const counts = THREAD_COUNTS.filter((count) => count <= maxThreads());
  const threadChoices: Choice<number | null>[] = [
    [null, 'Automatisch'],
    ...counts.map((count) => [count, String(count)] as const),
  ];
  return [
    createSelect('Ausgabe von Stockfish', EDITIONS, edition, (value) => {
      onChange({ edition: value });
    }),
    createSelect('Prozessorkerne', threadChoices, threads, (value) => {
      onChange({ threads: value });
    }),
    createSelect(
      'Arbeitsspeicher',
      HASH_SIZES.map((size) => [size, `${size} MB`] as const),
      hash,
      (value) => {
        onChange({ hash: value });
      },
    ),
  ];
}

export function openSettings(
  preferences: Preferences,
  onChange: (change: Partial<Preferences>) => void,
): void {
  const { theme, sound, arrows, lines, review, tablebase } = preferences;
  const modes = Object.keys(REVIEW_MODES) as ReviewMode[];
  const dialog = openDialog(
    'Einstellungen',
    createThemes(theme, onChange),
    createCheckbox('Töne abspielen', sound, (checked) => {
      onChange({ sound: checked });
    }),
    createCheckbox('Beste Züge als Pfeile zeigen', arrows, (checked) => {
      onChange({ arrows: checked });
    }),
    createSelect(
      'Varianten in der Analyse',
      Array.from({ length: MAX_LINES }, (_, index) => [index + 1, String(index + 1)] as const),
      lines,
      (value) => {
        onChange({ lines: value });
      },
    ),
    createSelect(
      'Auswertung ganzer Partien',
      modes.map((mode) => [mode, REVIEW_MODES[mode].name] as const),
      review,
      (value) => {
        onChange({ review: value });
      },
    ),
    ...createEngineFields(preferences, onChange),
    createCheckbox('Endspieldatenbank online abfragen', tablebase, (checked) => {
      onChange({ tablebase: checked });
    }),
    create(
      'p',
      'note',
      'Sendet in der Analyse Stellungen mit höchstens 7 Figuren an den Server von Lichess.',
    ),
    footer(
      createButton(
        'Fertig',
        () => {
          dialog.close();
        },
        'button primary',
      ),
    ),
  );
}
