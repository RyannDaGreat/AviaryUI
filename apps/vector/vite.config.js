import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";

const ICONS_JSON = join(import.meta.dirname, "node_modules/@iconify-json/mdi/icons.json");
const SOURCE_DIR = join(import.meta.dirname, "src");
const VIRTUAL_ID = "virtual:mdi-used";
const RESOLVED_ID = "\0" + VIRTUAL_ID;
const ICON_NAME = /mdi:([a-z0-9-]+)/g;

/**
 * Query (reads the source tree). Every file under a folder, recursively.
 *
 * @param {string} dir - Folder to walk
 * @returns {string[]} File paths
 *
 * @example filesUnder("src") // ["src/App.svelte", "src/canvas/Canvas.svelte", ...]
 */
const filesUnder = dir => readdirSync(dir, {withFileTypes: true}).flatMap(e => (e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)]));

/**
 * Query (reads the source tree and the mdi set). The mdi collection cut down to the icons the source names as "mdi:<name>",
 * with the aliases they use and those aliases' parents. The full set is 2.8 MB, the cut-down set a few KB.
 *
 * @returns {object} An Iconify collection {prefix, width, height, icons, aliases}
 *
 * @example usedIcons().icons["undo"] // {body: "<path d=.../>"}
 */
function usedIcons() {
  const all = JSON.parse(readFileSync(ICONS_JSON, "utf8"));
  const names = new Set();
  for (const file of filesUnder(SOURCE_DIR)) for (const [, name] of readFileSync(file, "utf8").matchAll(ICON_NAME)) names.add(name);
  const out = {prefix: all.prefix, width: all.width, height: all.height, icons: {}, aliases: {}};
  const take = name => {
    if (all.icons[name]) { out.icons[name] = all.icons[name]; return; }
    const alias = all.aliases[name];
    if (!alias) throw new Error(`Icon "mdi:${name}" is named in the source but does not exist in @iconify-json/mdi.`);
    out.aliases[name] = alias;
    take(alias.parent);
  };
  names.forEach(take);
  return out;
}

/** Command-free Vite plugin: serves `virtual:mdi-used`, the cut-down icon collection (see usedIcons). */
const mdiUsed = () => ({
  name: "mdi-used",
  resolveId: id => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
  load: id => (id === RESOLVED_ID ? `export default ${JSON.stringify(usedIcons())};` : undefined),
});

export default defineConfig({
  base: "./",
  plugins: [svelte(), mdiUsed()],
  build: {outDir: "../../docs/vector", emptyOutDir: true},
});
