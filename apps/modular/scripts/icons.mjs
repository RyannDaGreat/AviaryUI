// Command. Writes src/icons-mdi.json: only the mdi icons the source uses ("mdi:name" strings), so the bundle does not
// carry the whole 7000-icon set. Run after adding an icon: `npm run icons` (the build runs it too).
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mdi = JSON.parse(fs.readFileSync(path.join(root, "node_modules/@iconify-json/mdi/icons.json"), "utf8"));
const files = fs.readdirSync(path.join(root, "src"), {recursive: true}).filter(f => /\.(svelte|js)$/.test(f));
const names = new Set();
for (const f of files) for (const [, name] of fs.readFileSync(path.join(root, "src", f), "utf8").matchAll(/mdi:([a-z0-9-]+)/g)) names.add(name);
const icons = {}, aliases = {};
for (const name of names) {
  if (mdi.icons[name]) icons[name] = mdi.icons[name];
  else if (mdi.aliases?.[name]) { aliases[name] = mdi.aliases[name]; icons[mdi.aliases[name].parent] = mdi.icons[mdi.aliases[name].parent]; }
  else throw new Error(`No mdi icon "${name}"`);
}
fs.writeFileSync(path.join(root, "src/icons-mdi.json"), JSON.stringify({prefix: "mdi", width: mdi.width, height: mdi.height, icons, aliases}));
console.log(`icons-mdi.json: ${Object.keys(icons).length} icons (${[...names].sort().join(", ")})`);
