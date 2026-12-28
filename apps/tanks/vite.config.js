import {readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";
import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

const VIRTUAL = "virtual:icons";
const ICON_NAME = /mdi:[a-z0-9-]+/g;

/**
 * Command. Lists every file under a folder (recursively).
 *
 * @param {string} dir
 * @returns {string[]}
 */
function walk(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

/**
 * Vite plugin: `virtual:icons` is the Iconify mdi collection cut down to the icons the source names ("mdi:name"), so the
 * app bundles a few dozen icons instead of all 7000 (about 3 MB). An icon name that does not exist stops the build.
 */
function usedIcons() {
  return {
    name: "used-icons",
    resolveId: (source) => (source === VIRTUAL ? "\0" + VIRTUAL : null),
    load(id) {
      if (id !== "\0" + VIRTUAL) return null;
      const names = new Set();
      for (const file of walk("src")) if (/\.(svelte|js)$/.test(file)) for (const m of readFileSync(file, "utf8").matchAll(ICON_NAME)) names.add(m[0].slice(4));
      const full = JSON.parse(readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8")), icons = {}, aliases = {};
      const missing = [];
      for (const name of names) {
        if (full.icons[name]) icons[name] = full.icons[name];
        else if (full.aliases?.[name]) { aliases[name] = full.aliases[name]; icons[full.aliases[name].parent] = full.icons[full.aliases[name].parent]; }
        else missing.push(name);
      }
      if (missing.length) throw new Error("These mdi icons do not exist: " + missing.join(", "));
      return `export default ${JSON.stringify({prefix: "mdi", width: full.width, height: full.height, icons, aliases})};`;
    },
  };
}

// base './' and a relative outDir: the site is served from a sub-folder on GitHub Pages.
export default defineConfig({
  base: "./",
  plugins: [usedIcons(), svelte()],
  build: {outDir: "../../docs/tanks", emptyOutDir: true},
});
