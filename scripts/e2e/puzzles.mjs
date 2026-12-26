// Solves tactics puzzles with the real collection.
import { readFile } from 'node:fs/promises';
import { loadSource } from '../load-source.mjs';
import { expect, helpersFor, open } from './support.mjs';

const { parsePuzzles } = await loadSource('src/core/puzzles.ts');
const file = new URL('../../public/puzzles.tsv', import.meta.url);
const puzzles = new Map(parsePuzzles(await readFile(file, 'utf8')).map((p) => [p.id, p]));

export async function solvePuzzles(browser, url) {
  const page = await open(browser, url, { viewport: { width: 1440, height: 900 } });
  const { button, newGame, plies, shot, step, useKeyboard, waitForTurn } = helpersFor(page);
  const panel = page.locator('[aria-label="Taktikaufgaben"]');
  const status = page.locator('.puzzle-status');
  const waitForTask = () => page.locator('.square.movable').first().waitFor();
  const current = async () => puzzles.get(await panel.getAttribute('data-puzzle'));

  /** Plays the solution, except for promotions, which open a dialog. */
  const solve = async ({ moves }) => {
    for (let index = 1; index < moves.length; index += 2) {
      await waitForTask();
      await useKeyboard(moves[index].slice(0, 2), moves[index].slice(2, 4));
    }
  };

  await step('Aufgaben unterbrechen die Partie', async () => {
    await newGame();
    await page.locator('.stage[data-view="3d"]').waitFor();
    await useKeyboard('e2', 'e4');
    await waitForTurn(2);
    await button('Aufgaben').click();
    await waitForTask();
    await panel.getByLabel('Thema').selectOption('mateIn2');
    await waitForTask();
    const puzzle = await current();
    expect(puzzle.themes.includes('mateIn2'), `Falsches Thema: ${puzzle.themes}`);
    await page.waitForTimeout(600);
    await shot('23-aufgabe');
    return `${puzzle.id}, Schwierigkeit ${puzzle.rating}`;
  });

  await step('Aufgabe mit der richtigen Zugfolge lösen', async () => {
    let puzzle = await current();
    // Promotions are covered by the unit tests.
    while (puzzle.moves.some((move) => move.length > 4)) {
      await button('Lösung zeigen').click();
      await button('Nächste Aufgabe').click();
      await waitForTask();
      puzzle = await current();
    }
    await solve(puzzle);
    await page.locator('.puzzle-status[data-feedback="solved"]').waitFor();
    await shot('24-aufgabe-geloest');
    return `${await status.textContent()} ${await page.locator('.puzzle-moves').textContent()}`;
  });

  await step('Tipp und gezeigte Lösung', async () => {
    await button('Nächste Aufgabe').click();
    await waitForTask();
    await button('Tipp').click();
    expect((await page.locator('.square.hint').count()) === 1, 'Der Tipp verrät zu viel');
    await button('Lösung zeigen').click();
    await page.locator('.puzzle-status', { hasText: 'Das war die Lösung.' }).waitFor();
  });

  await step('Fortschritt bleibt und die Partie geht weiter', async () => {
    await button('Zurück zur Partie').click();
    expect((await plies()) === 2, 'Die Partie wurde verändert');
    await page.reload();
    await page.locator('.move').first().waitFor();
    await button('Aufgaben').click();
    await waitForTask();
    const solved = await page.locator('.puzzle-scores p').nth(1).textContent();
    expect(/Gelöst[1-9]/.test(solved), solved);
    await button('Zurück zur Partie').click();
    await useKeyboard('d2', 'd3');
    await waitForTurn(4);
    return solved;
  });
  await page.context().close();
}
