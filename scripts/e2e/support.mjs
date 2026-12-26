// Shared tools for the browser test.
import { fileURLToPath } from 'node:url';

export const SHOTS = fileURLToPath(new URL('../../.tools/screenshots/', import.meta.url));

/** Computers without a graphics card, as used by GitHub, draw the 3D board slowly. */
export const TIMEOUT = process.env.CI ? 30_000 : 8000;

export const report = { failures: 0, problems: [] };

/** On GitHub the text also appears on the overview page of the run. */
export function announce(text) {
  process.stdout.write(`${text}\n`);
  if (process.env.GITHUB_ACTIONS) {
    process.stdout.write(`::error::${text.replaceAll('%', '%25').replaceAll('\n', '%0A')}\n`);
  }
}

export function expect(condition, message) {
  if (!condition) throw new Error(message);
}

export async function open(browser, url, options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  page.on('pageerror', ({ message }) => report.problems.push(message));
  page.on('console', (message) => {
    if (message.type() === 'error') report.problems.push(message.text());
  });
  await page.goto(url);
  return page;
}

export function helpersFor(page) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const plies = () => page.locator('.move').count();
  const status = () => page.locator('.status').textContent();
  const shot = (name) => page.screenshot({ path: `${SHOTS}${name}.png` });

  /** Reports failures instead of throwing, so that later steps still run. */
  const step = async (name, action) => {
    const start = Date.now();
    try {
      const detail = await action();
      process.stdout.write(`OK     ${name} (${Date.now() - start} ms) ${detail ?? ''}\n`);
    } catch (error) {
      report.failures += 1;
      const reason = error.message.split('\n').slice(0, 4).join(' | ');
      announce(`FEHLER ${name}: ${reason}`);
      await shot(`fehler-${report.failures}`);
    }
  };

  const useKeyboard = async (from, to) => {
    for (const square of [from, to]) {
      await page.locator(`[data-square="${square}"]`).focus();
      await page.keyboard.press('Enter');
    }
  };

  /** Waits for the computer's answer and overrules the coach if necessary. */
  const waitForTurn = async (count) => {
    const deadline = Date.now() + 2 * TIMEOUT;
    while (Date.now() < deadline) {
      const keep = button('Trotzdem spielen');
      if (await keep.isVisible()) await keep.click();
      if ((await plies()) >= count && /Du bist am Zug|gewinnt|Remis/.test(await status())) return;
      await page.waitForTimeout(50);
    }
    throw new Error(`Keine Antwort: ${await plies()} Halbzüge, Status „${await status()}“`);
  };

  const newGame = async (change) => {
    if (!(await page.locator('dialog[open]').count())) await button('Neue Partie').click();
    await change?.();
    await button('Partie starten').click();
  };

  const load = async (text, againstComputer) => {
    await button('PGN / FEN').click();
    await page.locator('dialog textarea:not([readonly])').fill(text);
    if (againstComputer) await page.locator('dialog input[type="checkbox"]').check();
    await button('Laden').click();
  };

  const drag = async (from, to) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await page.mouse.up();
  };

  const centerOf = async (square) => {
    const box = await page.locator(`[data-square="${square}"]`).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  /** Looks for a spot in the 3D scene where the pointer signals something usable. */
  const findSpot = async (area, accept) => {
    const { x, y, width, height } = await page.locator('.scene').boundingBox();
    for (let row = area.top; row <= area.bottom; row += 0.02) {
      for (let column = area.left; column <= area.right; column += 0.015) {
        const spot = { x: x + width * column, y: y + height * row };
        await page.mouse.move(spot.x, spot.y);
        const cursor = await page.locator('.scene').evaluate(({ style }) => style.cursor);
        if (cursor === 'pointer' && (await accept(spot))) return spot;
      }
    }
    throw new Error('Keine passende Stelle auf dem 3D-Brett gefunden');
  };

  return {
    button,
    centerOf,
    drag,
    findSpot,
    load,
    newGame,
    plies,
    shot,
    status,
    step,
    useKeyboard,
    waitForTurn,
  };
}
