// Plays the built game in a real browser. Needs "npm run build" first.
// E2E_BROWSER selects chrome (default), msedge, firefox or webkit. The latter two
// have to be installed once with "npx playwright-core install firefox webkit".
import { mkdir } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright-core';
import { DIST, serve } from '../serve.mjs';
import { playAnalysis } from './analysis.mjs';
import { playDesktop } from './desktop.mjs';
import { checkEnding } from './ending.mjs';
import { checkLoading } from './loading.mjs';
import { playMobile } from './mobile.mjs';
import { playWithMouse } from './mouse.mjs';
import { solvePuzzles } from './puzzles.mjs';
import { SHOTS, TIMEOUT, announce, expect, helpersFor, open, report } from './support.mjs';

/** Hosts such as GitHub Pages cannot send the headers that threads require. */
async function playWithoutThreads(browser, url) {
  const page = await open(browser, url);
  const { newGame, step, useKeyboard, waitForTurn } = helpersFor(page);
  await step('Engine läuft auch ohne Threads', async () => {
    expect(!(await page.evaluate(() => crossOriginIsolated)), 'Seite ist unerwartet isoliert');
    await newGame();
    await useKeyboard('e2', 'e4');
    await waitForTurn(2);
  });
}

/** Errors in the console are expected here, so the page is opened without watching them. */
async function playWithBrokenEngine(browser, url) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  const { button, newGame, plies, step, useKeyboard, waitForTurn } = helpersFor(page);
  await step('Ausfall der Engine wird gemeldet und behoben', async () => {
    await context.route('**/*.wasm', (route) => route.abort());
    await page.goto(url);
    await newGame();
    await useKeyboard('e2', 'e4');
    await button('Erneut versuchen').waitFor();
    const text = await page.locator('.notice p').textContent();
    expect((await plies()) === 1, 'Der eigene Zug ging verloren');
    await context.unroute('**/*.wasm');
    await button('Erneut versuchen').click();
    await waitForTurn(2);
    return text;
  });
}

// Also covers rejected promises, which would otherwise end the test without a visible reason.
process.on('uncaughtException', (error) => {
  announce(`ABBRUCH ${error.stack ?? error}`);
  process.exit(1);
});

await mkdir(SHOTS, { recursive: true });
const name = process.env.E2E_BROWSER ?? 'chrome';
const other = { firefox, webkit }[name];
// On Linux, Firefox only offers 3D graphics if there is a screen, which may be a virtual one.
const screen = {
  headless: process.platform !== 'linux',
  firefoxUserPrefs: { 'webgl.force-enabled': true },
};
const options = name === 'firefox' ? screen : {};
const browser = await (other ? other.launch(options) : chromium.launch({ channel: name }));
process.stdout.write(`Browser: ${name} ${browser.version()}\n`);

// Browsers refuse to open some ports, for example 4190, which belongs to a mail protocol.
const ISOLATED_PORT = 4180;
const PLAIN_PORT = 4181;
await serve(ISOLATED_PORT);
await serve(PLAIN_PORT, DIST, false);

const run = async (part, port = ISOLATED_PORT) => {
  await part(browser, `http://127.0.0.1:${port}/`);
  // Pages left open would go on computing and slow down everything that follows.
  await Promise.all(browser.contexts().map((context) => context.close()));
};
try {
  await run(checkLoading);
  await run(checkEnding);
  await run(playWithMouse);
  await run(playDesktop);
  await run(playAnalysis);
  await run(solvePuzzles);
  // Dragging with a finger can only be simulated in browsers based on Chromium.
  if (!other) await run(playMobile);
  await run(playWithoutThreads, PLAIN_PORT);
  await run(playWithBrokenEngine);
} finally {
  await browser.close();
}

const { failures, problems } = report;
for (const problem of new Set(problems)) announce(`Konsole: ${problem}`);
process.stdout.write(`${failures} Schritte fehlgeschlagen, ${problems.length} Konsolenfehler\n`);
process.exit(failures + problems.length > 0 ? 1 : 0);
