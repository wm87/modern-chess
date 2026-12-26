import type { Options } from '../app/app';
import { REVIEW_MODES } from '../app/tasks';
import type { ReviewMode } from '../app/tasks';
import type { EngineOptions } from '../engine/browser';

export interface BoardTheme {
  readonly name: string;
  readonly light: string;
  readonly dark: string;
}

export const THEMES = {
  walnut: { name: 'Nussbaum', light: '#e8cda2', dark: '#94613c' },
  tournament: { name: 'Turnier', light: '#ecebd3', dark: '#6d9150' },
  ocean: { name: 'Ozean', light: '#dde7ee', dark: '#5d87aa' },
  slate: { name: 'Schiefer', light: '#c9ccd3', dark: '#656c7a' },
} as const satisfies Record<string, BoardTheme>;

export type ThemeId = keyof typeof THEMES;

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
export const HASH_SIZES: readonly number[] = [32, 128, 256, 512];
export const MAX_LINES = 5;

export interface Preferences extends Options, EngineOptions {
  readonly view: '2d' | '3d';
  readonly theme: ThemeId;
  readonly sound: boolean;
  /** Whether the engine's best moves appear as arrows on the board. */
  readonly arrows: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  view: '3d',
  theme: 'walnut',
  sound: true,
  arrows: true,
  lines: 3,
  review: 'thorough',
  tablebase: false,
  edition: 'auto',
  threads: null,
  hash: 128,
};

const EDITIONS: readonly EngineOptions['edition'][] = ['auto', 'compact', 'full'];

const oneOf = <T>(options: readonly T[], value: unknown, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

/** Falls back to the defaults for everything missing or damaged. */
export function readPreferences(text: string | null): Preferences {
  const defaults = DEFAULT_PREFERENCES;
  try {
    const saved: unknown = JSON.parse(text ?? '{}');
    if (typeof saved !== 'object' || saved === null) return defaults;
    const entries = saved as Record<string, unknown>;
    const { lines, threads } = entries;
    return {
      view: entries.view === '2d' ? '2d' : '3d',
      theme: oneOf(THEME_IDS, entries.theme, defaults.theme),
      sound: entries.sound !== false,
      arrows: entries.arrows !== false,
      lines: isCount(lines) ? Math.min(lines, MAX_LINES) : defaults.lines,
      review: oneOf(Object.keys(REVIEW_MODES) as ReviewMode[], entries.review, defaults.review),
      tablebase: entries.tablebase === true,
      edition: oneOf(EDITIONS, entries.edition, defaults.edition),
      threads: isCount(threads) ? threads : null,
      hash: oneOf(HASH_SIZES, entries.hash, defaults.hash),
    };
  } catch {
    return defaults;
  }
}

/** Storage that never throws, as browsers may block it or run out of space. */
export interface Memory {
  read(key: string): string | null;
  write(key: string, value: string): void;
}

export const browserMemory: Memory = {
  read: (key) => {
    try {
      return localStorage.getItem(`modern-chess:${key}`);
    } catch {
      return null;
    }
  },
  write: (key, value) => {
    try {
      localStorage.setItem(`modern-chess:${key}`, value);
    } catch {
      // The game stays playable, it just will not be remembered.
    }
  },
};
