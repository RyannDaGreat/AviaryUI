import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

const THREE_CHUNK_LIMIT_KB = 1400;  // three.js alone is ~1.3 MB minified; the chunk-size warning would otherwise fire on every build

export default defineConfig({
  base: "./",  // the site is served from a subfolder (GitHub Pages), so every asset path is relative
  plugins: [svelte()],
  worker: {format: "es"},
  build: {outDir: "../../docs/sculpt", emptyOutDir: true, chunkSizeWarningLimit: THREE_CHUNK_LIMIT_KB},
});
