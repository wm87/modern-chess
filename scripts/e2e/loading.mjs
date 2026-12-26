// Checks which board players see while the page loads.
import { TIMEOUT, expect, helpersFor } from './support.mjs';

const SCENE_FILE = '**/board-scene*.js';
const DELAY = 1200;

/** Runs inside the page and notes in every frame whether the flat board is visible. */
function watchFlatBoard() {
  globalThis.flatFrames = 0;
  const look = () => {
    const board = document.querySelector('.board');
    if (board && getComputedStyle(board).opacity !== '0') globalThis.flatFrames += 1;
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/** Lets the browser behave like a device without 3D graphics. */
function disableWebGl() {
  const { getContext } = HTMLCanvasElement.prototype;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    return type.startsWith('webgl') ? null : getContext.call(this, type, ...rest);
  };
}

async function openWith(browser, script) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(script);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  return page;
}

export async function checkLoading(browser, url) {
  const page = await openWith(browser, watchFlatBoard);
  const { button, step } = helpersFor(page);
  const expectNoFlatBoard = async (target) => {
    const frames = await target.evaluate(() => globalThis.flatFrames);
    expect(frames === 0, `2D-Brett in ${frames} Bildern sichtbar`);
  };

  await step('Beim Laden blitzt kein 2D-Brett auf', async () => {
    await page.goto(url);
    await page.locator('.stage[data-view="3d"]').waitFor();
    await page.waitForTimeout(300);
    await expectNoFlatBoard(page);
  });

  // Starts without a cache, from which a browser could take the file without any delay.
  const slow = await openWith(browser, watchFlatBoard);
  const slowTools = helpersFor(slow);
  await slowTools.step('Langsames Laden zeigt einen Hinweis statt des 2D-Bretts', async () => {
    await slow.route(SCENE_FILE, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, DELAY));
      await route.continue();
    });
    // WebKit counts the delayed file as part of the page and would wait for it here.
    await slow.goto(url, { waitUntil: 'domcontentloaded' });
    await slow.locator('.stage[data-view="loading"] .loading').waitFor();
    await slow.waitForTimeout(DELAY - 200);
    await slowTools.shot('20-laden');
    await slow.locator('.stage[data-view="3d"]').waitFor();
    await expectNoFlatBoard(slow);
  });
  await slow.context().close();

  await step('Die Wahl des 2D-Bretts bleibt nach dem Neuladen erhalten', async () => {
    await page.keyboard.press('Escape');
    await button('2D-Brett').click();
    await page.reload();
    await page.locator('.stage[data-view="2d"] .board').waitFor();
    expect((await page.locator('.scene').count()) === 0, '3D wurde unnötig geladen');
  });
  await page.context().close();

  // Three.js reports the missing graphics in the console, so it is not watched here.
  const plain = await openWith(browser, disableWebGl);
  const tools = helpersFor(plain);
  await tools.step('Ohne 3D-Grafik erscheint das 2D-Brett', async () => {
    await plain.goto(url);
    await tools.newGame();
    await plain.locator('.stage[data-view="2d"]').waitFor();
    await plain.locator('[data-square="e2"]').click();
    await plain.locator('[data-square="e4"]').click();
    await tools.waitForTurn(2);
  });
  await plain.context().close();
}
