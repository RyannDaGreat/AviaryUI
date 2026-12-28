import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

export default defineConfig({
  plugins: [svelte()],
  base: "./",  // served from a subfolder on GitHub Pages: relative asset paths only
  build: {outDir: "../../docs/retro", emptyOutDir: true, rolldownOptions: {checks: {pluginTimings: false}}},
});
