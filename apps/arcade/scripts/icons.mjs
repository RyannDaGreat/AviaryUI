// Command. Writes src/lib/icons.json: only the mdi icons the source uses (the full set is 3 MB).
// Run: npm run icons (dev and build run it first). Paths are relative to apps/arcade. Exits 1 if a named icon does not exist.
import fs from "fs";
import path from "path";

const full = JSON.parse(fs.readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8"));
const used = new Set();
const walk = dir => {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(svelte|js)$/.test(entry.name)) for (const match of fs.readFileSync(file, "utf8").matchAll(/mdi:([a-z0-9-]+)/g)) used.add(match[1]);
  }
};
walk("src");
const icons = {}, aliases = {}, missing = [];
for (const name of used) {
  if (full.icons[name]) icons[name] = full.icons[name];
  else if (full.aliases?.[name]) { aliases[name] = full.aliases[name]; icons[full.aliases[name].parent] = full.icons[full.aliases[name].parent]; }
  else missing.push(name);
}
fs.writeFileSync("src/lib/icons.json", JSON.stringify({prefix: "mdi", width: full.width, height: full.height, icons, aliases}));
console.log(`icons: ${Object.keys(icons).length} written`, missing.length ? `MISSING: ${missing.join(", ")}` : "");
if (missing.length) process.exit(1);
