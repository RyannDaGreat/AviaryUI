// Every tile name used anywhere in src has a painter recipe or an alias, and the whole tile registry paints (a bad name used to break the texture startup of the game in the browser).
// Usage: node apps/voxel/tests/tile_names.mjs   (exit code 1 when a check fails)
import {readdirSync, readFileSync, statSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {TILES, blocks} from "../src/game/blocks.js";
import {paintTiles, paintNamedTile} from "../src/game/textures.js";
import {TILE_ALIAS} from "../src/game/textures/aliases.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const paints = name => { try { paintNamedTile(name); return true; } catch { return false; } };

// 1. the whole registry paints (this is what the browser does at startup; it throws on a name without a recipe)
let registryError = "";
try { paintTiles(); } catch (e) { registryError = e.message; }
check("paintTiles() paints every registered tile", registryError === "", registryError);

// 2. each block face names a tile that paints (names the offender and its block)
const badFaces = [];
for (const b of blocks) for (const n of b.tileNames) if (n !== null && !paints(n)) badFaces.push(`${b.key}:${n}`);
check("every block face tile has a recipe", badFaces.length === 0, badFaces.join(", "));

// 3. every furniture/casino/multiblock style tile literal in the source resolves (catches names in code not yet registered by a block)
const PREFIX = /["'`]((?:fp|fm|fw|fab|fabtop|rug|cur|art)_[a-z0-9_]+)["'`]/g;
const srcRoot = fileURLToPath(new URL("../src", import.meta.url));
const walk = dir => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : []; });
const unknown = new Set();
for (const file of walk(srcRoot)) for (const [, name] of readFileSync(file, "utf8").matchAll(PREFIX)) if (!(name in TILE_ALIAS) && !paints(name)) unknown.add(`${file.slice(srcRoot.length + 1)}:${name}`);
check("every tile-looking name in src has a recipe or alias", unknown.size === 0, [...unknown].join(", "));
check("registry is not empty", TILES.length > 0, `${TILES.length} tiles`);

if (failed) { console.log(`${failed} check(s) FAILED`); process.exit(1); }
console.log("all checks passed");
