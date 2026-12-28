// Dev server for the realism sheets: serves apps/voxel with hot reload OFF. Other agents edit the shared tree all day, and a pushed page
// reload would kill a sheet run halfway. The page only picks up new source when the driver reloads it (daemon.cjs /reload).
// Run: cd apps/voxel && npx vite --config dev/vite.realism.config.mjs --host 0.0.0.0 --port 49551 --strictPort
import {defineConfig} from "vite";
import {resolve, dirname} from "node:path";
import {fileURLToPath} from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// own dependency cache: the default one (node_modules/.vite) is shared with every other dev server of this app, and two configs would keep re-optimising it
const CACHE = resolve(APP, "../../agents/.scratchpad/voxel2/realism/vite-cache");
export default defineConfig({
  root: APP,
  cacheDir: CACHE,
  worker: {format: "es"},
  server: {hmr: false, fs: {allow: [APP]}},
  optimizeDeps: {noDiscovery: true, include: ["alea", "simplex-noise", "three"]},
});
