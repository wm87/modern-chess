import { defineConfig } from 'vitest/config';

// SharedArrayBuffer, and with it the multi-threaded engine, is only available
// on cross-origin isolated pages. Hosts without these headers fall back to the
// single-threaded engine.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  // Relative paths keep the build usable from any subfolder.
  base: './',
  server: {
    // With "localhost" Vite may listen on IPv6 only and miss that another
    // program, such as a Docker container, already uses the port on IPv4.
    host: '127.0.0.1',
    port: 5175,
    headers: isolationHeaders,
    watch: { ignored: ['**/.tools/**'] },
  },
  preview: { headers: isolationHeaders },
  // Three.js alone exceeds the default limit, but is only loaded for the 3D board.
  build: { target: 'es2023', chunkSizeWarningLimit: 700 },
  test: {
    include: ['tests/**/*.test.ts'],
    coverage: { include: ['src/app/**/*.ts', 'src/core/**/*.ts', 'src/engine/**/*.ts'] },
  },
});
