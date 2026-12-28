// Dev server for dev/lanterns.html: serves apps/voxel with hot reload OFF (other agents edit the tree all day and a pushed reload kills a shot run).
// Run: cd apps/voxel && npx vite --config dev/vite.lanterns.config.mjs --host 0.0.0.0 --port 49660 --strictPort
import {defineConfig} from "vite";
import {resolve, dirname} from "node:path";
import {fileURLToPath} from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// own dependency cache, so this server never fights the other dev servers over node_modules/.vite
const CACHE = resolve(APP, "../../agents/.scratchpad/lanterns3/vite-cache");
export default defineConfig({
  root: APP,
  cacheDir: CACHE,
  worker: {format: "es"},
  server: {hmr: false, fs: {allow: [APP]}},
  optimizeDeps: {noDiscovery: true, include: ["alea", "simplex-noise", "three"]},
});
