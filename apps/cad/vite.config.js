import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {fileURLToPath} from "node:url";

const NODE_MODULE_STUB = fileURLToPath(new URL("./src/cad/kernel/stubs/node-module.js", import.meta.url));
// Hard reason for the limit: the bundled mdi icon collection (no runtime Iconify requests) is one JSON the icon runtime needs whole.
const LARGEST_CHUNK_KB = 3500;

// base './' and hash-free relative paths: the site is served from a subfolder on GitHub Pages (…/<repo>/cad/).
export default defineConfig({
  base: "./",
  plugins: [svelte()],
  worker: {format: "es"},
  resolve: {alias: {"node:module": NODE_MODULE_STUB}},
  optimizeDeps: {exclude: ["replicad-opencascadejs", "@salusoft89/planegcs"]},  // their wasm is loaded by URL; pre-bundling breaks the URL
  build: {
    outDir: "../../docs/cad", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: LARGEST_CHUNK_KB,
    rolldownOptions: {output: {codeSplitting: {groups: [
      {name: "three", test: /node_modules[\\/]three[\\/]/},
      {name: "mathjs", test: /node_modules[\\/]mathjs[\\/]/},
      {name: "icons", test: /node_modules[\\/]@iconify-json[\\/]/},
    ]}}},
  },
});
