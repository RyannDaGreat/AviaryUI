import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

// Static site: relative asset paths (served from a GitHub Pages subfolder), built into the suite's docs/motion.
export default defineConfig({
  base: "./",
  plugins: [svelte()],
  build: {
    outDir: "../../docs/motion", emptyOutDir: true,
    chunkSizeWarningLimit: 4096,  // kB. The bundled icon set alone is ~3 MB (no runtime icon requests, by the suite's rules); chunks above 4 MB would still warn
    rollupOptions: {output: {manualChunks: {icons: ["@iconify-json/mdi/icons.json"], mediabunny: ["mediabunny"]}}},  // big vendor code in its own cached chunks, apart from the app
  },
  server: {host: "0.0.0.0", port: 49030, strictPort: true},
});
