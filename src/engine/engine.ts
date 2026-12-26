import type { Color } from '../core/types';
import { parseBestMove, parseInfo } from './uci';
import type { EngineLine } from './uci';

export interface Connection {
  send(command: string): void;
  close(): void;
}

/** Opens a channel to a UCI engine. Tests pass in a scripted one. */
export type Connect = (receive: (text: string) => void, fail: (error: Error) => void) => Connection;

export interface SearchLimits {
  readonly depth?: number;
  /** Milliseconds. */
  readonly movetime?: number;
  /** Number of alternative lines to report. */
  readonly lines?: number;
  /** Plays at roughly this rating instead of at full strength. */
  readonly elo?: number;
}

export interface SearchRequest extends SearchLimits {
  /** Start of the game. Together with the moves it lets the engine see repetitions. */
  readonly fen: string;
  readonly moves: readonly string[];
  readonly turn: Color;
  /** Whether castling is written as in Chess960, with the king moving onto its rook. */
  readonly chess960?: boolean;
}

export interface SearchResult {
  readonly best: string | null;
  readonly lines: readonly EngineLine[];
}

export type OnLines = (lines: readonly EngineLine[]) => void;

export interface Search {
  readonly done: Promise<SearchResult>;
  /** Ends the search early. It still resolves with what was found so far. */
  readonly stop: () => void;
}

export type SearchEngine = Pick<Engine, 'search' | 'newGame'>;

interface Job {
  readonly request: SearchRequest;
  readonly onLines: OnLines | undefined;
  readonly found: Map<number, EngineLine>;
  readonly resolve: (result: SearchResult) => void;
  readonly reject: (error: Error) => void;
}

const linesOf = (job: Job): EngineLine[] => [...job.found.values()].sort((a, b) => a.rank - b.rank);

/** Runs searches strictly one after another, as UCI allows only one at a time. */
export class Engine {
  readonly #connect: Connect;
  readonly #settings: Readonly<Record<string, number>>;
  /** Options as the engine knows them. */
  readonly #sent = new Map<string, string>();
  readonly #queue: Job[] = [];
  /** `null` after a failure, until the next search starts the engine again. */
  #connection: Connection | null = null;
  #active: Job | null = null;
  #ready = false;
  #freshGame = true;

  constructor(connect: Connect, settings: Readonly<Record<string, number>> = {}) {
    this.#connect = connect;
    this.#settings = settings;
    this.#open();
  }

  /** Makes the engine forget the previous game, right away if it is idle. */
  newGame(): void {
    this.#freshGame = true;
    this.#next();
  }

  search(request: SearchRequest, onLines?: OnLines): Search {
    let stop = (): void => undefined;
    const done = new Promise<SearchResult>((resolve, reject) => {
      if (!this.#connection) this.#open();
      const job: Job = { request, onLines, found: new Map(), resolve, reject };
      stop = () => {
        this.#stop(job);
      };
      this.#queue.push(job);
      this.#next();
    });
    return {
      done,
      stop: () => {
        stop();
      },
    };
  }

  close(): void {
    this.#connection?.close();
  }

  #open(): void {
    this.#ready = false;
    this.#freshGame = true;
    this.#sent.clear();
    // Switched off by default, so the engine need not be told.
    this.#sent.set('UCI_Chess960', 'false');

    // Messages of an engine that was given up must not reach its successor.
    const isCurrent = (): boolean => this.#connection === connection;
    const connection: Connection = this.#connect(
      (text) => {
        if (!isCurrent()) return;
        for (const line of text.split('\n')) this.#receive(line.trim());
      },
      (error) => {
        if (isCurrent()) this.#fail(error);
      },
    );
    this.#connection = connection;
    this.#send('uci');
  }

  #send(command: string): void {
    this.#connection?.send(command);
  }

  #stop(job: Job): void {
    if (this.#active === job) {
      this.#send('stop');
      return;
    }
    const index = this.#queue.indexOf(job);
    if (index < 0) return;
    this.#queue.splice(index, 1);
    job.resolve({ best: null, lines: [] });
  }

  #next(): void {
    if (!this.#ready || this.#active) return;
    // Takes a third of a second with many threads, so it must not wait for a search.
    if (this.#freshGame) this.#send('ucinewgame');
    this.#freshGame = false;
    const job = this.#queue.shift();
    if (!job) return;
    this.#active = job;

    const { fen, moves, depth, movetime, lines = 1, elo, chess960 = false } = job.request;
    this.#setOption('UCI_Chess960', chess960);
    this.#setOption('MultiPV', lines);
    this.#setOption('UCI_LimitStrength', elo !== undefined);
    if (elo !== undefined) this.#setOption('UCI_Elo', elo);

    const played = moves.length > 0 ? ` moves ${moves.join(' ')}` : '';
    this.#send(`position fen ${fen}${played}`);
    const limits = [
      depth === undefined ? '' : ` depth ${depth}`,
      movetime === undefined ? '' : ` movetime ${Math.round(movetime)}`,
    ].join('');
    this.#send(`go${limits || ' infinite'}`);
  }

  #setOption(name: string, value: number | boolean): void {
    const text = String(value);
    if (this.#sent.get(name) === text) return;
    this.#sent.set(name, text);
    this.#send(`setoption name ${name} value ${text}`);
  }

  #receive(line: string): void {
    if (line === 'uciok' && !this.#ready) {
      for (const [name, value] of Object.entries(this.#settings)) this.#setOption(name, value);
      this.#ready = true;
      this.#next();
      return;
    }

    const job = this.#active;
    if (!job) return;
    const info = parseInfo(line, job.request.turn);
    if (info) {
      job.found.set(info.rank, info);
      job.onLines?.(linesOf(job));
      return;
    }
    const best = parseBestMove(line);
    if (best === undefined) return;
    this.#active = null;
    job.resolve({ best, lines: linesOf(job) });
    this.#next();
  }

  #fail(error: Error): void {
    this.#connection?.close();
    this.#connection = null;
    const jobs = [...(this.#active ? [this.#active] : []), ...this.#queue];
    this.#active = null;
    this.#queue.length = 0;
    for (const job of jobs) job.reject(error);
  }
}
