import { Engine } from './engine';
import type { Connect } from './engine';
import type { Level } from './levels';
import { EngineTeam } from './team';

export type Edition = 'compact' | 'full';

export interface EngineOptions {
  /** `auto` takes the full edition for opponents that play at full strength. */
  readonly edition: Edition | 'auto';
  /** `null` leaves the choice to the program. */
  readonly threads: number | null;
  /** Memory for known positions in megabytes. */
  readonly hash: number;
}

const AUTO_CORES = 8;
/** The highest number the engine accepts. */
const THREAD_LIMIT = 32;
const HELPER_HASH = 32;

const connectTo =
  (name: string): Connect =>
  (receive, fail) => {
    const { pathname } = new URL(`engine/${name}.wasm`, document.baseURI);
    const script = `stockfish-worker.js#${encodeURIComponent(pathname)}`;
    const worker = new Worker(new URL(script, document.baseURI));
    worker.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (typeof data === 'string') receive(data);
    };
    worker.onerror = () => {
      fail(new Error('Die Schach-Engine ist nicht erreichbar oder abgestürzt.'));
    };
    return {
      send: (command) => {
        worker.postMessage(command);
      },
      close: () => {
        worker.terminate();
      },
    };
  };

/** Threads and the full edition need a cross-origin isolated page, see vite.config.ts. */
export const isIsolated = (): boolean => globalThis.crossOriginIsolated;

export const maxThreads = (): number =>
  isIsolated() ? Math.min(THREAD_LIMIT, navigator.hardwareConcurrency) : 1;

/** @param wanted `null` leaves two cores free for the interface and the rest of the system. */
function usableCores(wanted: number | null): number {
  const { hardwareConcurrency } = navigator;
  const automatic = Math.max(1, Math.min(AUTO_CORES, hardwareConcurrency - 2));
  return Math.min(wanted ?? automatic, hardwareConcurrency);
}

/** @param opponent Level of the computer, `null` if two people play each other. */
export function editionFor({ edition }: EngineOptions, opponent: Level | null): Edition {
  if (!isIsolated()) return 'compact';
  if (edition !== 'auto') return edition;
  const unlimited =
    opponent !== null && opponent.spread === undefined && opponent.limits.elo === undefined;
  return unlimited ? 'full' : 'compact';
}

/**
 * The helpers always use the compact edition. Every copy of the full one occupies
 * hundreds of megabytes, and with several of them devices ran out of memory.
 */
export function createEngine({ threads, hash }: EngineOptions, edition: Edition): EngineTeam {
  const cores = usableCores(threads);
  const createHelper = (): Engine =>
    new Engine(connectTo('stockfish-19-lite-single'), { Hash: HELPER_HASH });
  // Without threads the main engine is of the same kind as its helpers.
  const main = isIsolated()
    ? new Engine(connectTo(edition === 'full' ? 'stockfish-19' : 'stockfish-19-lite'), {
        Threads: Math.min(cores, maxThreads()),
        Hash: hash,
      })
    : createHelper();
  return new EngineTeam(main, createHelper, cores);
}
