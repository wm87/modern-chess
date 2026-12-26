// Checks that the end of a game cannot be overlooked, whoever wins.
import { expect, helpersFor, open } from './support.mjs';

const PLAYER_MATES = '6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1';
/** Any quiet move allows the computer to mate on the first rank. */
const COMPUTER_MATES = '4r1k1/5ppp/8/8/8/8/P4PPP/6K1 w - - 0 1';

export async function checkEnding(browser, url) {
  const page = await open(browser, url, { viewport: { width: 1440, height: 900 } });
  const { button, load, newGame, plies, shot, step, useKeyboard, waitForTurn } = helpersFor(page);
  const card = page.locator('.end-card');
  const expectCard = async (result) => {
    await card.waitFor();
    const title = await card.locator('h2').textContent();
    const text = await card.locator('p').textContent();
    expect(title === 'Schachmatt!' && text === result, `${title} ${text}`);
    await page.waitForTimeout(500);
  };

  await step('Eigenes Schachmatt wird auf dem Brett verkündet', async () => {
    // This level never misses a mate, whereas weaker ones choose at random.
    await newGame(() => page.locator('select[name="level"]').selectOption('8'));
    await page.locator('.stage[data-view="3d"]').waitFor();
    await load(PLAYER_MATES, true);
    await useKeyboard('e1', 'e8');
    await expectCard('Du hast mit Weiß gewonnen.');
    await shot('21-matt-gewonnen');
  });

  await step('Schachmatt durch den Computer wird verkündet', async () => {
    await load(COMPUTER_MATES, true);
    expect(!(await card.isVisible()), 'Die alte Meldung blieb stehen');
    await useKeyboard('a2', 'a3');
    await waitForTurn(2);
    await expectCard('Der Computer hat mit Schwarz gewonnen.');
    await shot('22-matt-verloren');
    await button('Brett ansehen').click();
    expect(!(await card.isVisible()), 'Die Meldung lässt sich nicht schließen');
  });

  await step('Nach dem Matt beginnt mit einem Klick die nächste Partie', async () => {
    await load(PLAYER_MATES, true);
    await useKeyboard('e1', 'e8');
    await button('Noch einmal').click();
    expect((await plies()) === 0, 'Die alten Züge sind noch da');
    await useKeyboard('e2', 'e4');
    await waitForTurn(2);
  });
}
