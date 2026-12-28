/**
 * Command. Writes src/lib/icons.json: only the Material Design Icons this app uses. The full set is 3 MB; the app needs a
 * few dozen. Run after adding an icon: `npm run icons` (it scans src/ for "mdi:name").
 */
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SOURCE_FOLDER = join(ROOT, 'src');
const OUTPUT = join(SOURCE_FOLDER, 'lib', 'icons.json');
const ICON_PATTERN = /mdi:([a-z0-9-]+)/g;

/**
 * Query. Every file under a folder.
 *
 * @param {string} folder
 * @returns {string[]}
 */
function walk(folder) {
  return readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const used = new Set();
for (const file of walk(SOURCE_FOLDER)) {
  if (!/\.(svelte|js)$/.test(file) || file === OUTPUT) continue;
  for (const match of readFileSync(file, 'utf8').matchAll(ICON_PATTERN)) used.add(match[1]);
}
const full = JSON.parse(readFileSync(join(ROOT, 'node_modules/@iconify-json/mdi/icons.json'), 'utf8'));
const missing = [...used].filter(name => !full.icons[name] && !full.aliases?.[name]);
if (missing.length) throw new Error(`Unknown mdi icons: ${missing.join(', ')}`);
const icons = Object.fromEntries([...used].sort().filter(name => full.icons[name]).map(name => [name, full.icons[name]]));
const aliases = Object.fromEntries([...used].sort().filter(name => full.aliases?.[name]).map(name => [name, full.aliases[name]]));
const parents = Object.values(aliases).map(alias => alias.parent).filter(parent => !icons[parent]);
for (const parent of parents) icons[parent] = full.icons[parent];
writeFileSync(OUTPUT, JSON.stringify({prefix: 'mdi', width: full.width, height: full.height, icons, aliases}));
console.log(`${Object.keys(icons).length} icons, ${Object.keys(aliases).length} aliases -> src/lib/icons.json`);
