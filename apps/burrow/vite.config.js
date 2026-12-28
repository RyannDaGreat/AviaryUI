import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

export default defineConfig({
  base: "./",  // the site is served from a subfolder (GitHub Pages)
  plugins: [svelte()],
  worker: {format: "es"},
  build: {
    outDir: "../../docs/burrow",
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        // Split the app so that no file passes the 500 kB warning size: libraries, the game's data tables, its pixel art, and the rest.
        codeSplitting: {
          groups: [
            {name: "vendor", test: /node_modules/},
            {name: "game-data", test: /src[\\/]game[\\/]data/},
            {name: "game-art", test: /src[\\/]game[\\/]art/},
          ],
        },
      },
    },
  },
});
