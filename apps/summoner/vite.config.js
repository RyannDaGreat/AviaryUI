import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';

// base './' and hash routing: the site is served from a subfolder (GitHub Pages)
export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: {outDir: '../../docs/summoner', emptyOutDir: true},
  worker: {format: 'es'},
});
