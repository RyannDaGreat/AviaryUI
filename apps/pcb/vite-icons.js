/**
 * Vite plugin: the module "virtual:icons" registers only the mdi icons the source names (`mdi:some-name`), one by one,
 * instead of the whole 3 MB collection. Query. Reads src/ and the mdi JSON at build start.
 */
import {readFileSync, readdirSync, statSync} from "node:fs";
import {join} from "node:path";
import {createRequire} from "node:module";

const VIRTUAL = "virtual:icons";
const RESOLVED = "\0" + VIRTUAL;
const NAME = /mdi:([a-z0-9-]+)/g;

/** Query. Every file under a folder, depth first. */
function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

export default function icons() {
  return {
    name: "pcb-icons",
    resolveId: id => (id === VIRTUAL ? RESOLVED : null),
    load(id) {
      if (id !== RESOLVED) return null;
      const require = createRequire(import.meta.url);
      const mdi = JSON.parse(readFileSync(require.resolve("@iconify-json/mdi/icons.json"), "utf8"));
      const wanted = new Set();
      for (const file of walk("src").filter(path => /\.(svelte|js)$/.test(path))) {
        for (const match of readFileSync(file, "utf8").matchAll(NAME)) wanted.add(match[1]);
      }
      const missing = [...wanted].filter(name => !mdi.icons[name] && !mdi.aliases?.[name]);
      if (missing.length) this.error(`Unknown mdi icons: ${missing.join(", ")}`);
      const body = [...wanted].map(name => {
        const icon = mdi.icons[name] ?? mdi.icons[mdi.aliases[name].parent];
        return `addIcon("mdi:${name}", ${JSON.stringify({body: icon.body, width: mdi.width ?? 24, height: mdi.height ?? 24})});`;
      });
      return `import {addIcon} from "iconify-icon";\n${body.join("\n")}\n`;
    },
  };
}
