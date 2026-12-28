import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {readFileSync, readdirSync} from "node:fs";
import {join, resolve} from "node:path";
import {BOOT_PHASES, DEFAULT_SECONDS, MIN_SHARE, STORE_KEY} from "./src/ui/loadbar.js";
import {buildListing} from "./tools/sound_listing.mjs";

const SOURCE_DIR = "src";
const ICON_NAME = /mdi:([a-z0-9-]+)/g;
const VIRTUAL_ID = "virtual:mdi-used";
const RESOLVED_ID = "\0" + VIRTUAL_ID;

/**
 * Query. Every file under a folder, recursively.
 *
 * @param {string} dir
 * @returns {string[]} file paths
 */
function filesUnder(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)]);
}

/**
 * Pure function. The part of an Iconify collection that holds the named icons (aliases bring their parent along).
 *
 * @param {{prefix: string, icons: object, aliases?: object}} collection
 * @param {Iterable<string>} names - icon names without the prefix
 * @returns {object} a smaller collection
 *
 * @example trimCollection({prefix: "m", icons: {a: {body: "x"}, b: {body: "y"}}}, ["a"]) // {prefix: "m", icons: {a: {body: "x"}}, aliases: {}}
 */
export function trimCollection(collection, names) {
  const {icons, aliases = {}, ...rest} = collection;
  const keptIcons = {}, keptAliases = {};
  const keep = name => {
    if (icons[name]) keptIcons[name] = icons[name];
    else if (aliases[name]) { keptAliases[name] = aliases[name]; keep(aliases[name].parent); }
    else throw new Error(`Icon "${collection.prefix}:${name}" does not exist`);
  };
  for (const name of names) keep(name);
  return {...rest, icons: keptIcons, aliases: keptAliases};
}

/** Query. The mdi icons the source uses, as a small collection: the whole set is 3 MB, the app uses a few dozen. */
function usedIcons() {
  return {
    name: "used-mdi-icons",
    resolveId: id => id === VIRTUAL_ID ? RESOLVED_ID : null,
    load(id) {
      if (id !== RESOLVED_ID) return null;
      const names = new Set();
      for (const file of filesUnder(SOURCE_DIR)) for (const match of readFileSync(file, "utf8").matchAll(ICON_NAME)) names.add(match[1]);
      const mdi = JSON.parse(readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8"));
      return `export default ${JSON.stringify(trimCollection(mdi, names))};`;
    },
  };
}

/** Packages the game imports dynamically (online play): they keep their own on-demand chunk instead of the vendor chunk. */
const LAZY_PACKAGES = /\/node_modules\/(trystero|@trystero-p2p|@noble)\//;

/**
 * Pure function. Chunk name of a module for Rollup's manualChunks: three.js and the other packages get chunks of their
 * own, which change less often than the game and are cached across releases.
 *
 * @param {string} id - module path
 * @returns {string|undefined} chunk name, or undefined for the default chunking
 *
 * @example vendorChunk("/a/node_modules/three/build/three.module.js") // "three"
 * @example vendorChunk("/a/node_modules/svelte/src/index.js") // "vendor"
 * @example vendorChunk("/a/src/game/game.js") // undefined
 * @example vendorChunk("/a/node_modules/trystero/dist/index.js") // undefined (loaded on demand, keeps its own chunk)
 */
export function vendorChunk(id) {
  if (!id.includes("/node_modules/") || LAZY_PACKAGES.test(id)) return undefined;
  return id.includes("/node_modules/three/") ? "three" : "vendor";
}

/**
 * Pure function. The files a built page downloads before its script runs, with their sizes in bytes: the entry chunk, every chunk it
 * imports statically (the browser preloads them) and their CSS. Dynamic imports (the game's parts) are not in it: App.svelte counts those.
 *
 * @param {object} bundle - Rollup's output bundle (file name to chunk or asset)
 * @param {string} [entry] - file name of the page's entry chunk (default: the first entry chunk; a build with two pages passes its own)
 * @returns {Record<string, number>} base file name to bytes
 *
 * @example bootSizes({"a.js": {type: "chunk", isEntry: true, code: "xx", imports: ["b.js"], viteMetadata: {importedCss: new Set(["c.css"])}}, "b.js": {type: "chunk", code: "y", imports: []}, "c.css": {type: "asset", source: "zzz"}}) // {"a.js": 2, "c.css": 3, "b.js": 1}
 */
export function bootSizes(bundle, entry = Object.keys(bundle).find(name => bundle[name].type === "chunk" && bundle[name].isEntry)) {
  const sizes = {};
  const add = name => {
    if (sizes[name] !== undefined) return;
    const item = bundle[name], body = item.type === "chunk" ? item.code : item.source;
    sizes[name] = typeof body === "string" ? Buffer.byteLength(body) : body.length;
    if (item.type === "chunk") { for (const css of item.viteMetadata?.importedCss ?? []) add(css); for (const dep of item.imports) add(dep); }
  };
  add(entry);
  return Object.fromEntries(Object.entries(sizes).map(([name, bytes]) => [name.split("/").pop(), bytes]));
}

/** The only page with the first loading bar. */
const GAME_PAGE = "/index.html";

/** Query (Vite plugin). Writes the boot file sizes and the phase times into index.html's first loading bar (built pages only; sounds.html has no bar). */
function bootFiles() {
  return {
    name: "boot-files",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (!ctx.bundle || ctx.path !== GAME_PAGE) return html;  // dev server: no bundle, App.svelte shows the bar; other pages (sounds.html) have no bar
        const data = {files: bootSizes(ctx.bundle, ctx.chunk.fileName), seconds: DEFAULT_SECONDS, phases: BOOT_PHASES, minShare: MIN_SHARE, key: STORE_KEY};
        if (!html.includes("/*BOOT_DATA*/null")) throw new Error("index.html lost its /*BOOT_DATA*/null marker (the first loading bar)");
        return html.replace("/*BOOT_DATA*/null", JSON.stringify(data));
      },
    },
  };
}

