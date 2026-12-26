import { openDialog } from './dialogs';
import { create, createButton } from './dom';

export interface Exchange {
  readonly pgn: string;
  readonly fen: string;
  /** Throws an error with a readable message if the text is not a game. */
  readonly onImport: (text: string, againstComputer: boolean) => void;
}

function createCopyButton(label: string, source: HTMLInputElement | HTMLTextAreaElement) {
  const button = createButton(label, () => {
    navigator.clipboard.writeText(source.value).then(
      () => {
        button.textContent = 'Kopiert';
      },
      () => {
        // Without permission the player can still copy the selected text.
        source.select();
      },
    );
  });
  return button;
}

function download(name: string, text: string): void {
  const link = create('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Copies the current game and loads others as PGN or FEN. */
export function openExchange({ pgn, fen, onImport }: Exchange): void {
  const pgnField = create('textarea');
  pgnField.readOnly = true;
  pgnField.rows = 6;
  pgnField.value = pgn;
  const fenField = create('input');
  fenField.readOnly = true;
  fenField.value = fen;

  const input = create('textarea');
  input.rows = 5;
  input.placeholder = '1. e4 e5 2. Sf3 … bitte mit englischen Figurenbuchstaben (Nf3)';
  const against = create('input');
  against.type = 'checkbox';
  const error = create('p', 'error');
  error.setAttribute('role', 'alert');

  const load = createButton(
    'Laden',
    () => {
      try {
        onImport(input.value, against.checked);
        dialog.close();
      } catch (reason) {
        error.textContent = reason instanceof Error ? reason.message : 'Unlesbarer Text.';
      }
    },
    'button primary',
  );
  const dialog = openDialog(
    'Partie teilen und laden',
    create('label', 'field', 'Diese Partie (PGN)', pgnField),
    create('label', 'field', 'Angezeigte Stellung (FEN)', fenField),
    create(
      'div',
      'dialog-footer',
      createCopyButton('PGN kopieren', pgnField),
      createCopyButton('FEN kopieren', fenField),
      createButton('PGN speichern', () => {
        download('partie.pgn', pgn);
      }),
    ),
    create('label', 'field', 'PGN oder FEN einfügen', input),
    create('label', 'option', against, 'Ab dort gegen den Computer weiterspielen'),
    error,
    create(
      'div',
      'dialog-footer',
      createButton('Schließen', () => {
        dialog.close();
      }),
      load,
    ),
  );
}
