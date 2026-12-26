import type { Engine, OnLines, Search, SearchEngine, SearchRequest, SearchResult } from './engine';

export type Member = Pick<Engine, 'search' | 'newGame' | 'close'>;

interface Task {
  readonly request: SearchRequest;
  readonly onLines: OnLines | undefined;
  readonly resolve: (result: SearchResult) => void;
  readonly reject: (error: unknown) => void;
  /** `null` while the task is waiting for a helper. */
  search: Search | null;
  stopped: boolean;
}

interface Helper {
  readonly engine: Member;
  task: Task | null;
}

/** Helpers that stay ready. The coach needs two at the same time. */
const READY_HELPERS = 2;

/** Searches without a fixed depth get better with every additional thread. */
const isOpenEnded = ({ depth, elo }: SearchRequest): boolean =>
  depth === undefined && elo === undefined;

/**
 * One engine with many threads for open-ended searches and several with a single
 * thread for the others. A fixed depth is reached faster by one thread, so many
 * positions are searched side by side. As the main engine never has to change its
 * number of threads, which takes most of a second, it answers at once.
 */
export class EngineTeam implements SearchEngine {
  readonly #main: Member;
  readonly #createHelper: () => Member;
  readonly #limit: number;
  readonly #helpers: Helper[] = [];
  readonly #queue: Task[] = [];

  /** @param limit Number of helpers that may work at the same time. */
  constructor(main: Member, createHelper: () => Member, limit: number) {
    this.#main = main;
    this.#createHelper = createHelper;
    this.#limit = limit;
    for (let count = Math.min(READY_HELPERS, limit); count > 0; count -= 1) this.#addHelper();
  }

  newGame(): void {
    this.#main.newGame();
    for (const { engine } of this.#helpers) engine.newGame();
  }

  search(request: SearchRequest, onLines?: OnLines): Search {
    if (isOpenEnded(request)) return this.#main.search(request, onLines);

    let stop = (): void => undefined;
    const done = new Promise<SearchResult>((resolve, reject) => {
      const task: Task = { request, onLines, resolve, reject, search: null, stopped: false };
      stop = () => {
        this.#stop(task);
      };
      this.#queue.push(task);
      this.#assign();
    });
    return {
      done,
      stop: () => {
        stop();
      },
    };
  }

  close(): void {
    this.#main.close();
    for (const { engine } of this.#helpers) engine.close();
  }

  #addHelper(): Helper {
    const helper: Helper = { engine: this.#createHelper(), task: null };
    this.#helpers.push(helper);
    return helper;
  }

  #findHelper(): Helper | null {
    const free = this.#helpers.find(({ task }) => !task);
    if (free) return free;
    // Waiting for a search that is about to stop is faster than starting an engine.
    const stopping = this.#helpers.filter(({ task }) => task?.stopped).length;
    if (this.#helpers.length >= this.#limit || this.#queue.length <= stopping) return null;
    return this.#addHelper();
  }

  #assign(): void {
    while (this.#queue.length > 0) {
      const helper = this.#findHelper();
      const task = helper && this.#queue.shift();
      if (!task) return;
      helper.task = task;
      void this.#run(helper, task);
    }
    this.#dismiss();
  }

  async #run(helper: Helper, task: Task): Promise<void> {
    task.search = helper.engine.search(task.request, task.onLines);
    try {
      task.resolve(await task.search.done);
    } catch (error) {
      task.reject(error);
    }
    helper.task = null;
    this.#assign();
  }

  #stop(task: Task): void {
    task.stopped = true;
    if (task.search) {
      task.search.stop();
      return;
    }
    const index = this.#queue.indexOf(task);
    if (index < 0) return;
    this.#queue.splice(index, 1);
    task.resolve({ best: null, lines: [] });
  }

  /** Closes idle helpers that are no longer needed, as each one occupies memory. */
  #dismiss(): void {
    while (this.#helpers.length > READY_HELPERS) {
      const index = this.#helpers.findIndex(({ task }) => !task);
      if (index < 0) return;
      const [helper] = this.#helpers.splice(index, 1);
      helper?.engine.close();
    }
  }
}
