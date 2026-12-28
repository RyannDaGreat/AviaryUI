import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

const THREE_CHUNK_LIMIT_KB = 800;  // three.js alone is about 0.7 MB minified and has no smaller build: the default 500 kB limit can never be met

// Built into the suite's docs/ folder; base './' so it works from any subfolder URL (GitHub Pages).
export default defineConfig({
  plugins: [svelte()],
  base: "./",
  worker: {format: "es"},
  build: {
    outDir: "../../docs/graph3d",
    emptyOutDir: true,
    chunkSizeWarningLimit: THREE_CHUNK_LIMIT_KB,
    rolldownOptions: {output: {codeSplitting: {groups: [{name: "three", test: /node_modules[\\/]three[\\/]/}, {name: "katex", test: /node_modules[\\/]katex[\\/]/}]}}},
  },
});
