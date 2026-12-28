/**
 * Vite plugin (Command): the virtual module `virtual:mdi-icons`, an Iconify collection holding only the Material Design
 * icons the app's source mentions. The full set is 3 MB of JSON; the app uses about 250. In dev the full set loads (so a
 * new icon name just works); in a build only the names found in `src/` (outside the demos and dev harnesses) are kept.
 */
import fs from "node:fs";
import path from "node:path";

const VIRTUAL = "virtual:mdi-icons";
const RESOLVED = "\0" + VIRTUAL;
const SOURCE_ROOT = path.resolve("src");
const SKIPPED = ["demos", "dev"].map(name => path.join(SOURCE_ROOT, name));
const NAME_PATTERN = /[a-z0-9]+(?:-[a-z0-9]+)*/g;  // every word-with-hyphens in the source: an icon name is one of them

/** Query. Every source file's text under a folder (skipping the folders in SKIPPED). */
function sourceTexts(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED.includes(full) ? [] : sourceTexts(full);
    return /\.(svelte|js|css)$/.test(entry.name) ? [fs.readFileSync(full, "utf8")] : [];
  });
}

/**
 * Pure function. The part of an Iconify collection whose icon names are in `wanted` (aliases keep the icon they point to).
 *
 * @param {{prefix: string, icons: Record<string, object>, aliases?: Record<string, {parent: string}>, width?: number, height?: number}} collection
 * @param {Set<string>} wanted
 * @returns {typeof collection}
 *
 * @example subsetOf({prefix: "mdi", icons: {a: {body: "x"}, b: {body: "y"}}}, new Set(["a"])).icons // {a: {body: "x"}}
 */
export function subsetOf(collection, wanted) {
  const icons = {}, aliases = {};
  for (const name of wanted) {
    if (collection.icons[name]) icons[name] = collection.icons[name];
    else if (collection.aliases?.[name]) { aliases[name] = collection.aliases[name]; icons[collection.aliases[name].parent] = collection.icons[collection.aliases[name].parent]; }
  }
  return {...collection, icons, aliases};
}

export function mdiIcons() {
  let build = false;
  return {
    name: "penguin-mdi-icons",
    configResolved(config) { build = config.command === "build"; },
    resolveId(id) { return id === VIRTUAL ? RESOLVED : null; },
    load(id) {
      if (id !== RESOLVED) return null;
      const collection = JSON.parse(fs.readFileSync(path.resolve("node_modules/@iconify-json/mdi/icons.json"), "utf8"));
      if (!build) return `export default ${JSON.stringify(collection)};`;
      const wanted = new Set(sourceTexts(SOURCE_ROOT).flatMap(text => text.match(NAME_PATTERN) ?? []));
      return `export default ${JSON.stringify(subsetOf(collection, wanted))};`;
    },
  };
}
