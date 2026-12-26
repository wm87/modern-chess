import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { PieceType } from '../../src/core/types';
import { FRAME_HALF, centerOf, fitDistance, squareAtPoint } from '../../src/scene/layout';
import { pieceGeometry } from '../../src/scene/pieces';

describe('3D-Brett', () => {
  it('findet zu jedem Feldmittelpunkt das Feld zurück', () => {
    for (let square = 0; square < 64; square += 1) {
      expect(squareAtPoint(centerOf(square))).toBe(square);
    }
    expect(squareAtPoint(new Vector3(4.2, 0, 0))).toBeNull();
  });

  it.each([0.5, 1, 2.2])('zeigt bei Seitenverhältnis %f das ganze Brett', (aspect) => {
    const camera = new PerspectiveCamera(35, aspect);
    const target = new Vector3();
    const direction = new Vector3(0, 1.2, 1);
    camera.position.copy(direction).setLength(fitDistance(camera, direction, target));
    camera.lookAt(target);
    camera.updateMatrixWorld();
    for (const x of [-FRAME_HALF, FRAME_HALF]) {
      for (const z of [-FRAME_HALF, FRAME_HALF]) {
        const corner = new Vector3(x, 0, z).project(camera);
        expect(Math.max(Math.abs(corner.x), Math.abs(corner.y))).toBeLessThanOrEqual(1);
      }
    }
  });

  it('baut Figuren, die auf dem Brett stehen und auf ein Feld passen', () => {
    const heights = (['p', 'r', 'n', 'b', 'q', 'k'] as PieceType[]).map((type) => {
      const geometry = pieceGeometry(type);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox ?? { min: new Vector3(), max: new Vector3() };
      expect(min.y).toBeCloseTo(0);
      expect(Math.max(max.x - min.x, max.z - min.z)).toBeLessThan(0.8);
      return max.y;
    });
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
  });
});
