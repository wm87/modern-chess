import { expect, helpersFor, open } from './support.mjs';

const BLUNDER_FEN = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const SHORT_GAME =
  '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1';

/** Walks through all features on a large screen. */
export async function playDesktop(browser, url) {
  const page = await open(browser, url, { viewport: { width: 1440, height: 900 } });
  const tools = helpersFor(page);
  const { button, plies, status, shot, step, useKeyboard, waitForTurn, newGame, load } = tools;

  await step('Erster Start zeigt die Auswahl', async () => {
    await page.locator('dialog[open]').waitFor();
    await shot('01-neue-partie');
    expect(await page.evaluate(() => crossOriginIsolated), 'Seite ist nicht isoliert');
    await newGame();
  });

  await step('3D-Brett erscheint', async () => {
    await page.locator('.stage[data-view="3d"]').waitFor();
    await page.waitForTimeout(1200);
    await shot('02-brett-3d');
  });

  await step('Zug per Tastatur, Computer antwortet', async () => {
    await useKeyboard('e2', 'e4');
    await waitForTurn(2);
    return status();
  });

  await step('Ziehen mit der Maus in 3D', async () => {
    const area = { left: 0.3, right: 0.7, top: 0.6, bottom: 0.95 };
    const from = await tools.findSpot(area, async (spot) => {
      await page.mouse.click(spot.x, spot.y);
      const selected = page.locator('.square.selected');
      if ((await selected.count()) && (await selected.getAttribute('data-square')) === 'd2') {
        return true;
      }
      await page.keyboard.press('Escape');
      return false;
    });
    await shot('03-auswahl-3d');
    const middle = { left: 0.42, right: 0.5, top: 0.5, bottom: 0.66 };
    const to = await tools.findSpot(middle, () => true);
    await tools.drag(from, to);
    await waitForTurn(4);
    return page.locator('.moves').textContent();
  });

  await step('Ziehen mit der Maus in 2D', async () => {
    await button('2D-Brett').click();
    const count = await plies();
    // Which moves are possible depends on the computer's random answers.
    const from = await page.locator('.square.movable').first().getAttribute('data-square');
    await page.locator(`[data-square="${from}"]`).click();
    const to = await page.locator('.square.target').first().getAttribute('data-square');
    await page.keyboard.press('Escape');
    await tools.drag(await tools.centerOf(from), await tools.centerOf(to));
    await waitForTurn(count + 2);
    await page.waitForTimeout(300);
    await shot('04-brett-2d');
    return `${from}-${to}`;
  });

  await step('Tipp und Analyse', async () => {
    await button('Tipp').click();
    await page.locator('.square.hint').first().waitFor();
    await button('Analyse').click();
    await page.locator('.line-score').nth(2).waitFor();
    await page.waitForTimeout(1500);
    await shot('05-analyse');
    const depth = await page.locator('.engine-info').textContent();
    await button('Analyse').click();
    return depth;
  });

  await step('Spielstand übersteht das Neuladen', async () => {
    const before = await page.locator('.moves').textContent();
    await page.reload();
    await page.locator('.move').first().waitFor();
    expect((await page.locator('.moves').textContent()) === before, 'Züge fehlen');
    return page.locator('.opening').textContent();
  });

  await step('Trainer warnt vor grobem Fehler', async () => {
    await load(BLUNDER_FEN, true);
    await useKeyboard('f1', 'a6');
    await page.locator('.notice .primary').waitFor();
    await shot('06-trainer');
    const text = await page.locator('.notice p').textContent();
    await page.locator('.notice .primary').click();
    expect((await plies()) === 0, 'Zug wurde nicht zurückgenommen');
    return text;
  });

  await step('Schwarz gegen Stockfish mit Uhr', async () => {
    await newGame(async () => {
      await page.locator('select[name="level"]').selectOption('9');
      await page.locator('select[name="time"]').selectOption('3');
      await page.locator('input[name="color"][value="b"]').check();
    });
    await waitForTurn(1);
    const engines = page.workers().map((worker) => worker.url());
    expect(
      engines.some((engine) => engine.endsWith('stockfish-19.wasm')),
      `Volle Ausgabe läuft nicht: ${engines.join(', ')}`,
    );
    await useKeyboard('e7', 'e5');
    await waitForTurn(3);
    await button('3D-Brett').click();
    await page.waitForTimeout(1500);
    await shot('07-schwarz-3d');
    return (await page.locator('.player-clock').allTextContents()).join(' / ');
  });

  await step('Partie laden und auswerten', async () => {
    await load(SHORT_GAME, false);
    expect((await status()) === 'Schwarz gewinnt durch Schachmatt', await status());
    await button('Auswerten').click();
    await page.locator('.review-sides').waitFor({ timeout: 90_000 });
    await page.waitForTimeout(400);
    await shot('08-auswertung');
    return (await page.locator('.review-side strong').allTextContents()).join(' / ');
  });
}
