import { MathUtils, Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import { fileOf, rankOf, squareAt } from '../core/squares';
import type { Square } from '../core/types';

/** Half the edge length of the board including its frame. */
export const FRAME_HALF = 4.55;

/** Vertical opening of the camera in degrees. */
export const FIELD_OF_VIEW = 32;
/** Angle between the line of sight and the vertical. */
export const VIEW_ANGLE = MathUtils.degToRad(44);
/** Lies below the board, which centers the board in the picture. */
export const CAMERA_TARGET = new Vector3(0, -0.7, 0);

const TALLEST_PIECE = 1.4;
const NEAREST = 6;
const FARTHEST = 40;
/** Share of the picture the board may fill. */
const MARGIN = 0.98;

const CORNERS = [-FRAME_HALF, FRAME_HALF].flatMap((x) =>
  [-FRAME_HALF, FRAME_HALF].flatMap((z) => [-0.3, TALLEST_PIECE].map((y) => new Vector3(x, y, z))),
);

/** Center of a square. White sits on the side with positive z. */
export const centerOf = (square: Square): Vector3 =>
  new Vector3(fileOf(square) - 3.5, 0, 3.5 - rankOf(square));

export function squareAtPoint({ x, z }: Vector3): Square | null {
  const file = Math.floor(x + 4);
  const rank = Math.floor(4 - z);
  return file < 0 || file > 7 || rank < 0 || rank > 7 ? null : squareAt(file, rank);
}

/** Smallest distance from which the whole board is visible. */
export function fitDistance(
  camera: PerspectiveCamera,
  direction: Vector3,
  target: Vector3,
): number {
  const probe = camera.clone();
  for (let distance = NEAREST; distance < FARTHEST; distance += 0.1) {
    probe.position.copy(direction).setLength(distance).add(target);
    probe.lookAt(target);
    probe.updateMatrixWorld();
    const visible = CORNERS.every((corner) => {
      const { x, y } = corner.clone().project(probe);
      return Math.abs(x) <= MARGIN && Math.abs(y) <= MARGIN;
    });
    if (visible) return distance;
  }
  return FARTHEST;
}
