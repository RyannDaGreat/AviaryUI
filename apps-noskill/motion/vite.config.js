import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
export default defineConfig({
  base: './',
  plugins: [svelte()],
  server: { watch: { ignored: ['**/_tests/**', '**/_gentest/**', '**/_tools/**', '**/dist/**'] } },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
});
