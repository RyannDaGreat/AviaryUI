import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';
import {fileURLToPath} from 'node:url';

const NODE_MODULE_STUB = fileURLToPath(new URL('./src/lib/node-module-stub.js', import.meta.url));  // Verovio names node:module only in its Node branch

export default defineConfig({
  base: './',  // the site is served from a subfolder (GitHub Pages): relative paths only
  plugins: [svelte()],
  build: {outDir: '../../docs/score', emptyOutDir: true, chunkSizeWarningLimit: 12000},  // the engraver (Verovio with its WASM and fonts) is one 8 MB chunk by design
  resolve: {alias: {'node:module': NODE_MODULE_STUB}},
  worker: {format: 'es'},
});
