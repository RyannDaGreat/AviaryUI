import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import fs from "node:fs";
import path from "node:path";

const ICON_PATTERN = /mdi:[a-z0-9-]+/g;

/**
 * Query. Every "mdi:name" written in the app's source files.
 *
 * @param {string} dir
 * @returns {Set<string>} icon names without the prefix
 */
function usedIcons(dir) {
  const names = new Set();
  for (const entry of fs.readdirSync(dir, {withFileTypes: true, recursive: true})) {
    if (!entry.isFile() || !/\.(svelte|js)$/.test(entry.name)) continue;
    for (const match of fs.readFileSync(path.join(entry.parentPath, entry.name), "utf8").matchAll(ICON_PATTERN)) names.add(match[0].slice(4));
  }
  return names;
}

/**
 * Vite plugin. `virtual:icons` is the Iconify collection cut down to the mdi icons the source names, so the bundle
 * carries a few dozen icons instead of all 7000 (3 MB). A name with no icon fails the build.
 */
function iconSubset() {
  const id = "virtual:icons", resolved = "\0virtual:icons";
  return {
    name: "icon-subset",
    resolveId: source => source === id ? resolved : null,
    load(source) {
      if (source !== resolved) return null;
      const mdi = JSON.parse(fs.readFileSync(path.resolve("node_modules/@iconify-json/mdi/icons.json"), "utf8"));
      const icons = {}, aliases = {};
      for (const name of usedIcons(path.resolve("src"))) {
        if (mdi.icons[name]) icons[name] = mdi.icons[name];
        else if (mdi.aliases?.[name]) { aliases[name] = mdi.aliases[name]; icons[mdi.aliases[name].parent] = mdi.icons[mdi.aliases[name].parent]; }
        else this.error(`Unknown icon mdi:${name}`);
      }
      return `export default ${JSON.stringify({prefix: mdi.prefix, width: mdi.width, height: mdi.height, icons, aliases})};`;
    },
  };
}

export default defineConfig({
  base: "./",  // served from a subfolder on GitHub Pages
  plugins: [svelte(), iconSubset()],
  build: {outDir: "../../docs/fluid", emptyOutDir: true},
});
