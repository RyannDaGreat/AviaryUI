/**
 * Vite plugin: the `virtual:mdi-subset` module, an Iconify collection holding only the mdi icons the source mentions
 * (as "mdi:name"). The full set is 3 MB of JSON; the app uses about a hundred icons. Every icon name in the source is a
 * literal, so a scan finds them all; a name that is not in the set fails the build loudly.
 */
import {readFileSync, readdirSync, statSync} from "node:fs";
import {join} from "node:path";
import {createRequire} from "node:module";

const VIRTUAL = "virtual:mdi-subset", RESOLVED = `\0${VIRTUAL}`;
const ICON_NAME = /mdi:([a-z0-9]+(?:-[a-z0-9]+)*)/g;

/**
 * Pure function (reads files). Every "mdi:name" in the files under a folder.
 *
 * @param {string} folder
 * @returns {Set<string>} the names, without the prefix
 */
function iconNames(folder) {
  const names = new Set();
  for (const entry of readdirSync(folder)) {
    const path = join(folder, entry);
    if (statSync(path).isDirectory()) { for (const name of iconNames(path)) names.add(name); continue; }
    if (!/\.(svelte|js)$/.test(entry)) continue;
    for (const [, name] of readFileSync(path, "utf8").matchAll(ICON_NAME)) names.add(name);
  }
  return names;
}

/** @param {{src: string}} options - the folder to scan */
export function iconSubset({src}) {
  return {
    name: "icon-subset",
    resolveId: id => id === VIRTUAL ? RESOLVED : undefined,
    load(id) {
      if (id !== RESOLVED) return undefined;
      const full = createRequire(import.meta.url)("@iconify-json/mdi/icons.json");
      const icons = {}, aliases = {};
      for (const name of iconNames(src)) {
        if (full.icons[name]) icons[name] = full.icons[name];
        else if (full.aliases[name]) { aliases[name] = full.aliases[name]; icons[full.aliases[name].parent] = full.icons[full.aliases[name].parent]; }
        else throw new Error(`Icon "mdi:${name}" is not in @iconify-json/mdi`);
      }
      return `export default ${JSON.stringify({prefix: "mdi", width: full.width, height: full.height, icons, aliases})};`;
    },
  };
}
