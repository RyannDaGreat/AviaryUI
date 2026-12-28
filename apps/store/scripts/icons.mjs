// Writes apps/store/src/lib/icons.json: only the mdi icons the source uses (the full set is 3 MB).
// Run: npm run icons (also runs before dev and build). Paths are relative to apps/store.
import fs from "fs";
import path from "path";
const app = ".";
const full = JSON.parse(fs.readFileSync(`${app}/node_modules/@iconify-json/mdi/icons.json`, "utf8"));
const used = new Set();
const walk = dir => { for (const entry of fs.readdirSync(dir, {withFileTypes: true})) { const p = path.join(dir, entry.name); if (entry.isDirectory()) walk(p); else if (/\.(svelte|js)$/.test(entry.name)) for (const m of fs.readFileSync(p, "utf8").matchAll(/mdi:([a-z0-9-]+)/g)) used.add(m[1]); } };
walk(`${app}/src`);
const icons = {}, aliases = {}, missing = [];
for (const name of used) {
  if (full.icons[name]) icons[name] = full.icons[name];
  else if (full.aliases?.[name]) { aliases[name] = full.aliases[name]; const parent = full.aliases[name].parent; icons[parent] = full.icons[parent]; }
  else missing.push(name);
}
fs.writeFileSync(`${app}/src/lib/icons.json`, JSON.stringify({prefix: "mdi", width: full.width, height: full.height, icons, aliases}));
console.log(`icons: ${Object.keys(icons).length} written`, missing.length ? `MISSING: ${missing.join(", ")}` : "");
if (missing.length) process.exit(1);
