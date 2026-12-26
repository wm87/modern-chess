// Makes the TypeScript modules of the game available to scripts.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

/** @param path Relative to the project folder, for example "src/core/fen.ts". */
export async function loadSource(path) {
  const file = fileURLToPath(new URL(`../${path}`, import.meta.url)).replaceAll('\\', '/');
  const { module } = await runnerImport(file, { configFile: false, logLevel: 'error' });
  return module;
}
