import { describe, expect, it } from 'vitest';
import {
  averageAccuracy,
  formatScore,
  gradeMove,
  moveAccuracy,
  winLoss,
  winPercent,
} from '../../src/core/review';
import type { Score } from '../../src/core/review';

const cp = (value: number): Score => ({ kind: 'cp', value });

describe('Zugbewertung', () => {
  it('rechnet Bewertungen symmetrisch in Gewinnchancen um', () => {
    expect(winPercent(cp(0))).toBe(50);
    expect(winPercent(cp(150)) + winPercent(cp(-150))).toBeCloseTo(100);
    expect(winPercent({ kind: 'mate', value: -3, winner: 'b' })).toBe(0);
  });

  it('misst den Verlust aus Sicht der ziehenden Seite', () => {
    expect(winLoss(cp(0), cp(-300), 'w')).toBeGreaterThan(20);
    expect(winLoss(cp(0), cp(-300), 'b')).toBe(0);
  });

  it('stuft Züge nach ihrem Verlust ein', () => {
    expect(gradeMove(30, true)).toBe('best');
    expect([0, 5, 10, 15].map((loss) => gradeMove(loss, false))).toEqual([
      'good',
      'inaccuracy',
      'mistake',
      'blunder',
    ]);
  });

  it('hält die Genauigkeit zwischen 0 und 100', () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 1);
    expect(moveAccuracy(100)).toBe(0);
    expect(averageAccuracy([])).toBeNull();
    expect(averageAccuracy([0, 100])).toBeCloseTo(50, 1);
  });

  it('schreibt Bewertungen in deutscher Schreibweise', () => {
    expect([cp(135), cp(-40), cp(3)].map(formatScore)).toEqual(['+1,4', '-0,4', '0,0']);
    expect(formatScore({ kind: 'mate', value: 3, winner: 'w' })).toBe('M3');
    expect(formatScore({ kind: 'mate', value: -2, winner: 'b' })).toBe('-M2');
    expect(formatScore({ kind: 'mate', value: 0, winner: 'b' })).toBe('Matt');
  });
});
