import type { Statistics } from '../app/storage';
import type { AnnouncedClaim } from '../core/game';
import type { Move, PromotionType } from '../core/types';
import { LEVELS } from '../engine/levels';
import { create, createButton } from './dom';
import { PIECE_NAMES, germanSan } from './text';

export function openDialog(title: string, ...content: (Node | string)[]): HTMLDialogElement {
  const dialog = create('dialog', 'dialog', create('h2', '', title), ...content);
  dialog.setAttribute('aria-label', title);
  dialog.addEventListener('close', () => {
    dialog.remove();
  });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export const footer = (...buttons: HTMLElement[]): HTMLElement =>
  create('div', 'dialog-footer', ...buttons);

/** Asks before something that cannot be undone. */
export function openConfirm(title: string, action: string, onConfirm: () => void): void {
  const dialog = openDialog(
    title,
    footer(
      createButton('Abbrechen', () => {
        dialog.close();
      }),
      createButton(
        action,
        () => {
          dialog.close();
          onConfirm();
        },
        'button primary',
      ),
    ),
  );
}

export function openPromotion(moves: readonly Move[], onChoose: (move: Move) => void): void {
  const buttons = moves.flatMap((move) => {
    const type: PromotionType | null = move.promotion;
    if (!type) return [];
    const image = create('img');
    image.src = `${import.meta.env.BASE_URL}pieces/${move.color}${type.toUpperCase()}.svg`;
    image.alt = '';
    const button = createButton(
      '',
      () => {
        dialog.close();
        onChoose(move);
      },
      'promotion',
    );
    button.append(image, PIECE_NAMES[type]);
    return [button];
  });
  const dialog = openDialog('Bauer umwandeln', create('div', 'promotions', ...buttons));
}

export function openStatistics(statistics: Statistics, onReset: () => void): void {
  const cells = (tag: 'th' | 'td', ...texts: string[]) =>
    texts.map((text) => create(tag, '', text));
  const rows = LEVELS.flatMap(({ name }) => {
    const tally = statistics[name];
    if (!tally) return [];
    const { wins, draws, losses } = tally;
    return [create('tr', '', ...cells('td', name, String(wins), String(draws), String(losses)))];
  });
  const table = create(
    'table',
    'statistics',
    create('tr', '', ...cells('th', 'Stufe', 'Siege', 'Remis', 'Niederlagen')),
    ...rows,
  );
  const reset = createButton('Zurücksetzen', () => {
    dialog.close();
    onReset();
  });
  reset.hidden = rows.length === 0;
  const dialog = openDialog(
    'Statistik',
    rows.length > 0 ? table : create('p', '', 'Noch keine gewertete Partie gegen den Computer.'),
    create(
      'p',
      'note',
      'Partien mit Tipp, Analyse, Trainerwarnung, Zurücknehmen oder Import zählen nicht.',
    ),
    footer(
      reset,
      createButton(
        'Schließen',
        () => {
          dialog.close();
        },
        'button primary',
      ),
    ),
  );
}

/** Lets the player announce the move that completes the conditions for a draw. */
export function openClaims(
  claims: readonly AnnouncedClaim[],
  onChoose: (claim: AnnouncedClaim) => void,
): void {
  const buttons = claims.map((claim) =>
    createButton(germanSan(claim.san), () => {
      dialog.close();
      onChoose(claim);
    }),
  );
  const dialog = openDialog(
    'Remis mit Zug reklamieren',
    create('p', '', 'Mit welchem Zug entsteht die Remisstellung? Die Partie endet damit sofort.'),
    create('div', 'actions', ...buttons),
    footer(
      createButton('Abbrechen', () => {
        dialog.close();
      }),
    ),
  );
}
