import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {pyodideFiles} from "./vite-pyodide.js";
import {mdiIcons} from "./vite-icons.js";

// base './': the site works from any subfolder URL (GitHub Pages serves /<repo>/code/). Workers are ES modules, because
// Monaco's language workers and the runtime workers import modules.
export default defineConfig({
  base: "./",
  plugins: [svelte(), pyodideFiles(), mdiIcons()],
  worker: {format: "es"},
  build: {
    outDir: "../../docs/code", emptyOutDir: true, target: "es2022",
    // Monaco is one library of several MB (the editor, and 80+ language grammars as lazy chunks); it is split from the app so the
    // app's own code loads and caches separately. The limit is Monaco's own chunk size; nothing else comes near it.
    chunkSizeWarningLimit: 6000,
    rolldownOptions: {output: {codeSplitting: {groups: [
      {name: "monaco", test: /node_modules\/monaco-editor\//},
      {name: "xterm", test: /node_modules\/@xterm\//},
    ]}}},
  },
  optimizeDeps: {exclude: ["pyodide"], entries: ["index.html"], include: ["sucrase", "es-module-lexer", "buffer"]},  // the runtime workers import these; listed so the first run does not re-bundle and reload the page  // only the app: demo projects under src/demos hold their own index.html files
});
