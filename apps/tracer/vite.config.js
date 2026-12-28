import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {readFileSync, readdirSync, statSync} from "node:fs";
import {join, resolve} from "node:path";

/**
 * Query. Every file path under a folder.
 *
 * Examples:
 *   >>> // walk("src") -> ["src/App.svelte", "src/main.js", ...]
 */
function walk(folder) {
  return readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/**
 * Vite plugin. `virtual:icons` is the bundled Material Design Icons collection cut down to the "mdi:name" icons the
 * source mentions, so the bundle carries a few dozen icons instead of all 7000 (3 MB).
 */
function iconSubset() {
  const ID = "\0virtual:icons";
  return {
    name: "icon-subset",
    resolveId: id => id === "virtual:icons" ? ID : null,
    load(id) {
      if (id !== ID) return null;
      const files = walk("src").filter(path => /\.(svelte|js)$/.test(path));
      files.forEach(path => this.addWatchFile(resolve(path)));  // a new icon in the source rebuilds the subset
      const names = new Set(files.flatMap(path => [...readFileSync(path, "utf8").matchAll(/mdi:([a-z0-9-]+)/g)].map(match => match[1])));
      const full = JSON.parse(readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8"));
      const icons = Object.fromEntries([...names].filter(name => full.icons[name]).map(name => [name, full.icons[name]]));
      const aliases = Object.fromEntries([...names].filter(name => full.aliases?.[name]).map(name => [name, full.aliases[name]]));
      for (const alias of Object.values(aliases)) icons[alias.parent] = full.icons[alias.parent];
      return `export default ${JSON.stringify({prefix: full.prefix, width: full.width, height: full.height, icons, aliases})};`;
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [svelte(), iconSubset()],
  build: {outDir: "../../docs/tracer", emptyOutDir: true, chunkSizeWarningLimit: 2048},  // three.js + the path tracer's shaders are one ~1.3 MB chunk by nature
});
