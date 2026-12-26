import type { App } from '../app/app';
import { shown } from '../app/state';
import type { Ui } from './ui';

/** The other keys belong to the game, which waits while puzzles are being solved. */
const PUZZLE_KEYS: ReadonlySet<string> = new Set(['Escape', 'n', 't', 'h', 'f', 'v']);

/** Keyboard shortcuts for the whole page. Arrow keys on the board move the focus instead. */
export function listenForShortcuts(app: App, ui: Ui): void {
  const actions: Readonly<Record<string, () => void>> = {
    ArrowLeft: () => {
      app.goTo(shown(app.state).ply - 1);
    },
    ArrowRight: () => {
      app.goTo(shown(app.state).ply + 1);
    },
    Home: () => {
      app.goTo(0);
    },
    End: () => {
      app.goTo(shown(app.state).game.plies.length);
    },
    Escape: () => {
      ui.dismiss();
    },
    n: () => {
      ui.openNewGame();
    },
    u: () => {
      app.takeBack();
    },
    t: () => {
      ui.togglePuzzles();
    },
    h: () => {
      ui.requestHint();
    },
    d: () => {
      app.requestThreat();
    },
    b: () => {
      app.toggleSideline();
    },
    a: () => {
      app.toggleAnalysis();
    },
    f: () => {
      ui.flip();
    },
    v: () => {
      ui.toggleView();
    },
  };

  document.addEventListener('keydown', (event) => {
    const { target, key, ctrlKey, metaKey, altKey } = event;
    const typing = target instanceof Element && target.closest('input, textarea, select, dialog');
    if (typing || document.querySelector('dialog[open]')) return;

    const undo = (ctrlKey || metaKey) && key.toLowerCase() === 'z';
    if ((ctrlKey || metaKey || altKey) && !undo) return;
    const name = undo ? 'u' : key.length === 1 ? key.toLowerCase() : key;
    const action = actions[name];
    if (!action || (ui.solving && !PUZZLE_KEYS.has(name))) return;
    event.preventDefault();
    action();
  });
}
