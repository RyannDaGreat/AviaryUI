import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';

// Relative base and a sibling output folder: GitHub Pages serves the suite from a subfolder (…/<repo>/graph2d/).
export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: {outDir: '../../docs/graph2d', emptyOutDir: true, chunkSizeWarningLimit: 4096},  // MathLive alone is ~800 kB: one big chunk is expected, not a defect
});
