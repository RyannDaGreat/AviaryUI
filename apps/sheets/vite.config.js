import {readFileSync, readdirSync, statSync} from "node:fs";
import {join, resolve} from "node:path";
import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

const VIRTUAL_ID = "virtual:mdi-icons";
const ICON_NAME = /mdi:([a-z0-9-]+)/g;  // every icon the code names, in markup, scripts and demo data

/**
 * Query. The text of every .svelte and .js file under a folder.
 *
 * @param {string} dir
 * @returns {string[]}
 */
function sourceTexts(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceTexts(path);
    return /\.(svelte|js)$/.test(name) ? [readFileSync(path, "utf8")] : [];
  });
}

/**
 * Query. An Iconify collection holding only the icons (and the aliases they need) that the source names: the whole mdi set is
 * 4 MB of JSON, the app uses about a hundred icons.
 *
 * @param {object} collection - the full Iconify JSON collection
 * @param {string[]} texts - source texts to scan for "mdi:name"
 * @returns {object}
 */
function subsetOf(collection, texts) {
  const wanted = new Set(texts.flatMap(text => [...text.matchAll(ICON_NAME)].map(match => match[1])));
  const icons = {}, aliases = {};
  for (const name of wanted) {
    if (name in collection.icons) icons[name] = collection.icons[name];
    else if (name in (collection.aliases ?? {})) {
      const alias = collection.aliases[name];
      aliases[name] = alias;
      icons[alias.parent] = collection.icons[alias.parent];
    } else throw new Error(`Icon "mdi:${name}" does not exist`);  // a typo would otherwise draw nothing, silently
  }
  return {prefix: collection.prefix, width: collection.width, height: collection.height, icons, aliases};
}

/** The bundled icon set: a virtual module with the used subset of mdi. */
const mdiSubset = () => ({
  name: "mdi-subset",
  resolveId: id => (id === VIRTUAL_ID ? `\0${VIRTUAL_ID}` : undefined),
  load(id) {
    if (id !== `\0${VIRTUAL_ID}`) return undefined;
    const collection = JSON.parse(readFileSync(resolve("node_modules/@iconify-json/mdi/icons.json"), "utf8"));
    return `export default ${JSON.stringify(subsetOf(collection, sourceTexts(resolve("src"))))};`;
  },
});

export default defineConfig({
  base: "./",  // served from a subfolder of the Penguin Suite site
  plugins: [mdiSubset(), svelte()],
  build: {outDir: "../../docs/sheets", emptyOutDir: true, chunkSizeWarningLimit: 4096},  // one spreadsheet engine + XLSX libraries: a few MB is expected, not a mistake
});
