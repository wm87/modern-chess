// Plays on the 3D board with the mouse only, aiming at what a player sees.
import { PerspectiveCamera, Vector3 } from 'three';
import { loadSource } from '../load-source.mjs';
import { expect, helpersFor, open } from './support.mjs';

/** Morphy's opera game: captures, castling and pieces standing behind each other. */
const GAME = (
  'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 ' +
  'c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'
).split(' ');

const { CAMERA_TARGET, FIELD_OF_VIEW, VIEW_ANGLE, centerOf, fitDistance } =
  await loadSource('src/scene/layout.ts');
const { pieceGeometry } = await loadSource('src/scene/pieces.ts');
const { parseSquare } = await loadSource('src/core/squares.ts');
const { PIECE_NAMES } = await loadSource('src/ui/text.ts');

const HEIGHTS = Object.entries(PIECE_NAMES).map(([type, name]) => {
  const geometry = pieceGeometry(type);
  geometry.computeBoundingBox();
  return [name, geometry.boundingBox.max.y];
});

/** Rebuilds the camera of the scene in order to find squares on screen. */
async function createAim(page) {
  const box = await page.locator('.scene').boundingBox();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, box.width / box.height, 0.1, 100);
  const direction = new Vector3().setFromSphericalCoords(1, VIEW_ANGLE, 0);
  const distance = fitDistance(camera, direction, CAMERA_TARGET);
  camera.position.copy(direction).multiplyScalar(distance).add(CAMERA_TARGET);
  camera.lookAt(CAMERA_TARGET);
  camera.updateMatrixWorld();

  /** @param share Height on the piece, from 0 at its foot to 1 at its top. */
  return async (square, share = 0.5) => {
    const label = await page.locator(`[data-square="${square}"]`).getAttribute('aria-label');
    const height = HEIGHTS.find(([name]) => label.includes(name))?.[1] ?? 0;
    const point = centerOf(parseSquare(square)).setY(height * share);
    const { x, y } = point.project(camera);
    return { x: box.x + ((x + 1) / 2) * box.width, y: box.y + ((1 - y) / 2) * box.height };
  };
}

export async function playWithMouse(browser, url) {
  const page = await open(browser, url, {
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const { drag, newGame, shot, status, step } = helpersFor(page);
  const start = async () => {
    await newGame(() => page.locator('input[name="opponent"][value="human"]').check());
    await page.locator('.stage[data-view="3d"]').waitFor();
    await page.waitForTimeout(500);
    return createAim(page);
  };
  const click = async ({ x, y }) => {
    await page.mouse.click(x, y);
    await page.waitForTimeout(50);
  };

  const replay = async (play) => {
    const aim = await start();
    for (const [index, move] of GAME.entries()) {
      await play(await aim(move.slice(0, 2)), await aim(move.slice(2, 4)));
      await page
        .waitForFunction((count) => document.querySelectorAll('.move').length === count, index + 1)
        .catch(() => {
          throw new Error(`Zug ${index + 1} (${move}) kam nicht an`);
        });
      await page.waitForTimeout(50);
    }
    expect((await status()) === 'Weiß gewinnt durch Schachmatt', await status());
    return `${GAME.length} Züge`;
  };

  await step('Klicks treffen in 3D die sichtbare Figur', async () => {
    const aim = await start();
    for (const square of [...'abcdefgh'].flatMap((file) => [`${file}1`, `${file}2`])) {
      await click(await aim(square, 0.9));
      const selected = await page.evaluate(
        () => document.querySelector('.square.selected')?.dataset.square ?? null,
      );
      // Behind the pawns only the knights can move.
      const expected = square[1] === '2' || 'bg'.includes(square[0]) ? square : null;
      expect(selected === expected, `Klick auf ${square} wählt ${selected}`);
      await page.keyboard.press('Escape');
    }
  });

  await step('Ganze Partie durch Klicken in 3D', () =>
    replay(async (from, to) => {
      await click(from);
      await click(to);
    }),
  );
  await step('Ganze Partie durch Ziehen in 3D', () => replay(drag));
  await shot('19-mauspartie');
}
