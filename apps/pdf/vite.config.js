import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

// Relative base: the site is served from a subfolder (GitHub Pages /<repo>/pdf/).
export default defineConfig({
  base: "./",
  plugins: [svelte()],
  build: {
    outDir: "../../docs/pdf", emptyOutDir: true, target: "es2022",
    chunkSizeWarningLimit: 2048,  // pdf.js alone is ~1 MB minified; one lazy chunk per library is the point, not a warning
    rolldownOptions: {checks: {bundlerTimings: false}},  // the timing report is a profiler printout on every build, not a problem in this code
  },
  worker: {format: "es"},
  server: {fs: {allow: [".."]}},
});
