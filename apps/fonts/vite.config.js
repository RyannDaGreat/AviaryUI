import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {readFileSync, readdirSync, statSync, existsSync, mkdirSync, createReadStream} from "node:fs";
import {copyFile} from "node:fs/promises";
import {join, dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import mdi from "@iconify-json/mdi/icons.json" with {type: "json"};

const HERE = dirname(fileURLToPath(import.meta.url));
const FONT_CACHE = join(HERE, ".fontcache");
const FONT_DIR = join(FONT_CACHE, "fonts");
const CATALOGUE = join(FONT_CACHE, "catalogue.json");
const ICON_PREFIX = /\bmdi:([a-z0-9-]+)/g;
const VIRTUAL_ICONS = "virtual:icons";

/** Query. Every `.svelte`/`.js` file under dir, recursively. */
const sources = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return sources(path);
  return /\.(svelte|js)$/.test(name) ? [path] : [];
});

/**
 * Vite plugin. `virtual:icons` is the mdi collection cut down to the icons the source names as `mdi:<name>`
 * (the full set is about 3 MB). A dynamic name must be spelled out somewhere in a comment or list to be bundled.
 */
const usedIcons = () => {
  let server, current = "";
  /** Query. Names of every `mdi:<name>` icon the source mentions, sorted (one string, to compare cheaply). */
  const iconNames = () => [...new Set(sources(join(HERE, "src")).flatMap(file => [...readFileSync(file, "utf8").matchAll(ICON_PREFIX)].map(match => match[1])))].sort();
  return {
    name: "used-icons",
    configureServer(devServer) { server = devServer; },
    resolveId: id => id === VIRTUAL_ICONS ? "\0" + VIRTUAL_ICONS : null,
    load(id) {
      if (id !== "\0" + VIRTUAL_ICONS) return null;
      const names = iconNames();
      current = names.join();
      const icons = Object.fromEntries(names.map(name => {
        const icon = mdi.icons[name] ?? mdi.icons[mdi.aliases?.[name]?.parent];
        if (!icon) throw new Error(`icon mdi:${name} does not exist`);
        return [name, icon];
      }));
      return `export default ${JSON.stringify({prefix: "mdi", width: mdi.width, height: mdi.height, icons})};`;
    },
    handleHotUpdate({file}) {  // a new icon name in the source: rebuild the virtual module and reload the page
      if (!/\.(svelte|js)$/.test(file) || !file.startsWith(join(HERE, "src")) || iconNames().join() === current) return;
      const module = server.moduleGraph.getModuleById("\0" + VIRTUAL_ICONS);
      if (module) server.moduleGraph.invalidateModule(module);
      server.ws.send({type: "full-reload"});
    },
  };
};

/** Vite plugin. Serves .fontcache/{fonts,catalogue.json} at /data/ in dev and copies the files the catalogue lists into dist/data/ on build. */
const fontData = () => {
  let outDir;  // where this build goes (scripts/build.sh may pass --outDir)
  return {
  name: "font-data",
  configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
  configureServer(server) {
    server.middlewares.use("/data", (request, response, next) => {
      const name = decodeURIComponent(request.url.split("?")[0]).replace(/^\//, "");
      const path = name === "catalogue.json" ? CATALOGUE : join(FONT_DIR, name);
      if (name.includes("..") || !existsSync(path)) return next();
      response.setHeader("Content-Type", name.endsWith(".json") ? "application/json" : "font/woff2");
      createReadStream(path).pipe(response);
    });
  },
  async closeBundle() {
    const out = join(outDir, "data");
    mkdirSync(out, {recursive: true});
    await copyFile(CATALOGUE, join(out, "catalogue.json"));
    const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8"));
    const files = catalogue.families.flatMap(family => Object.values(family.files));
    await Promise.all(files.map(file => copyFile(join(FONT_DIR, file), join(out, file))));  // parallel: 3,500 files; one by one takes over a minute on this disk
  },};
};

export default defineConfig({
  base: "./",
  plugins: [svelte(), usedIcons(), fontData()],
  build: {
    outDir: "../../docs/fonts",
    emptyOutDir: true,
    // The WOFF2 compressor is one 1 MB WASM blob (woff2-encoder), loaded only on the first WOFF2 export.
    // It cannot be split further, so the chunk size notice would always fire for it.
    chunkSizeWarningLimit: 1100,
  },
});
