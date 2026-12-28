import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {readFileSync, readdirSync, statSync} from "node:fs";
import {join} from "node:path";
import {getIcons} from "@iconify/utils";

const ICON_MODULE = "virtual:icons";
const RESOLVED_ICON_MODULE = "\0" + ICON_MODULE;
const ICON_PATTERN = /["'`]mdi:([a-z0-9-]+)["'`]/g;
const SOURCE_EXTENSIONS = /\.(svelte|js)$/;

/**
 * Query. Every file under a folder, recursively (reads the file system).
 * @param {string} folder
 * @returns {string[]}
 */
function walk(folder) {
  return readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/**
 * Query. The names of every mdi icon the source mentions as a quoted "mdi:name" (reads the file system).
 * @param {string} folder
 * @returns {string[]} sorted, unique
 * @example iconNames("src") // ["account", "arrow-left", ...]
 */
function iconNames(folder) {
  const names = new Set();
  for (const file of walk(folder).filter(path => SOURCE_EXTENSIONS.test(path) && !path.includes("generated"))) {
    for (const match of readFileSync(file, "utf8").matchAll(ICON_PATTERN)) names.add(match[1]);
  }
  return [...names].sort();
}

/** Vite plugin: `virtual:icons` is an Iconify collection holding only the mdi icons the source uses (the full set is 3 MB). */
function usedIcons() {
  return {
    name: "used-icons",
    resolveId: id => (id === ICON_MODULE ? RESOLVED_ICON_MODULE : undefined),
    load(id) {
      if (id !== RESOLVED_ICON_MODULE) return undefined;
      const mdi = JSON.parse(readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8"));
      const names = iconNames("src");
      const collection = getIcons(mdi, names);
      const missing = names.filter(name => !collection?.icons[name] && !collection?.aliases?.[name]);
      if (missing.length) throw new Error(`Unknown mdi icons: ${missing.join(", ")}`);
      return `export default ${JSON.stringify(collection)};`;
    },
    handleHotUpdate({file, server}) {
      if (!SOURCE_EXTENSIONS.test(file)) return;
      const module = server.moduleGraph.getModuleById(RESOLVED_ICON_MODULE);
      if (module) server.moduleGraph.invalidateModule(module);
    },
  };
}

// maplibre-gl is one library of about 1 MB that cannot be split, so the default 500 kB chunk warning cannot be met; the limit
// sits just above it (the app code is split into lazy chunks: demos, formats).
const MAPLIBRE_CHUNK_KB = 1100;

export default defineConfig({
  base: "./",
  plugins: [svelte(), usedIcons()],
  build: {
    outDir: "../../docs/maps", emptyOutDir: true, chunkSizeWarningLimit: MAPLIBRE_CHUNK_KB,
    // The map library and the geometry library are libraries of their own: the app's code loads and caches apart from them.
    rolldownOptions: {output: {codeSplitting: {groups: [
      {name: "maplibre", test: /node_modules[\\/]maplibre-gl/},
      {name: "turf", test: /node_modules[\\/]@turf/},
    ]}}},
  },
  worker: {format: "es"},
});
