/*
  Writes src/chrome/mdi-subset.json: only the Material Design icons the outer chrome uses (every "mdi:name" string in
  src/), so the bundle does not carry the whole 7000-icon set. Run after adding an icon: node scripts/mdi-subset.mjs
*/
import {readFileSync, writeFileSync, readdirSync, statSync} from "node:fs";
import {join} from "node:path";

const root = new URL("../src/", import.meta.url).pathname;
const full = JSON.parse(readFileSync(new URL("../node_modules/@iconify-json/mdi/icons.json", import.meta.url)));

/** Query. Every file under a folder. */
function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const used = new Set();
for (const file of walk(root).filter(path => /\.(svelte|js)$/.test(path))) {
  for (const match of readFileSync(file, "utf8").matchAll(/mdi:([a-z0-9-]+)/g)) used.add(match[1]);
}
const icons = {};
for (const name of used) {
  if (!full.icons[name]) throw new Error(`mdi has no icon named ${name}`);
  icons[name] = full.icons[name];
}
writeFileSync(join(root, "chrome/mdi-subset.json"), JSON.stringify({prefix: "mdi", width: full.width, height: full.height, icons}));
console.log(`mdi-subset.json: ${used.size} icons: ${[...used].sort().join(", ")}`);
