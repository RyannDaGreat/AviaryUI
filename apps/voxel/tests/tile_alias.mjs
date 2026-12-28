// Tile aliases (textures/aliases.js): every alias paints byte for byte like the tile it shares a layer with, and no two tile names that paint the same still have a layer each.
// Usage: node apps/voxel/tests/tile_alias.mjs   (exit code 1 when a check fails)
import {createHash} from "node:crypto";
import {TILES, tileLayer} from "../src/game/blocks.js";
import {paintNamedTile} from "../src/game/textures.js";
import {TILE_ALIAS} from "../src/game/textures/aliases.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const look = name => { const {colour, material} = paintNamedTile(name); return createHash("sha1").update(colour).update(material).digest("hex"); };

const bad = Object.entries(TILE_ALIAS).filter(([alias, target]) => look(alias) !== look(target));
check("every alias paints exactly like its target", bad.length === 0, bad.map(([a, t]) => `${a} != ${t}`).join(", "));
check("an alias never points at another alias", Object.values(TILE_ALIAS).every(t => !(t in TILE_ALIAS)));
check("an alias has no layer of its own", Object.keys(TILE_ALIAS).every(a => !TILES.includes(a)), `${Object.keys(TILE_ALIAS).length} aliases`);
check("an alias resolves to its target's layer", Object.entries(TILE_ALIAS).every(([a, t]) => tileLayer(a) === tileLayer(t)));

const byLook = new Map();
for (const name of TILES) { const k = look(name); byLook.set(k, [...(byLook.get(k) ?? []), name]); }
const copies = [...byLook.values()].filter(g => g.length > 1);
check("no two tiles paint the same (add the copy to TILE_ALIAS)", copies.length === 0, copies.map(g => g.join(" = ")).join("; "));

if (failed) { console.log(`${failed} check(s) FAILED`); process.exit(1); }
console.log("all checks passed");
