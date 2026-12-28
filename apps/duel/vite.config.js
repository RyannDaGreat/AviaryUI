import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  base: './',  // relative paths: the built app is served from any folder (docs/duel/ under the hub)
  plugins: [svelte()],
  build: {outDir: '../../docs/duel', emptyOutDir: true},
  worker: {format: 'es'},
});
