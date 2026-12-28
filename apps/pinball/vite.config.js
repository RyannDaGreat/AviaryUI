import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {readFileSync, readdirSync, statSync} from "node:fs";
import {join} from "node:path";

const ICON_NAME = /["'`]mdi:([a-z0-9-]+)["'`]/g;
const VIRTUAL_ID = "virtual:mdi-subset";
const RESOLVED_ID = "\0" + VIRTUAL_ID;

/**
 * Query. Lists every .svelte/.js file under a folder.
 * @param {string} dir
 * @returns {string[]}
 */
function sourceFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(svelte|js)$/.test(name) ? [path] : [];
  });
}

/**
 * Query. Builds an Iconify collection holding only the mdi icons the source mentions (the full set is 3 MB).
 * @param {string} srcDir
 * @returns {{prefix: string, width: number, height: number, icons: object}}
 */
function usedIcons(srcDir) {
  const mdi = JSON.parse(readFileSync("node_modules/@iconify-json/mdi/icons.json", "utf8"));
  const names = new Set(sourceFiles(srcDir).flatMap(file => [...readFileSync(file, "utf8").matchAll(ICON_NAME)].map(match => match[1])));
  const icons = {};
  for (const name of names) {
    const alias = mdi.aliases?.[name];
    const data = mdi.icons[name] ?? (alias && mdi.icons[alias.parent]);
    if (!data) throw new Error(`mdi icon "${name}" does not exist`);
    icons[name] = data;
  }
  return {prefix: "mdi", width: mdi.width, height: mdi.height, icons};
}

/** Command. Vite plugin: `import subset from "virtual:mdi-subset"` gives the icons the source uses. */
const mdiSubset = () => ({
  name: "mdi-subset",
  resolveId: id => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
  load(id) {
    if (id !== RESOLVED_ID) return undefined;
    return `export default ${JSON.stringify(usedIcons("src"))};`;
  },
});

export default defineConfig({
  base: "./",
  plugins: [svelte(), mdiSubset()],
  build: {outDir: "../../docs/pinball", emptyOutDir: true},
  server: {host: "0.0.0.0", port: 49330, strictPort: true},
});
