import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

// Cross-origin isolation lets ONNX Runtime use threaded WASM (SharedArrayBuffer). The dev server sends the headers;
// on GitHub Pages, public/coi-serviceworker.js adds them (Pages cannot set headers).
const ISOLATION_HEADERS = {"Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp"};

export default defineConfig({
  base: "./",
  plugins: [svelte()],
  worker: {format: "es"},
  server: {headers: ISOLATION_HEADERS},
  preview: {headers: ISOLATION_HEADERS},
  build: {
    outDir: "../../docs/transcribe",
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 1500,  // the ONNX Runtime + transformers worker bundle is ~1 MB minified by itself; it loads in the worker, not on the page
  },
});
