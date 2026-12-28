import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

// kB. The editor, the 18 demo songs with their lyric tables, and the instruments are one page chunk of about 540 kB; the MIDI
// reader (tonejs) is already a lazy chunk. Only the warning threshold, not a size cap.
const PAGE_CHUNK_KB = 700;

// base './' and hash-free single page: the site works from any subfolder URL (GitHub Pages serves /<repo>/beats/).
export default defineConfig({
  base: "./",
  plugins: [svelte()],
  // pluginTimings off: Rolldown prints a plugin-timing table when plugins take over 30% of the build, which is normal for Svelte and not a problem.
  build: {outDir: "../../docs/beats", emptyOutDir: true, chunkSizeWarningLimit: PAGE_CHUNK_KB, rolldownOptions: {checks: {pluginTimings: false}}},
});
