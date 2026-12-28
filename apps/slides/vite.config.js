import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

// Served from a subfolder on GitHub Pages: relative asset paths, built next to the other apps in docs/.
export default defineConfig({
  base: "./",
  plugins: [svelte()],
  build: {outDir: "../../docs/slides", emptyOutDir: true, chunkSizeWarningLimit: 4096},  // pptxgenjs and the bundled fonts make one large but lazy-loaded chunk; the limit is a warning only
});
