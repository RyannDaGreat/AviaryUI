import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";

const SOURCE_DIR = "src";
const ICON_NAME = /mdi:([a-z0-9-]+)/g;
const VIRTUAL_ID = "virtual:mdi-used";
const RESOLVED_ID = "\0" + VIRTUAL_ID;

/**
 * Query. Every file under a folder, recursively.
 *
 * @param {string} dir
 * @returns {string[]} file paths
 */
function filesUnder(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)]);
}

/**
 * Pure function. The part of an Iconify collection that holds the named icons (aliases bring their parent along).
 *
 * @param {{prefix: string, icons: object, aliases?: object}} collection
 * @param {Iterable<string>} names - icon names without the prefix
 * @returns {object} a smaller collection
 *
 * @example trimCollection({prefix: "m", icons: {a: {body: "x"}, b: {body: "y"}}}, ["a"]) // {prefix: "m", icons: {a: {body: "x"}}, aliases: {}}
 */
export function trimCollection(collection, names) {
  const {icons, aliases = {}, ...rest} = collection;
  const keptIcons = {}, keptAliases = {};
  const keep = name => {
    if (icons[name]) keptIcons[name] = icons[name];
    else if (aliases[name]) { keptAliases[name] = aliases[name]; keep(aliases[name].parent); }
    else throw new Error(`Icon "${collection.prefix}:${name}" does not exist`);
  };
  for (const name of names) keep(name);
  return {...rest, icons: keptIcons, aliases: keptAliases};
}

/** The mdi icons the source uses, as a small collection: the whole set is 3 MB and the app uses about 50 icons. */
function usedIcons() {
  return {
    name: "used-mdi-icons",
    resolveId: id => id === VIRTUAL_ID ? RESOLVED_ID : null,
    load(id) {
      if (id !== RESOLVED_ID) return null;
      const names = new Set();
      for (const file of filesUnder(SOURCE_DIR)) for (const match of readFileSync(file, "utf8").matchAll(ICON_NAME)) names.add(match[1]);
      const mdi = JSON.parse(readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8"));
      return `export default ${JSON.stringify(trimCollection(mdi, names))};`;
    },
  };
}

/* Static build into the suite's docs/platform folder; relative paths so it works from any subfolder URL. */
export default defineConfig({
  base: "./",
  plugins: [usedIcons(), svelte()],
  build: {outDir: "../../docs/platform", emptyOutDir: true},
});
