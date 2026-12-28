/**
 * Command. Write src/icons.json: only the mdi icons the source mentions ("mdi:name"), so the bundle carries a few KB of
 * icons, not the 3 MB set. Run by `npm run dev` and `npm run build`; fails loudly on a name the set does not have.
 */
import {readFileSync, readdirSync, statSync, writeFileSync} from "node:fs";
import {join} from "node:path";

const ROOT = new URL("../", import.meta.url).pathname;
const ICON_NAME = /mdi:([a-z0-9-]+)/g;
const full = JSON.parse(readFileSync(join(ROOT, "node_modules/@iconify-json/mdi/icons.json"), "utf8"));

/**
 * Query. Every file under a folder with one of the given extensions.
 *
 * @param {string} dir - Folder
 * @param {string[]} extensions - e.g. [".svelte", ".js"]
 * @returns {string[]}
 */
function walk(dir, extensions) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path, extensions) : extensions.some(e => name.endsWith(e)) ? [path] : [];
  });
}

const names = new Set();
for (const file of walk(join(ROOT, "src"), [".svelte", ".js"])) {
  for (const match of readFileSync(file, "utf8").matchAll(ICON_NAME)) names.add(match[1]);
}
const resolve = name => full.icons[name] ?? (full.aliases[name] ? {...full.icons[full.aliases[name].parent], ...full.aliases[name]} : null);
const missing = [...names].filter(name => !resolve(name));
if (missing.length) throw new Error(`mdi has no icon called: ${missing.join(", ")}`);
const subset = {prefix: "mdi", width: full.width, height: full.height, icons: Object.fromEntries([...names].sort().map(name => [name, resolve(name)]))};
writeFileSync(join(ROOT, "src/icons.json"), JSON.stringify(subset));
console.log(`icons: ${names.size} mdi icons written to src/icons.json`);
