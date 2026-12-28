// Writes src/icons.json: only the mdi icons the source uses (the full set is 3 MB). Run by `npm run icons` before dev and build.
import {readFileSync, writeFileSync, readdirSync, statSync} from "node:fs";
import {join} from "node:path";

const SOURCE = "src", OUTPUT = "src/icons.json", PATTERN = /mdi:([a-z0-9-]+)/g;
const mdi = JSON.parse(readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8"));

/** Lists every file under a folder. */
const walk = dir => readdirSync(dir).flatMap(name => { const path = join(dir, name); return statSync(path).isDirectory() ? walk(path) : [path]; });

const used = new Set();
for (const file of walk(SOURCE).filter(f => /\.(svelte|js)$/.test(f))) for (const m of readFileSync(file, "utf8").matchAll(PATTERN)) used.add(m[1]);

const icons = {};
for (const name of [...used].sort()) {
  const alias = mdi.aliases?.[name], source = mdi.icons[name] ?? mdi.icons[alias?.parent];
  if (!source) throw new Error(`mdi has no icon named "${name}"`);
  icons[name] = source;
}
writeFileSync(OUTPUT, JSON.stringify({prefix: "mdi", width: mdi.width, height: mdi.height, icons}));
console.log(`icons.json: ${Object.keys(icons).length} icons`);
