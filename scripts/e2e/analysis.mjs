import { expect, helpersFor, open } from './support.mjs';

const OPENING = '1. e4 e5 *';
const REPETITION = '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 *';

/** Walks through everything that helps to find the next moves. */
export async function playAnalysis(browser, url) {
  const page = await open(browser, url, { viewport: { width: 1440, height: 900 } });
  const { button, load, newGame, plies, shot, status, step, useKeyboard } = helpersFor(page);
  const arrows = (kind) => page.locator(`.arrows [data-kind="${kind}"]`);

  await step('Eröffnungsbuch und Pfeile', async () => {
    await page.locator('dialog[open]').waitFor();
    await newGame();
    await page.locator('.stage[data-view="3d"]').waitFor();
    await load(OPENING, false);
    await button('Analyse').click();
    await page.locator('.line-score').nth(2).waitFor();
    await page.locator('.reference-moves .line-move').first().waitFor();
    await page.waitForTimeout(1500);
    expect((await arrows('best').count()) === 1, 'Pfeil für den besten Zug fehlt');
    expect((await arrows('alternative').count()) > 0, 'Pfeile für Alternativen fehlen');
    await shot('11-pfeile-3d');
    await button('2D-Brett').click();
    await page.waitForTimeout(300);
    await shot('12-pfeile-2d');
    return (await page.locator('.reference-moves .line-move').allTextContents()).join(' ');
  });

  await step('Variante anklicken und zur Partie zurückkehren', async () => {
    await page.locator('.line').first().locator('.line-move').nth(1).click();
    expect((await status()).startsWith('Analysebrett'), await status());
    expect((await plies()) === 4, `${await plies()} statt 4 Halbzüge`);
    await page.locator('.line-score').first().waitFor();
    await shot('13-analysebrett');
    await button('Zurück zur Partie').click();
    expect((await plies()) === 2, 'Die Partie wurde verändert');

    await page.reload();
    await page.locator('.move').first().waitFor();
    const saved = page.locator('.variations li');
    expect((await saved.count()) === 1, 'Die Variante wurde nicht gespeichert');
    await button('PGN / FEN').click();
    const pgn = await page.locator('dialog textarea[readonly]').inputValue();
    await button('Schließen').click();
    expect(pgn.includes('(1... e5 2. '), 'Die Variante fehlt im PGN');
    return saved.locator('.variation').textContent();
  });

  await step('Schach960 mit Rochade', async () => {
    await newGame(async () => {
      await page.locator('input[name="opponent"][value="human"]').check();
      await page.locator('input[name="variant"][value="chess960"]').check();
      await page.locator('input[name="number"]').fill('3');
    });
    const opening = await page.locator('.opening').textContent();
    expect(opening === 'Schach960 · Startstellung 3', opening);
    // The king on f1 castles at once by moving onto the rook on g1.
    await useKeyboard('f1', 'g1');
    expect((await page.locator('.moves').textContent()) === '1.0-0', 'Rochade fehlt');
    await shot('18-schach960');
    await load(OPENING, false);
  });

  await step('Drohung anzeigen', async () => {
    await button('Was droht?').click();
    await arrows('threat').waitFor();
    await shot('14-drohung');
    return page.locator('.threat').textContent();
  });

  await step('Remis mit angekündigtem Zug reklamieren', async () => {
    await load(REPETITION, false);
    await button('Remis reklamieren …').click();
    await page.locator('dialog').getByRole('button', { name: 'Sg8', exact: true }).click();
    expect((await status()) === 'Remis durch dreifache Stellungswiederholung', await status());
    expect((await plies()) === 7, 'Der angekündigte Zug darf nicht ausgeführt werden');
  });

  await step('Volle Stockfish-Ausgabe', async () => {
    await load(OPENING, false);
    await button('Einstellungen').click();
    await shot('15-einstellungen');
    await page.getByLabel('Ausgabe von Stockfish').selectOption('2');
    await button('Fertig').click();
    await button('Analyse').click();
    await page.locator('.line-score').nth(2).waitFor({ timeout: 40_000 });
    await page.waitForTimeout(3000);
    return page.locator('.engine-info').textContent();
  });
}
