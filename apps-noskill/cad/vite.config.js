import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: './',
  plugins: [svelte()],
  resolve: { alias: { 'node:module': fileURLToPath(new URL('./src/stubs/node-module.js', import.meta.url)) } },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2500,
    assetsInlineLimit: 0,
  },
  server: { host: '0.0.0.0', port: 49640, strictPort: true },
});
