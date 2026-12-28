import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';

// Static build for GitHub Pages: relative asset paths, so the app works from any subfolder URL.
export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: {
    outDir: '../../docs/write',
    emptyOutDir: true,
    // Rolldown prints a plugin-timing table when plugins take over a third of the build. The Svelte compiler always does on
    // a 5 s build; the table is a profiling hint, not a defect, and would hide real warnings in the output.
    rolldownOptions: {checks: {pluginTimings: false}},
  },
});
