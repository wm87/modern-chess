import { afterEach, describe, expect, it, vi } from 'vitest';
import { START_FEN } from '../../src/core/fen';
import { createEngine, editionFor } from '../../src/engine/browser';
import { LEVELS, levelAt } from '../../src/engine/levels';
import { DEFAULT_PREFERENCES, readPreferences } from '../../src/ui/preferences';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Ausgabe von Stockfish', () => {
  it('ist in der Automatik nur für die ungedrosselten Stufen die volle', () => {
    vi.stubGlobal('crossOriginIsolated', true);
    const editions = LEVELS.map((level) => editionFor(DEFAULT_PREFERENCES, level));
    expect(editions.indexOf('full')).toBe(9);
    expect(editions.slice(9)).toEqual(['full', 'full']);
    expect(editionFor(DEFAULT_PREFERENCES, null)).toBe('compact');
  });

  it('folgt einer ausdrücklichen Wahl', () => {
    vi.stubGlobal('crossOriginIsolated', true);
    const full = readPreferences('{"edition":"full"}');
    const compact = readPreferences('{"edition":"compact"}');
    expect(editionFor(full, levelAt(0))).toBe('full');
    expect(editionFor(compact, levelAt(10))).toBe('compact');
  });

  it('wird auch bei vielen gleichzeitigen Suchen nur einmal in voller Größe geladen', () => {
    const files: string[] = [];
    vi.stubGlobal('crossOriginIsolated', true);
    vi.stubGlobal('document', { baseURI: 'http://localhost/' });
    vi.stubGlobal('navigator', { hardwareConcurrency: 16 });
    vi.stubGlobal(
      'Worker',
      class {
        readonly postMessage = () => undefined;
        readonly terminate = () => undefined;

        constructor({ hash }: URL) {
          files.push(decodeURIComponent(hash.slice(1)));
        }
      },
    );
    const team = createEngine(DEFAULT_PREFERENCES, 'full');
    for (let count = 0; count < 20; count += 1) {
      team.search({ fen: START_FEN, moves: [], turn: 'w', depth: 5 });
    }
    expect(files).toHaveLength(9);
    expect(files.filter((file) => file.endsWith('/stockfish-19.wasm'))).toHaveLength(1);
  });

  it('bleibt ohne isolierte Seite kompakt', () => {
    vi.stubGlobal('crossOriginIsolated', false);
    expect(editionFor(readPreferences('{"edition":"full"}'), levelAt(10))).toBe('compact');
  });
});