const SOUNDS_ID = "virtual:sound-listing";
const SOUNDS_RESOLVED = "\0" + SOUNDS_ID;

/**
 * Query (Vite plugin). The virtual module `virtual:sound-listing` for sounds.html: the listing of every sound and clip with where the
 * game plays it (tools/sound_listing.mjs), made when the build or the dev server first asks for it, so it is never stale and never committed.
 */
function soundListing() {
  return {
    name: "sound-listing",
    resolveId: id => id === SOUNDS_ID ? SOUNDS_RESOLVED : null,
    async load(id) {
      if (id !== SOUNDS_RESOLVED) return null;
      return `export default ${JSON.stringify(await buildListing())};`;
    },
  };
}

/** Build day, shown with the version (src/version.js). SOURCE_DATE_EPOCH (seconds, set by scripts/build.sh to the commit time) makes one commit give one build. */
const BUILD_DATE = new Date(process.env.SOURCE_DATE_EPOCH ? Number(process.env.SOURCE_DATE_EPOCH) * 1000 : Date.now()).toISOString().slice(0, 10);

/* Static build into the suite's docs/voxel folder; relative paths so it works from any subfolder URL. */
export default defineConfig({
  base: "./",
  define: {__BUILD_DATE__: JSON.stringify(BUILD_DATE)},
  plugins: [usedIcons(), svelte(), bootFiles(), soundListing()],
  worker: {format: "es"},
  build: {
    outDir: "../../docs/voxel", emptyOutDir: true,
    // The largest indivisible pieces are the two world-generator workers (about 710 kB each; a worker is one file).
    // The main chunk stays under this limit through the vendor split below and dynamic imports of subsystems.
    chunkSizeWarningLimit: 2000,
    rollupOptions: {input: {main: resolve("index.html"), sounds: resolve("sounds.html")}, output: {manualChunks: vendorChunk}},  // the game and the sound listing page (sounds.html)
  },
});
