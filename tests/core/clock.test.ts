import { describe, expect, it } from 'vitest';
import {
  flaggedColor,
  formatTime,
  newClock,
  pauseClock,
  pressClock,
  startClock,
  timeLeft,
} from '../../src/core/clock';

const blitz = newClock({ initial: 180_000, increment: 2_000 });

describe('Schachuhr', () => {
  it('zieht nur der laufenden Seite Zeit ab', () => {
    const clock = startClock(blitz, 'w', 1_000);
    expect(timeLeft(clock, 'w', 11_000)).toBe(170_000);
    expect(timeLeft(clock, 'b', 11_000)).toBe(180_000);
  });

  it('schreibt nach dem Zug die Zugabe gut und startet die Gegenseite', () => {
    const clock = pressClock(startClock(blitz, 'w', 0), 'w', 10_000);
    expect(clock.running).toBe('b');
    expect(timeLeft(clock, 'w', 60_000)).toBe(172_000);
    expect(timeLeft(clock, 'b', 15_000)).toBe(175_000);
  });

  it('verliert in einer Pause keine Zeit', () => {
    const paused = pauseClock(startClock(blitz, 'b', 0), 30_000);
    expect(timeLeft(paused, 'b', 900_000)).toBe(150_000);
    expect(timeLeft(startClock(paused, 'b', 900_000), 'b', 901_000)).toBe(149_000);
  });

  it('meldet die Zeitüberschreitung genau bei null', () => {
    const clock = startClock(blitz, 'w', 0);
    expect(flaggedColor(clock, 179_999)).toBeNull();
    expect(flaggedColor(clock, 180_000)).toBe('w');
    expect(flaggedColor(blitz, 999_999)).toBeNull();
  });

  it.each([
    [5_400_000, '1:30:00'],
    [180_000, '3:00'],
    [59_001, '1:00'],
    [20_000, '0:20'],
    [9_940, '0:10,0'],
    [50, '0:00,1'],
    [0, '0:00,0'],
  ])('formatiert %i ms als %s', (ms, text) => {
    expect(formatTime(ms)).toBe(text);
  });
});
