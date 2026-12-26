import { opposite } from './types';
import type { Color } from './types';

/** All times are in milliseconds. */
export interface TimeControl {
  readonly initial: number;
  readonly increment: number;
}

/** Callers pass in the current time, which keeps the clock free of timers. */
export interface Clock {
  readonly control: TimeControl;
  readonly remaining: Readonly<Record<Color, number>>;
  readonly running: Color | null;
  readonly startedAt: number;
}

export const newClock = (control: TimeControl): Clock => ({
  control,
  remaining: { w: control.initial, b: control.initial },
  running: null,
  startedAt: 0,
});

export function timeLeft(clock: Clock, color: Color, now: number): number {
  const used = clock.running === color ? Math.max(0, now - clock.startedAt) : 0;
  return Math.max(0, clock.remaining[color] - used);
}

export function pauseClock(clock: Clock, now: number): Clock {
  const { running } = clock;
  if (!running) return clock;
  return {
    ...clock,
    remaining: { ...clock.remaining, [running]: timeLeft(clock, running, now) },
    running: null,
  };
}

export const startClock = (clock: Clock, color: Color, now: number): Clock => ({
  ...pauseClock(clock, now),
  running: color,
  startedAt: now,
});

/** Ends the turn of the given player, adds the increment and starts the opponent's clock. */
export function pressClock(clock: Clock, color: Color, now: number): Clock {
  const stopped = pauseClock(clock, now);
  const remaining = {
    ...stopped.remaining,
    [color]: stopped.remaining[color] + clock.control.increment,
  };
  return { ...stopped, remaining, running: opposite(color), startedAt: now };
}

/** The player whose time has run out, if any. */
export function flaggedColor(clock: Clock, now: number): Color | null {
  const { running } = clock;
  return running && timeLeft(clock, running, now) === 0 ? running : null;
}

/** Shows tenths of a second once time gets short. */
export function formatTime(ms: number): string {
  if (ms < 20_000) {
    const tenths = Math.ceil(ms / 100);
    return `0:${String(Math.floor(tenths / 10)).padStart(2, '0')},${tenths % 10}`;
  }
  const total = Math.ceil(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`;
}
