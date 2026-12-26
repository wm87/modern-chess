// Plays the built game in a real browser. Needs "npm run build" first.
// E2E_BROWSER selects chrome (default), msedge, firefox or webkit. The latter two
// have to be installed once with "npx playwright-core install firefox webkit".
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';
import { preview } from 'vite';
import { serve } from '../serve.mjs';
import { playAnalysis } from './analysis.mjs';
import { playDesktop } from './desktop.mjs';
import { checkEnding } from './ending.mjs';
import { checkLoading } from './loading.mjs';
import { playMobile } from './mobile.mjs';
import { playWithMouse } from './mouse.mjs';
import { solvePuzzles } from './puzzles.mjs';
import { SHOTS, TIMEOUT, announce, expect, helpersFor, open, report } from './support.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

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

await serve(4180);
const isolated = 'http://127.0.0.1:4180/';
const bare = await preview({
  root,
  logLevel: 'error',
  base: './',
  configFile: false,
  preview: { port: 4190 },
});
const [plain] = bare.resolvedUrls.local;
try {
  await checkLoading(browser, isolated);
  await checkEnding(browser, isolated);
  await playWithMouse(browser, isolated);
  await playDesktop(browser, isolated);
  await playAnalysis(browser, isolated);
  await solvePuzzles(browser, isolated);
  // Dragging with a finger can only be simulated in browsers based on Chromium.
  if (!other) await playMobile(browser, isolated);
  await playWithoutThreads(browser, plain);
  await playWithBrokenEngine(browser, isolated);
} finally {
  await browser.close();
}

const { failures, problems } = report;
for (const problem of new Set(problems)) announce(`Konsole: ${problem}`);
process.stdout.write(`${failures} Schritte fehlgeschlagen, ${problems.length} Konsolenfehler\n`);
process.exit(failures + problems.length > 0 ? 1 : 0);
