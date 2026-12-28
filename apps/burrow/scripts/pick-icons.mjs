/**
 * Command. Bundles only the mdi icons the source uses: scans src/ for "mdi:<name>" and writes src/icons.json
 * (an Iconify collection with just those icons), so the build does not ship all 7000 (3 MB).
 */
import {readdirSync, readFileSync, writeFileSync, statSync} from "node:fs";
import {join, dirname} from "node:path";
import {fileURLToPath} from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src");
const ICON_PATTERN = /mdi:([a-z0-9-]+)/g;
const SCANNED = /\.(svelte|js|json)$/;

/** Query. Every file path under a folder. */
const walk = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});

const names = new Set();
for (const file of walk(src)) {
  if (!SCANNED.test(file) || file.endsWith("icons.json")) continue;
  for (const [, name] of readFileSync(file, "utf8").matchAll(ICON_PATTERN)) names.add(name);
}
const mdi = JSON.parse(readFileSync(join(root, "node_modules/@iconify-json/mdi/icons.json"), "utf8"));
const icons = {};
for (const name of [...names].sort()) {
  const data = mdi.icons[name];
  if (data) { icons[name] = data; continue; }
  const alias = mdi.aliases?.[name];
  if (!alias) throw new Error(`Icon "mdi:${name}" does not exist in @iconify-json/mdi`);
  icons[alias.parent] = mdi.icons[alias.parent];
  icons[name] = {...alias};
}
const out = {prefix: "mdi", width: mdi.width, height: mdi.height, icons};
writeFileSync(join(src, "icons.json"), JSON.stringify(out));
console.log(`icons: ${Object.keys(icons).length} bundled`);
