import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";

const require = createRequire(import.meta.url);
const ICON_NAME = /mdi:([a-z0-9-]+)/g;

/**
 * Query. Every source file under a folder (recursive).
 * @param {string} dir
 * @returns {string[]}
 */
function sourceFiles(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(full) : /\.(js|svelte)$/.test(entry.name) ? [full] : [];
  });
}

/**
 * Vite plugin: `virtual:mdi-subset` holds only the mdi icons the source names ("mdi:<name>" literals), so the bundle
 * carries a few dozen icons instead of all 7000. Icon names must therefore be written out in full, never built.
 */
function mdiSubset() {
  const id = "virtual:mdi-subset", resolved = "\0" + id;
  return {
    name: "mdi-subset",
    resolveId: source => (source === id ? resolved : null),
    load(source) {
      if (source !== resolved) return null;
      const all = JSON.parse(fs.readFileSync(require.resolve("@iconify-json/mdi/icons.json"), "utf8"));
      const names = new Set();
      for (const file of sourceFiles(path.resolve("src"))) {
        this.addWatchFile(file);
        for (const match of fs.readFileSync(file, "utf8").matchAll(ICON_NAME)) names.add(match[1]);
      }
      const icons = {}, aliases = {};
      for (const name of names) {
        if (all.icons[name]) icons[name] = all.icons[name];
        else if (all.aliases?.[name]) { aliases[name] = all.aliases[name]; icons[all.aliases[name].parent] = all.icons[all.aliases[name].parent]; }
      }
      return `export default ${JSON.stringify({prefix: "mdi", width: all.width, height: all.height, icons, aliases})};`;
    },
  };
}

// Relative base: the site is served from a subfolder (GitHub Pages: /<repo>/photo/).
export default defineConfig({
  base: "./",
  plugins: [svelte(), mdiSubset()],
  build: {outDir: "../../docs/photo", emptyOutDir: true},
});
