import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import icons from "./vite-icons.js";

const NODE_STUB = new URL("./src/lib/nodeStub.js", import.meta.url).pathname;  // @tracespace/core imports these two for disk access only (see nodeStub.js)

export default defineConfig({
  base: "./",
  plugins: [svelte(), icons()],
  resolve: {alias: {"node:fs/promises": NODE_STUB, "node:path": NODE_STUB}},
  build: {outDir: "../../docs/pcb", emptyOutDir: true, chunkSizeWarningLimit: 2500},  // three.js and the PDF writer are big; the app is a tool, not a page
});
