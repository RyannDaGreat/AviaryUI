import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

const ICON_SET = '@iconify-json/mdi/icons.json';
const ICON_NAME = /mdi:([a-z0-9]+(?:-[a-z0-9]+)*)/g;
const VIRTUAL_ID = 'virtual:icons';
const RESOLVED_ID = '\0' + VIRTUAL_ID;

/**
 * Query. Every file under a folder that can hold an icon name (.svelte and .js), recursively.
 * @param {string} dir
 * @returns {string[]}
 */
function sourceFiles(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(svelte|js)$/.test(entry.name) ? [path] : [];
  });
}

/**
 * Vite plugin. A virtual module `virtual:icons` holding only the mdi icons the source names as a literal "mdi:name".
 * The full set is 7000 icons (3 MB); this bundles the ones used. An unknown name stops the build.
 */
function usedIcons() {
  return {
    name: 'used-icons',
    resolveId: id => id === VIRTUAL_ID ? RESOLVED_ID : null,
    load(id) {
      if (id !== RESOLVED_ID) return null;
      const set = JSON.parse(readFileSync(new URL(`./node_modules/${ICON_SET}`, import.meta.url), 'utf8'));
      const names = new Set();
      for (const file of sourceFiles(new URL('./src', import.meta.url).pathname))
        for (const match of readFileSync(file, 'utf8').matchAll(ICON_NAME)) names.add(match[1]);
      const icons = {}, aliases = {};
      for (const name of names) {
        if (set.icons[name]) icons[name] = set.icons[name];
        else if (set.aliases?.[name]) {
          aliases[name] = set.aliases[name];
          icons[set.aliases[name].parent] = set.icons[set.aliases[name].parent];
        } else throw new Error(`Icon "mdi:${name}" is not in the mdi set`);
      }
      return `export default ${JSON.stringify({prefix: 'mdi', width: set.width, height: set.height, icons, aliases})}`;
    },
    // A new icon name in any source file changes the set: drop the cached virtual module so dev picks it up.
    handleHotUpdate({server}) {
      const module = server.moduleGraph.getModuleById(RESOLVED_ID);
      if (module) server.moduleGraph.invalidateModule(module);
    },
  };
}

export default defineConfig({
  base: './',  // the site is served from a subfolder (GitHub Pages): relative paths only
  plugins: [svelte(), usedIcons()],
  build: {outDir: '../../docs/videochat', emptyOutDir: true},
});
