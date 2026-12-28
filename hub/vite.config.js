import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';
import {staticHandler} from './scripts/static-server.mjs';
import APPS from './src/apps.json' with {type: 'json'};

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DOCS = path.resolve(HERE, '../docs');
const ASSETS = 'hub-assets';  // the hub's own files in docs/; the apps own docs/<id>/
const ICON_NAME = /mdi:([a-z0-9-]+)/g;

/**
 * Query. Every source file under a folder (recursive), for the icon scan.
 *
 * @param {string} folder - Absolute folder
 * @returns {string[]} Absolute file paths
 *
 * @example sourceFiles('/hub/src')  // ['/hub/src/App.svelte', '/hub/src/apps.json', …]
 */
function sourceFiles(folder) {
  return fs.readdirSync(folder, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(folder, entry.name);
    return entry.isDirectory() ? sourceFiles(full) : /\.(svelte|js|json)$/.test(entry.name) ? [full] : [];
  });
}

/**
 * Vite plugin. `virtual:mdi-subset` exports an Iconify collection holding only the mdi icons the source names
 * ("mdi:…" in src/), so the bundle does not carry all 7000 icons. A name that mdi lacks fails the build.
 */
function mdiSubset() {
  const id = 'virtual:mdi-subset';
  return {
    name: 'mdi-subset',
    resolveId: source => source === id ? '\0' + id : null,
    load(resolved) {
      if (resolved !== '\0' + id) return null;
      const mdi = JSON.parse(fs.readFileSync(path.resolve(HERE, 'node_modules/@iconify-json/mdi/icons.json'), 'utf8'));
      const files = sourceFiles(path.resolve(HERE, 'src'));
      files.forEach(file => this.addWatchFile(file));
      const names = new Set(files.flatMap(file => [...fs.readFileSync(file, 'utf8').matchAll(ICON_NAME)].map(match => match[1])));
      const missing = [...names].filter(name => !mdi.icons[name]);
      if (missing.length) this.error(`mdi has no icon named ${missing.join(', ')}`);
      const icons = Object.fromEntries([...names].map(name => [name, mdi.icons[name]]));
      return `export default ${JSON.stringify({prefix: mdi.prefix, width: mdi.width, height: mdi.height, icons})};`;
    },
  };
}

/** Vite plugin. Before a build, removes the hub's old hashed files, since docs/ itself is never emptied (the apps live there). */
function cleanHubAssets() {
  let assets;  // the hub-assets folder of THIS build's outDir (scripts/build.sh may pass --outDir)
  return {
    name: 'clean-hub-assets', apply: 'build',
    configResolved: config => { assets = path.join(path.resolve(config.root, config.build.outDir), ASSETS); },
    buildStart: () => fs.rmSync(assets, {recursive: true, force: true}),
  };
}

/** Vite plugin. The dev server also serves the built site (docs/): previews and the apps the cards link to. */
function serveDocs() {
  const owned = ['previews', ...APPS.map(app => app.id)].map(folder => `/${folder}`);
  const owns = urlPath => owned.some(prefix => urlPath === prefix || urlPath.startsWith(prefix + '/'));
  return {name: 'serve-docs', configureServer: server => { server.middlewares.use(staticHandler(DOCS, owns)); }};
}

export default defineConfig({
  base: './',
  plugins: [svelte(), mdiSubset(), cleanHubAssets(), serveDocs()],
  build: {outDir: '../docs', emptyOutDir: false, assetsDir: ASSETS},
});
