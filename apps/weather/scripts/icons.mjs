// Command. Writes src/icons.json: only the mdi icons the source uses, so the bundle does not carry the whole 3 MB set.
// Finds every "mdi:<name>" in src/ (components, lib, aviary kit, demos index) and copies those icons out of @iconify-json/mdi.
// Run after adding an icon: npm run icons. A name that is not in the set stops the script with its name.
import {readFileSync, writeFileSync, readdirSync, statSync} from "node:fs";
import {join, dirname} from "node:path";
import {fileURLToPath} from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set(["dev"]);  // the dev harnesses are not in the build
const SOURCE_EXTENSIONS = /\.(svelte|js)$/;

/** Query. Every source file under a folder, skipping SKIP_DIRS. */
function sourceFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return SKIP_DIRS.has(name) ? [] : sourceFiles(path);
    return SOURCE_EXTENSIONS.test(name) ? [path] : [];
  });
}

const names = new Set();
for (const file of sourceFiles(join(root, "src"))) {
  for (const [, name] of readFileSync(file, "utf8").matchAll(/mdi:([a-z0-9]+(?:-[a-z0-9]+)*)/g)) names.add(name);
}

const set = JSON.parse(readFileSync(join(root, "node_modules/@iconify-json/mdi/icons.json"), "utf8"));
const icons = {};
for (const name of [...names].sort()) {
  const icon = set.icons[name] ?? (set.aliases[name] && {...set.icons[set.aliases[name].parent], ...set.aliases[name]});
  if (!icon) throw new Error(`mdi:${name} is not in @iconify-json/mdi`);
  icons[name] = icon;
}
writeFileSync(join(root, "src/icons.json"), JSON.stringify({prefix: "mdi", width: set.width, height: set.height, icons}));
console.log(`src/icons.json: ${Object.keys(icons).length} icons`);
