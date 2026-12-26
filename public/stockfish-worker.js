// Runs Stockfish and reports its failures. The path of the engine follows after the
// hash of the address, where Stockfish itself looks for its WebAssembly file as well.

// Failed downloads and crashes end as unhandled rejections inside the worker, which
// the page never hears about. Thrown again, they reach the worker's error event.
self.addEventListener('unhandledrejection', (event) => {
  throw event.reason;
});

importScripts(decodeURIComponent(location.hash.slice(1)).replace(/\.wasm$/, '.js'));
