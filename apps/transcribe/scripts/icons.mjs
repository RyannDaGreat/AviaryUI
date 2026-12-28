// Writes src/icons.json: only the mdi icons the source uses, so the page does not ship all ~7,000 (3 MB).
// Run after adding an icon: `npm run icons` (dev and build run it too).
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const mdi = JSON.parse(fs.readFileSync(path.join(root, "node_modules/@iconify-json/mdi/icons.json"), "utf8"));

/** Query. Every source file under a folder (recursive). */
function sourceFiles(folder) {
  return fs.readdirSync(folder, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(folder, entry.name);
    return entry.isDirectory() ? sourceFiles(full) : /\.(svelte|js)$/.test(entry.name) ? [full] : [];
  });
}

const names = new Set(sourceFiles(path.join(root, "src")).flatMap(file => [...fs.readFileSync(file, "utf8").matchAll(/mdi:([a-z0-9-]+)/g)].map(match => match[1])));
const missing = [...names].filter(name => !mdi.icons[name] && !mdi.aliases?.[name]);
if (missing.length) throw new Error(`Unknown mdi icons: ${missing.join(", ")}`);
const icons = Object.fromEntries([...names].filter(name => mdi.icons[name]).sort().map(name => [name, mdi.icons[name]]));
const aliases = Object.fromEntries([...names].filter(name => mdi.aliases?.[name]).map(name => [name, mdi.aliases[name]]));
for (const alias of Object.values(aliases)) icons[alias.parent] = mdi.icons[alias.parent];
fs.writeFileSync(path.join(root, "src/icons.json"), JSON.stringify({prefix: "mdi", width: mdi.width, height: mdi.height, icons, aliases}));
console.log(`src/icons.json: ${Object.keys(icons).length} icons`);
