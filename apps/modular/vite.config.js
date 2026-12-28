import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

export default defineConfig({
  base: "./",  // served from a subfolder (GitHub Pages: /<repo>/modular/)
  plugins: [svelte()],
  build: {outDir: "../../docs/modular", emptyOutDir: true},
});
