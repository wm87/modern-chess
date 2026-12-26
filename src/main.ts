import './styles/base.css';
import './styles/board.css';
import './styles/dialogs.css';
import './styles/analysis.css';
import './styles/puzzles.css';
import { App } from './app/app';
import { PuzzleTrainer } from './app/puzzle-trainer';
import { initialState } from './app/state';
import type { Setup, State } from './app/state';
import { restoreGame } from './app/storage';
import { startPosition } from './core/fen';
import { newGame } from './core/game';
import type { OpeningBook } from './core/openings';
import { parsePuzzles } from './core/puzzles';
import type { Puzzle } from './core/puzzles';
import { createEngine, editionFor } from './engine/browser';
import type { Edition, EngineOptions } from './engine/browser';
import { levelAt } from './engine/levels';
import { createProbe } from './engine/tablebase';
import { browserMemory, readPreferences } from './ui/preferences';
import { listenForShortcuts } from './ui/shortcuts';
import { Ui } from './ui/ui';

const FIRST_SETUP: Setup = {
  opponent: 'computer',
  color: 'w',
  level: 0,
  time: null,
  coach: true,
  chess960: null,
};
const TICK = 100;

const now = (): number => performance.now();
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const saved = restoreGame(browserMemory.read('game'));
const initial = saved ?? initialState(FIRST_SETUP, newGame(startPosition()));

let options: EngineOptions = readPreferences(browserMemory.read('preferences'));
const wantedEdition = ({ setup }: State): Edition =>
  editionFor(options, setup.opponent === 'computer' ? levelAt(setup.level) : null);
let edition = wantedEdition(initial);
let engine = createEngine(options, edition);

const app = new App(
  {
    engine,
    probe: createProbe(),
    now,
    random: Math.random,
    pause,
  },
  initial,
);

async function loadPuzzles(): Promise<Puzzle[]> {
  const response = await fetch(new URL('puzzles.tsv', document.baseURI));
  if (!response.ok) throw new Error('Die Aufgaben sind nicht erreichbar.');
  return parsePuzzles(await response.text());
}

const trainer = new PuzzleTrainer(
  {
    load: loadPuzzles,
    save: (text) => browserMemory.write('puzzles', text),
    random: Math.random,
    pause,
  },
  browserMemory.read('puzzles'),
);

function replaceEngine(): void {
  const former = engine;
  edition = wantedEdition(app.state);
  engine = createEngine(options, edition);
  app.useEngine(engine);
  former.close();
}

const ui = new Ui(app, trainer, browserMemory, now, (changed) => {
  options = changed;
  replaceEngine();
});
app.subscribe((state, previous) => {
  if (state.setup !== previous.setup && wantedEdition(state) !== edition) replaceEngine();
});
document.querySelector('#app')?.replaceChildren(ui.element);
listenForShortcuts(app, ui);

setInterval(() => {
  ui.tick();
}, TICK);
addEventListener('pagehide', () => {
  ui.save();
});

app.resume();
if (!saved) ui.openNewGame();

async function loadBook(): Promise<void> {
  const response = await fetch(new URL('openings.json', document.baseURI));
  if (response.ok) ui.setBook((await response.json()) as OpeningBook);
}
// Opening names are a bonus, the game works without them.
loadBook().catch(() => undefined);
