import { expect, helpersFor, open } from './support.mjs';

/** Where the d and e files lie in the 3D scene, as a share of its width. */
const D_FILE = 0.45;
const E_FILE = 0.55;

/** Drags with one finger, for which Playwright itself only offers taps. */
async function swipe(page, from, to) {
  const client = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', from);
  for (let part = 1; part <= 10; part += 1) {
    await send('touchMove', {
      x: from.x + ((to.x - from.x) * part) / 10,
      y: from.y + ((to.y - from.y) * part) / 10,
    });
  }
  await send('touchEnd');
  await client.detach();
}

/** Plays with a finger on a phone-sized screen. */
export async function playMobile(browser, url) {
  const page = await open(browser, url, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const tools = helpersFor(page);
  const { button, newGame, plies, shot, step, waitForTurn } = tools;
  const squareNamed = (name) => page.locator(`[data-square="${name}"]`);

  /** Taps on the 3D board until the wanted piece is selected. */
  const findPiece = (name) =>
    tools.findSpot({ left: 0.3, right: 0.7, top: 0.5, bottom: 0.75 }, async (spot) => {
      await page.touchscreen.tap(spot.x, spot.y);
      const selected = page.locator('.square.selected');
      if ((await selected.count()) && (await selected.getAttribute('data-square')) === name) {
        return true;
      }
      await page.keyboard.press('Escape');
      return false;
    });
  const findTarget = (column) =>
    tools.findSpot(
      { left: column - 0.03, right: column + 0.03, top: 0.44, bottom: 0.55 },
      () => true,
    );

  await step('Handyformat ohne seitliches Scrollen', async () => {
    await page.locator('dialog[open]').waitFor();
    await shot('09-handy-auswahl');
    await newGame();
    await page.locator('.stage[data-view="3d"]').waitFor();
    await page.waitForTimeout(1200);
    await shot('10-handy-brett');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow <= 0, `Seite ist ${overflow} Pixel zu breit`);
  });

  await step('Antippen mit dem Finger in 3D', async () => {
    await findPiece('d2');
    const target = await findTarget(D_FILE);
    await page.touchscreen.tap(target.x, target.y);
    await waitForTurn(2);
    return page.locator('.moves').textContent();
  });

  await step('Ziehen mit dem Finger in 3D', async () => {
    const from = await findPiece('e2');
    const to = await findTarget(E_FILE);
    const scroll = await page.evaluate(() => scrollY);
    await swipe(page, from, to);
    await waitForTurn(4);
    expect((await page.evaluate(() => scrollY)) === scroll, 'Die Seite hat gescrollt');
    return page.locator('.moves').textContent();
  });

  await step('Antippen und Ziehen mit dem Finger in 2D', async () => {
    await button('2D-Brett').tap();
    for (const drag of [false, true]) {
      const count = await plies();
      // Which moves are possible depends on the computer's random answers.
      const from = await page.locator('.square.movable').first().getAttribute('data-square');
      await squareNamed(from).tap();
      const to = await page.locator('.square.target').first().getAttribute('data-square');
      if (drag) {
        await page.keyboard.press('Escape');
        await swipe(page, await tools.centerOf(from), await tools.centerOf(to));
      } else {
        await squareNamed(to).tap();
      }
      await waitForTurn(count + 2);
    }
    await shot('17-handy-2d');
    return page.locator('.moves').textContent();
  });
}
