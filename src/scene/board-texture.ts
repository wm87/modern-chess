import { FRAME_HALF } from './layout';

export interface SquareColors {
  readonly light: string;
  readonly dark: string;
}

const SIZE = 2048;
const UNIT = SIZE / (FRAME_HALF * 2);
const EDGE = (FRAME_HALF - 4) * UNIT;
const FRAME_COLOR = '#2a1a11';
const INLAY_COLOR = '#c39a4a';
const LABEL_COLOR = '#d9bd84';

/** Draws irregular fibers so that the surface looks like wood. */
function drawGrain(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  strength: number,
): void {
  context.save();
  context.beginPath();
  context.rect(x, y, size, size);
  context.clip();
  for (let fiber = 0; fiber < size / 4; fiber += 1) {
    const top = y + Math.random() * size;
    const bend = (Math.random() - 0.5) * 16;
    const shade = Math.random() < 0.6 ? '0, 0, 0' : '255, 255, 255';
    context.strokeStyle = `rgba(${shade}, ${Math.random() * strength})`;
    context.lineWidth = 0.5 + Math.random() * 2.5;
    context.beginPath();
    context.moveTo(x, top);
    context.bezierCurveTo(
      x + size / 3,
      top + bend,
      x + (size * 2) / 3,
      top - bend,
      x + size,
      top + bend / 2,
    );
    context.stroke();
  }
  context.restore();
}

function drawLabel(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  upsideDown: boolean,
): void {
  context.save();
  context.translate(x, y);
  if (upsideDown) context.rotate(Math.PI);
  context.fillText(text, 0, 0);
  context.restore();
}

/** Paints squares, frame and coordinates seen from above, with a8 at the top left. */
export function paintBoard(canvas: HTMLCanvasElement, { light, dark }: SquareColors): void {
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) return;

  context.fillStyle = FRAME_COLOR;
  context.fillRect(0, 0, SIZE, SIZE);
  drawGrain(context, 0, 0, SIZE, 0.12);

  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const x = EDGE + column * UNIT;
      const y = EDGE + row * UNIT;
      context.fillStyle = (row + column) % 2 === 0 ? light : dark;
      context.fillRect(x, y, UNIT, UNIT);
      drawGrain(context, x, y, UNIT, 0.09);
    }
  }

  context.strokeStyle = INLAY_COLOR;
  context.lineWidth = 6;
  context.strokeRect(EDGE - 5, EDGE - 5, 8 * UNIT + 10, 8 * UNIT + 10);

  context.fillStyle = LABEL_COLOR;
  context.font = `600 ${Math.round(EDGE * 0.5)}px Georgia, serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (let index = 0; index < 8; index += 1) {
    const offset = EDGE + (index + 0.5) * UNIT;
    const file = String.fromCharCode(97 + index);
    const rank = String(8 - index);
    // Both players can read the coordinates from their side.
    drawLabel(context, file, offset, SIZE - EDGE * 0.46, false);
    drawLabel(context, file, offset, EDGE * 0.46, true);
    drawLabel(context, rank, EDGE * 0.46, offset, false);
    drawLabel(context, rank, SIZE - EDGE * 0.46, offset, true);
  }
}
