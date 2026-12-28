import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {iconSubset} from "./icon-subset.js";

// Static site for GitHub Pages: relative asset paths, built into the suite's docs/ folder.
export default defineConfig({
  base: "./",
  plugins: [svelte(), iconSubset({src: "./src"})],
  worker: {format: "es"},
  build: {
    outDir: "../../docs/audio", emptyOutDir: true,
    rolldownOptions: {checks: {pluginTimings: false}},  // the timing hint is advice about build speed, not a problem with the output
    chunkSizeWarningLimit: 700,  // kB. The Ogg Vorbis encoder's wasm (606 kB) is one lazy chunk, loaded only when someone exports Ogg; it cannot be split further
  },
});
