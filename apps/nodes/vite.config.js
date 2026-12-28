import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {readFileSync, readdirSync, statSync} from "node:fs";
import {join} from "node:path";

const MDI_ICON = /mdi:([a-z0-9-]+)/g;
const SOURCE_DIR = "src";
const VIRTUAL_ID = "virtual:mdi-subset";

/**
 * Query. Every file under a folder, recursively.
 *
 * @param {string} dir
 * @returns {string[]}
 */
function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/**
 * Query. The part of the mdi icon set the source mentions as "mdi:name": the whole set is 3 MB, the part we use is small.
 * Throws for a name the set does not have, so a typo fails the build instead of showing an empty square.
 *
 * @returns {object} Iconify icon set JSON (icons and aliases)
 */
function usedIcons() {
  const all = JSON.parse(readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8"));
  const names = new Set();
  for (const file of walk(SOURCE_DIR).filter(path => /\.(svelte|js)$/.test(path)))
    for (const match of readFileSync(file, "utf8").matchAll(MDI_ICON)) names.add(match[1]);
  const subset = {prefix: all.prefix, width: all.width, height: all.height, icons: {}, aliases: {}};
  for (const name of names) {
    if (all.icons[name]) subset.icons[name] = all.icons[name];
    else if (all.aliases?.[name]) {
      subset.aliases[name] = all.aliases[name];
      subset.icons[all.aliases[name].parent] = all.icons[all.aliases[name].parent];
    } else if (!name.endsWith("-")) throw new Error(`The icon "mdi:${name}" does not exist in @iconify-json/mdi`);
  }
  return subset;
}

/** Command. A Vite plugin serving the used part of the mdi icons as the module "virtual:mdi-subset". */
function mdiSubset() {
  const resolved = `\0${VIRTUAL_ID}`;
  return {
    name: "mdi-subset",
    resolveId: id => id === VIRTUAL_ID ? resolved : undefined,
    load: id => id === resolved ? `export default ${JSON.stringify(usedIcons())};` : undefined,
    handleHotUpdate({server}) {  // a new "mdi:" name in any file regenerates the subset
      const module = server.moduleGraph.getModuleById(resolved);
      if (module) server.moduleGraph.invalidateModule(module);
    },
  };
}

export default defineConfig({
  plugins: [svelte(), mdiSubset()],
  base: "./",  // served from a subfolder on GitHub Pages: relative asset paths only
  build: {outDir: "../../docs/nodes", emptyOutDir: true},
});
