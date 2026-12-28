/**
 * Command. Write src/icons.json: only the mdi icons the source names ("mdi:<name>" anywhere in src/), so the bundle
 * carries a few kilobytes of icons instead of the whole 7000-icon set, and no icon is fetched at runtime.
 * Runs before `vite` and `vite build` (package.json scripts).
 */
import fs from "node:fs";
import path from "node:path";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const all = JSON.parse(fs.readFileSync(path.join(root, "node_modules/@iconify-json/mdi/icons.json"), "utf8"));
const names = new Set();
const walk = dir => {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(svelte|js)$/.test(entry.name)) for (const match of fs.readFileSync(file, "utf8").matchAll(/mdi:([a-z0-9-]+)/g)) names.add(match[1]);
  }
};
walk(path.join(root, "src"));
const icons = {}, missing = [];
for (const name of [...names].sort()) {
  const alias = all.aliases?.[name]?.parent;
  if (all.icons[name]) icons[name] = all.icons[name];
  else if (alias && all.icons[alias]) icons[name] = all.icons[alias];
  else missing.push(name);
}
if (missing.length) throw new Error(`Unknown mdi icons: ${missing.join(", ")}`);
fs.writeFileSync(path.join(root, "src/icons.json"), JSON.stringify({prefix: "mdi", width: all.width ?? 24, height: all.height ?? 24, icons}));
console.log(`icons.json: ${Object.keys(icons).length} icons`);
