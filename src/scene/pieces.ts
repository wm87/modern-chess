import { BoxGeometry, ExtrudeGeometry, LatheGeometry, Shape, SphereGeometry, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PieceType } from '../core/types';

/** Outline of a turned piece from bottom to top. One unit is one square. */
type Outline = readonly (readonly [radius: number, height: number])[];

const FOOT: Outline = [
  [0, 0],
  [0.35, 0],
  [0.37, 0.03],
  [0.37, 0.07],
  [0.34, 0.1],
  [0.34, 0.12],
  [0.29, 0.15],
  [0.26, 0.19],
];

const turned = (outline: Outline): BufferGeometry =>
  new LatheGeometry(
    outline.map(([radius, height]) => new Vector2(radius, height)),
    48,
  );

/** Outline of an egg-shaped head, starting where it meets the neck. */
const head = (center: number, radius: number, height: number): Outline =>
  Array.from({ length: 15 }, (_, index) => {
    const angle = -1 + (index / 14) * (Math.PI / 2 + 1);
    return [Math.max(0, radius * Math.cos(angle)), center + height * Math.sin(angle)] as const;
  });

const ball = (radius: number, height: number, x = 0, z = 0): BufferGeometry =>
  new SphereGeometry(radius, 20, 14).translate(x, height, z);

/** Copies a part evenly around the vertical axis. */
const around = (count: number, part: () => BufferGeometry): BufferGeometry[] =>
  Array.from({ length: count }, (_, index) => part().rotateY((index / count) * Math.PI * 2));

function horseHead(): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(-0.2, 0.16);
  shape.bezierCurveTo(-0.3, 0.45, -0.24, 0.76, -0.02, 0.86);
  shape.lineTo(0.02, 0.97);
  shape.lineTo(0.08, 0.84);
  shape.bezierCurveTo(0.17, 0.8, 0.22, 0.7, 0.32, 0.59);
  shape.bezierCurveTo(0.37, 0.53, 0.35, 0.46, 0.29, 0.45);
  shape.bezierCurveTo(0.21, 0.44, 0.16, 0.51, 0.07, 0.5);
  shape.bezierCurveTo(0.08, 0.4, 0.21, 0.34, 0.21, 0.16);
  shape.closePath();
  const depth = 0.14;
  return (
    new ExtrudeGeometry(shape, {
      depth,
      bevelThickness: 0.06,
      bevelSize: 0.03,
      bevelSegments: 5,
      curveSegments: 16,
    })
      .translate(0, 0, -depth / 2)
      // Turned sideways, as a horse seen from behind is hard to recognize.
      .rotateY(Math.PI / 6)
  );
}

const PARTS: Readonly<Record<PieceType, () => BufferGeometry[]>> = {
  p: () => [
    turned([
      ...FOOT,
      [0.18, 0.27],
      [0.13, 0.38],
      [0.11, 0.46],
      [0.19, 0.49],
      [0.19, 0.52],
      ...head(0.64, 0.155, 0.155),
    ]),
  ],
  r: () => [
    turned([
      ...FOOT,
      [0.21, 0.27],
      [0.185, 0.42],
      [0.19, 0.56],
      [0.26, 0.62],
      [0.27, 0.65],
      [0.27, 0.76],
      [0.19, 0.76],
      [0.19, 0.7],
      [0, 0.7],
    ]),
    ...around(6, () => new BoxGeometry(0.15, 0.1, 0.075).translate(0, 0.8, 0.228)),
  ],
  n: () => [turned([...FOOT, [0.25, 0.21], [0, 0.21]]), horseHead()],
  b: () => [
    turned([
      ...FOOT,
      [0.18, 0.29],
      [0.12, 0.44],
      [0.1, 0.58],
      [0.19, 0.62],
      [0.19, 0.65],
      [0.11, 0.68],
      ...head(0.81, 0.145, 0.19),
    ]),
    ball(0.045, 1.02),
  ],
  q: () => [
    turned([
      ...FOOT,
      [0.2, 0.31],
      [0.135, 0.52],
      [0.115, 0.74],
      [0.21, 0.78],
      [0.21, 0.81],
      [0.13, 0.84],
      [0.15, 0.94],
      [0.215, 1.07],
      [0.17, 1.07],
      [0.12, 1.11],
      [0, 1.14],
    ]),
    ...around(8, () => ball(0.035, 1.08, 0, 0.195)),
    ball(0.055, 1.17),
  ],
  k: () => [
    turned([
      ...FOOT,
      [0.21, 0.32],
      [0.145, 0.56],
      [0.125, 0.8],
      [0.22, 0.84],
      [0.22, 0.87],
      [0.14, 0.9],
      [0.16, 1.02],
      [0.21, 1.13],
      [0.19, 1.16],
      [0.08, 1.21],
      [0, 1.22],
    ]),
    new BoxGeometry(0.055, 0.22, 0.055).translate(0, 1.32, 0),
    new BoxGeometry(0.16, 0.055, 0.055).translate(0, 1.34, 0),
  ],
};

/** Builds the shape of a piece standing on the origin. */
export function pieceGeometry(type: PieceType): BufferGeometry {
  const parts = PARTS[type]().map((part) => (part.index ? part.toNonIndexed() : part));
  return mergeGeometries(parts);
}
