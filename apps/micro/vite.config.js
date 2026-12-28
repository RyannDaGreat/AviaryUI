import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

/** The dev server port given in the task; the build goes to docs/micro/ so GitHub Pages serves it from a subfolder. */
const DEV_PORT = 49290;

/** Libraries that get their own chunk, so the app code stays small and each library caches on its own. */
const VENDOR_CHUNKS = [
  {name: "codemirror-core", test: /node_modules[\\/](@codemirror[\\/](view|state)|crelt|style-mod|w3c-keyname)[\\/]/},
  {name: "codemirror-language", test: /node_modules[\\/](@codemirror[\\/](language|lang-cpp)|@lezer)[\\/]/},
  {name: "codemirror", test: /node_modules[\\/](@codemirror|codemirror)[\\/]/},
  {name: "avr8js", test: /node_modules[\\/]avr8js[\\/]/},
  {name: "svelte", test: /node_modules[\\/]svelte[\\/]/},
];

export default defineConfig({
  base: "./",
  plugins: [svelte()],
  build: {
    outDir: "../../docs/micro",
    emptyOutDir: true,
    rolldownOptions: {output: {codeSplitting: {groups: VENDOR_CHUNKS}}},
  },
  server: {host: "0.0.0.0", port: DEV_PORT, strictPort: true, allowedHosts: true},
  worker: {format: "es"},
});
