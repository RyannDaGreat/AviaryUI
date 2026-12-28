import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

// Bundles the contact-sheet harness as a classic IIFE script (no dev server needed).
export default defineConfig({
  root: here,
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: path.join(here, 'out'),
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: path.join(here, 'harness-entry.js'),
      formats: ['iife'],
      name: 'ModelHarness',
      fileName: () => 'harness.js',
    },
  },
});
