import type { Setup } from '../app/state';
import { CHESS960_COUNT } from '../core/chess960';
import type { TimeControl } from '../core/clock';
import type { Color } from '../core/types';
import { LEVELS } from '../engine/levels';
import type { Tier } from '../engine/levels';
import { openDialog } from './dialogs';
import { create, createButton } from './dom';

const minutes = (initial: number, increment = 0): TimeControl => ({
  initial: initial * 60_000,
  increment: increment * 1000,
});

const TIMES: readonly { readonly label: string; readonly time: TimeControl | null }[] = [
  { label: 'Ohne Uhr', time: null },
  { label: 'Bullet · 1 Minute', time: minutes(1) },
  { label: 'Blitz · 3 Minuten + 2 Sekunden', time: minutes(3, 2) },
  { label: 'Blitz · 5 Minuten', time: minutes(5) },
  { label: 'Schnellschach · 10 Minuten + 5 Sekunden', time: minutes(10, 5) },
  { label: 'Schnellschach · 15 Minuten + 10 Sekunden', time: minutes(15, 10) },
  { label: 'Klassisch · 90 Minuten + 30 Sekunden', time: minutes(90, 30) },
];

type Choice = readonly [value: string, label: string];

function createChoices(name: string, title: string, choices: readonly Choice[], chosen: string) {
  const labels = choices.map(([value, label]) => {
    const input = create('input');
    input.type = 'radio';
    input.name = name;
    input.value = value;
    input.checked = value === chosen;
    return create('label', 'option', input, label);
  });
  return create('fieldset', '', create('legend', '', title), ...labels);
}

function createLevelSelect(selected: number): HTMLSelectElement {
  const select = create('select');
  select.name = 'level';
  const groups = new Map<Tier, HTMLOptGroupElement>();
  LEVELS.forEach(({ name, tier }, index) => {
    let group = groups.get(tier);
    if (!group) {
      group = create('optgroup');
      group.label = tier;
      groups.set(tier, group);
      select.append(group);
    }
    const option = create('option', '', `${index + 1}. ${name}`);
    option.value = String(index);
    group.append(option);
  });
  select.value = String(selected);
  return select;
}

function createTimeSelect(selected: TimeControl | null): HTMLSelectElement {
  const select = create('select');
  select.name = 'time';
  TIMES.forEach(({ label, time }, index) => {
    const option = create('option', '', label);
    option.value = String(index);
    option.selected =
      time?.initial === selected?.initial && time?.increment === selected?.increment;
    select.append(option);
  });
  return select;
}

function readChess960(data: FormData): number | null {
  if (data.get('variant') !== 'chess960') return null;
  const wish = data.get('number');
  if (typeof wish === 'string' && wish !== '') return Number(wish);
  return Math.floor(Math.random() * CHESS960_COUNT);
}

export function openNewGame(setup: Setup, onStart: (setup: Setup) => void): void {
  const opponent = createChoices(
    'opponent',
    'Gegner',
    [
      ['computer', 'Computer'],
      ['human', 'Zu zweit an diesem Gerät'],
    ],
    setup.opponent,
  );
  const color = createChoices(
    'color',
    'Deine Farbe',
    [
      ['w', 'Weiß'],
      ['b', 'Schwarz'],
      ['random', 'Zufall'],
    ],
    setup.color,
  );
  const level = createLevelSelect(setup.level);
  const hint = create('p', 'note');
  const coach = create('input');
  coach.type = 'checkbox';
  coach.name = 'coach';
  coach.checked = setup.coach;
  const computerOnly = create(
    'div',
    'dialog-group',
    create('label', 'field', 'Spielstärke', level),
    hint,
    color,
    create('label', 'option', coach, 'Trainer: vor groben Fehlern warnen'),
  );
  const variant = createChoices(
    'variant',
    'Startstellung',
    [
      ['classic', 'Klassisch'],
      ['chess960', 'Schach960'],
    ],
    setup.chess960 === null ? 'classic' : 'chess960',
  );
  const number = create('input');
  number.type = 'number';
  number.name = 'number';
  number.min = '0';
  number.max = String(CHESS960_COUNT - 1);
  number.placeholder = 'zufällig';
  const chess960Only = create(
    'div',
    'dialog-group',
    create('label', 'field', `Nummer der Stellung (0 bis ${CHESS960_COUNT - 1})`, number),
    create('p', 'note', 'Zum Rochieren ziehst du den König auf den eigenen Turm.'),
  );
  const start = create('button', 'button primary', 'Partie starten');
  start.type = 'submit';
  const cancel = createButton('Abbrechen', () => {
    dialog.close();
  });

  const form = create(
    'form',
    'dialog-group',
    opponent,
    computerOnly,
    variant,
    chess960Only,
    create('label', 'field', 'Bedenkzeit', createTimeSelect(setup.time)),
    create('div', 'dialog-footer', cancel, start),
  );
  const refresh = (): void => {
    const data = new FormData(form);
    computerOnly.hidden = data.get('opponent') === 'human';
    chess960Only.hidden = data.get('variant') !== 'chess960';
    // An invalid number in a hidden field would block the form without a message.
    number.disabled = chess960Only.hidden;
    hint.textContent = LEVELS[Number(level.value)]?.hint ?? '';
  };
  form.addEventListener('change', refresh);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const wish = data.get('color');
    const side: Color =
      wish === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : wish === 'b' ? 'b' : 'w';
    dialog.close();
    onStart({
      opponent: data.get('opponent') === 'human' ? 'human' : 'computer',
      color: side,
      level: Number(data.get('level')),
      time: TIMES[Number(data.get('time'))]?.time ?? null,
      coach: data.has('coach'),
      chess960: readChess960(data),
    });
  });
  refresh();
  const dialog = openDialog('Neue Partie', form);
}
