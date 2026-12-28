import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

const empty = fileURLToPath(new URL('./src/lib/empty.js', import.meta.url));

export default defineConfig({
  base: './',
  define: { global: 'globalThis' },
  plugins: [svelte({ onwarn: (w, handler) => { if (w.code === 'class_directive_deprecated') return; handler(w); } })],
  resolve: { alias: { 'readline-sync': empty, os: empty, path: empty, fs: empty, child_process: empty, tmp: empty } },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500, target: 'es2020' },
  server: { host: '0.0.0.0', port: 49560, strictPort: true },
});
