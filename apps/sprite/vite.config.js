import fs from "node:fs";
import path from "node:path";
import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

const ICONS_MODULE = "virtual:mdi-icons";
const RESOLVED = "\0" + ICONS_MODULE;
const SOURCE_DIR = path.resolve("src");
const ICON_NAME = /mdi:([a-z0-9-]+)/g;

/** Query. Every file under a folder, recursively. */
function filesUnder(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(full) : [full];
  });
}

/**
 * Vite plugin. The icon set is 3 MB, so the bundle carries only the Material Design icons that the source names
 * ("mdi:pencil"): this plugin scans src/ for them and serves a collection holding just those, as `virtual:mdi-icons`.
 * An icon name that does not exist in the set fails the build, naming the icon.
 */
function usedIcons() {
  return {
    name: "used-mdi-icons",
    resolveId: id => (id === ICONS_MODULE ? RESOLVED : null),
    load(id) {
      if (id !== RESOLVED) return null;
      const set = JSON.parse(fs.readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8"));
      const names = new Set();
      for (const file of filesUnder(SOURCE_DIR)) {
        if (!/\.(svelte|js)$/.test(file)) continue;
        for (const [, name] of fs.readFileSync(file, "utf8").matchAll(ICON_NAME)) names.add(name);
      }
      const icons = {};
      for (const name of [...names].sort()) {
        const found = set.icons[name] ?? (set.aliases[name] && set.icons[set.aliases[name].parent]);
        if (!found) throw new Error(`Icon "mdi:${name}" is not in the Material Design set`);
        icons[name] = found;
      }
      return `export default ${JSON.stringify({prefix: "mdi", width: set.width, height: set.height, icons})};`;
    },
    handleHotUpdate({file, server}) {
      if (!/\.(svelte|js)$/.test(file) || !file.startsWith(SOURCE_DIR)) return;
      const module = server.moduleGraph.getModuleById(RESOLVED);
      if (module) server.moduleGraph.invalidateModule(module);
    },
  };
}

export default defineConfig({
  plugins: [usedIcons(), svelte()],
  base: "./",  // served from a subfolder on GitHub Pages
  build: {outDir: "../../docs/sprite", emptyOutDir: true, rolldownOptions: {checks: {pluginTimings: false}}},  // the timing table is a report, not a warning
});
