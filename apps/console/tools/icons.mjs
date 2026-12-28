#!/usr/bin/env node
// Writes src/icons.json: only the mdi icons the source uses (every "mdi:name" string), so the bundle carries a few KB of
// icons instead of all 7000. Run after adding an icon: node tools/icons.mjs
import {readFileSync, writeFileSync, readdirSync, statSync} from "node:fs";
import {join} from "node:path";

const root = new URL("../src/", import.meta.url).pathname;
const all = JSON.parse(readFileSync(new URL("../node_modules/@iconify-json/mdi/icons.json", import.meta.url), "utf8"));

/** Query. Every file under a folder. */
const walk = dir => readdirSync(dir).flatMap(name => { const path = join(dir, name); return statSync(path).isDirectory() ? walk(path) : [path]; });

/** Command. Writes src/icons.json from the icons the source uses; returns their count. Throws on an unknown icon name. */
export function writeIconSubset() {
  const used = new Set();
  for (const file of walk(root).filter(path => /\.(svelte|js)$/.test(path))) {
    for (const match of readFileSync(file, "utf8").matchAll(/mdi:([a-z0-9-]+)/g)) used.add(match[1]);
  }
  const icons = {}, aliases = {}, missing = [];
  for (const name of [...used].sort()) {
    if (all.icons[name]) icons[name] = all.icons[name];
    else if (all.aliases?.[name]) { aliases[name] = all.aliases[name]; icons[all.aliases[name].parent] = all.icons[all.aliases[name].parent]; }
    else missing.push(name);
  }
  if (missing.length) throw new Error(`Unknown mdi icons: ${missing.join(", ")}`);
  writeFileSync(join(root, "icons.json"), JSON.stringify({prefix: "mdi", width: all.width, height: all.height, icons, aliases}) + "\n");
  return Object.keys(icons).length;
}

if (process.argv[1] === new URL(import.meta.url).pathname) console.log(`src/icons.json: ${writeIconSubset()} icons`);
