import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

// Served from a subfolder on GitHub Pages (.../<repo>/arcade/): relative asset paths, hash routing.
export default defineConfig({
  base: "./",
  plugins: [svelte()],
  build: {outDir: "../../docs/arcade", emptyOutDir: true},
  server: {host: "0.0.0.0", port: 49270, strictPort: true},
});
