import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

// Built into the suite's docs/ folder; base './' so it works from any subfolder URL (GitHub Pages).
export default defineConfig({
  plugins: [svelte()],
  base: "./",
  build: {outDir: "../../docs/weather", emptyOutDir: true},
});
