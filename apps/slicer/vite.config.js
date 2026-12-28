import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

const LARGE_CHUNK_KB = 1200;  // three.js alone is about 700 kB minified; the warning limit sits above the one big library chunk

export default defineConfig({
  base: "./",  // the site is served from a subfolder (GitHub Pages)
  plugins: [svelte()],
  worker: {format: "es"},
  build: {
    outDir: "../../docs/slicer",
    emptyOutDir: true,
    chunkSizeWarningLimit: LARGE_CHUNK_KB,
    rolldownOptions: {output: {codeSplitting: {groups: [{name: "three", test: /node_modules[\\/]three[\\/]/, priority: 2}, {name: "kit", test: /node_modules[\\/](lucide-svelte|@floating-ui|fzf)[\\/]/, priority: 1}]}}},
  },
  server: {host: "0.0.0.0", port: 49280, strictPort: true},
});
