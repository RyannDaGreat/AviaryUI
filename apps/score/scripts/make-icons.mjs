/**
 * Command. Writes src/icons-used.json: only the mdi icons the source names ("mdi:name"), so the bundle does not carry the
 * full 3 MB set. Run by `npm run dev` and `npm run build`. Fails loudly when a named icon does not exist.
 */
import {readFileSync, readdirSync, writeFileSync, statSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_EXTENSIONS = /\.(svelte|js|json)$/;
const ICON_NAME = /["'`]mdi:([a-z0-9-]+)["'`]/g;

/** Query. All source files under a folder, recursively (skips the generated file itself). */
function* walk(folder) {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (SOURCE_EXTENSIONS.test(name) && name !== 'icons-used.json') yield path;
  }
}

const used = new Set();
for (const file of walk(join(root, 'src'))) for (const match of readFileSync(file, 'utf8').matchAll(ICON_NAME)) used.add(match[1]);

const set = JSON.parse(readFileSync(join(root, 'node_modules/@iconify-json/mdi/icons.json'), 'utf8'));
const icons = {};
for (const name of [...used].sort()) {
  const real = set.icons[name] ?? set.icons[set.aliases?.[name]?.parent];
  if (!real) throw new Error(`Icon mdi:${name} does not exist in @iconify-json/mdi`);
  icons[name] = real;
}
writeFileSync(join(root, 'src/icons-used.json'), JSON.stringify({prefix: 'mdi', width: set.width, height: set.height, icons}));
console.log(`icons: ${Object.keys(icons).length} of ${Object.keys(set.icons).length} mdi icons written to src/icons-used.json`);
