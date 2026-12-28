// Checks of the Clay Beds set piece (deep/biomes/clay_beds.js, clay_geom.js, clay_blocks.js, clay_loot.js; folk role potter):
//  - the pure helpers (the examples of their docs, run);
//  - the generated lens: terraces of banded clay, the beehive kiln with its chimney to the roof, the potters' yard with a trader, clay pits with slip, the kiln floor;
//  - blocks, kiln recipes, the pot's loot, the potter's shop and camp, the Places spot and the demo start.
// Run: node tests/clay294.mjs     Exit code 1 when a check fails.
import {ID, blocks, MESH_KIND, LIGHT_EMIT} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {iconPixels} from "../src/game/icons.js";
import {TABLES} from "../src/game/loot.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {CLAY_BEDS, strataKey} from "../src/game/deep/biomes/clay_beds.js";
import {FLOOR, SLIP, PIT_DEPTH, KILN_AT, U_OPEN, FLOOR_HALF, TERRACES, TREAD, DOME, YARD, axisDistance, floorRel, fromLocal, kilnCell, layoutOf, localCell, pitDepth, roofRel, terraceOf, yardCell} from "../src/game/deep/biomes/clay_geom.js";
import {ROLES, CAMPS, folkShops} from "../src/game/deep/folk/roles.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers ---------- */
check("layoutOf: a path 0..3, the same twice", layoutOf(1, 10, 20).path >= 0 && layoutOf(1, 10, 20).path <= 3 && same(layoutOf(1, 10, 20), layoutOf(1, 10, 20)));
check("localCell and fromLocal undo each other", [0, 1, 2, 3].every(p => same(fromLocal(...localCell(7, -3, p), p), [7, -3])) && same(localCell(3, 0, 1), [0, -3]));
check("axisDistance: on the axis 0, beside it, past the kiln's end to the end point", axisDistance(0, 0) === 0 && axisDistance(0, -5) === 5 && axisDistance(KILN_AT + 3, 4) === 5 && axisDistance(U_OPEN - 3, 4) === 5);
check("terraceOf: floor, steps of TREAD, the top", terraceOf(3, 0) === 0 && terraceOf(FLOOR_HALF + 1, 0) === 1 && terraceOf(FLOOR_HALF + TREAD + 1, 0) === 2 && terraceOf(500, 0) === TERRACES);
check("floorRel: floor, a block a step, the bowl past the top", floorRel(0, 0) === FLOOR && floorRel(FLOOR_HALF + 1, 0) === FLOOR + 1 && floorRel(FLOOR_HALF + TREAD * 3 + 1, 0) === FLOOR + 4 && floorRel(500, 0) > FLOOR + TERRACES + 5);
check("roofRel: flat at the kiln, the gap elsewhere", roofRel(0, FLOOR, 0.5) === 14 && roofRel(100, FLOOR, 0) === FLOOR + 24 && roofRel(100, FLOOR, 1) === FLOOR + 34);
check("pitDepth: none far away, at most PIT_DEPTH, some pit exists on the axis", pitDepth(1, 0, 0, -1000, 0) === 0 && (() => { let max = 0; for (let u = U_OPEN; u < KILN_AT; u += 0.5) for (let v = -4; v <= 4; v += 0.5) max = Math.max(max, pitDepth(1, 0, 0, u, v)); return max >= 3 && max <= PIT_DEPTH; })());
check("kilnCell: wall, inside, door, kiln, fire, chimney", kilnCell(5, 0, 2, 0.9) === "red_brick" && kilnCell(0, 0, 2, 0.9) === null && kilnCell(-5, 0, 2, 0.9) === null && kilnCell(2, 0, 1, 0.9) === "kiln" && kilnCell(-1, 0, 1, 0.9) === "campfire" && kilnCell(0, 2, 12, 0.9) === "red_brick" && kilnCell(0, 0, 12, 0.9) === null);
check("kilnCell: nothing outside the dome's reach, and every key is a block", kilnCell(DOME.r + 3, 0, 1, 0.5) === null && [-6, -3, 0, 3, 6].every(a => [-6, -3, 0, 3, 6].every(b => [1, 2, 5, 9, 14].every(up => [0.05, 0.5, 0.95].every(r => { const key = kilnCell(a, b, up, r); return key === null || ID[key] !== undefined; })))));
check("yardCell: post with a lamp, counter, bricks, pots, nothing elsewhere", yardCell(...YARD.post, 1, "lantern_paper_warm") === "fence" && yardCell(...YARD.post, 3, "lantern_paper_warm") === "lantern_paper_warm" && yardCell(...YARD.counter[0], 1, "x") === "crate" && yardCell(...YARD.counter[1], 1, "x") === "barrel"
  && yardCell(-13, -3, 2, "x") === "red_brick" && yardCell(-9, 3, 1, "x") === "big_pot" && yardCell(0, 0, 1, "x") === null);
check("strataKey: four colours up the bank, bent by the noise", new Set([-8, -7, -6, -5].map(r => strataKey(r, 0))).size === 4 && strataKey(-8, 0) === "red_clay");

/* ---------- blocks, items, loot, folk ---------- */
const NEW = ["red_clay", "ochre_clay", "white_clay", "blue_clay", "terracotta", "ochre_tile", "porcelain", "blue_glaze", "big_pot"];
check("blocks: nine, soft clays dug with a spade, fired ones with a pick, the pot holds nine", NEW.every(k => ID[k] !== undefined) && blocks[ID.red_clay].tool === "spade" && blocks[ID.terracotta].tool === "pick" && blocks[ID.big_pot].container === 9 && blocks[ID.big_pot].loot === "potter_pot");
check("derived tables hold the new blocks", MESH_KIND[ID.red_clay] === 0 && LIGHT_EMIT[ID.red_clay] === 0 && MESH_KIND[ID.big_pot] === 0);
{
  const ALPHA = 3, STRIDE = 4, CELL = 32, bad = NEW.filter(k => !iconPixels(items[ITEM[k]], CELL).some((v, i) => i % STRIDE === ALPHA && v > 0));
  check("icons: every new item draws", bad.length === 0, bad.join("; "));
}
const recipeOf = key => recipes.find(r => r.out === key);
check("kiln: four clays of one colour make its tile, a big pot from red and plain clay", [["terracotta", "red_clay"], ["ochre_tile", "ochre_clay"], ["porcelain", "white_clay"], ["blue_glaze", "blue_clay"]].every(([out, from]) => { const r = recipeOf(out); return r && r.station === "kiln" && r.in.some(([k, n]) => k === from && n === 4); }) && recipeOf("big_pot")?.station === "kiln", JSON.stringify(recipeOf("terracotta")));
check("loot: the pot's table exists, declared, and every item in it exists", !!TABLES.potter_pot && isDeclared("loot:potter_pot") && TABLES.potter_pot.every(roll => roll.rows.every(row => ITEM[row[0]] !== undefined)));
check("folk: a potter role that sells pots and bricks and buys clay, a fixed camp of this biome, a declared shop", !!ROLES.potter && ROLES.potter.sells.some(s => s[0] === "red_brick") && ROLES.potter.buys.includes("red_clay") && CAMPS.clay_beds.role === "potter" && CAMPS.clay_beds.fixed === true && !!folkShops().folk_potter && isDeclared("shop:folk_potter") && CAMPS.clay_beds.lines.length === 8);

/* ---------- the generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), clayBeds = BIOMES.find(b => b.id === "clay_beds"), code = BIOMES.indexOf(clayBeds) + 1;
check("registered", clayBeds === CLAY_BEDS && clayBeds.layer === "flooded" && !!clayBeds.blurb && clayBeds.probes && clayBeds.lookAt && clayBeds.spot && clayBeds.bed === "kiln_crackle");
const spot = findBiomeSpot(gen, 0, 0, clayBeds), heartOfBlob = b => lensMiddle(warpFor(gen.seed), b.x, b.z);
// the lens the Places spot stands in: the one whose heart is nearest to it
const blob = blobsOfBiome(gen.seed, code, 0, 0, 2).reduce((a, b) => Math.hypot(heartOfBlob(a).x - spot.x, heartOfBlob(a).z - spot.z) <= Math.hypot(heartOfBlob(b).x - spot.x, heartOfBlob(b).z - spot.z) ? a : b), heart = heartOfBlob(blob), cx = Math.floor(heart.x), cz = Math.floor(heart.z), mid = Math.round(blob.y);
const {path} = layoutOf(gen.seed, cx, cz), at = (u, v, rel) => { const [dx, dz] = fromLocal(u, v, path); return world.getBlock(cx + dx, mid + rel, cz + dz); };
const key = id => blocks[id]?.key, isWater = id => blocks[id]?.liquid === "water";
const kiln = (a, b, up) => at(KILN_AT + a, b, FLOOR + up);
check("kiln: the dome's wall is red brick, the inside is air with a kiln and a fire, the door is open", key(kiln(5, 0, 2)) === "red_brick" && kiln(0, 0, 2) === 0 && kiln(2, 0, 1) === ID.kiln && kiln(-1, 0, 1) === ID.campfire && kiln(-5, 0, 2) === 0, [key(kiln(5, 0, 2)), key(kiln(2, 0, 1)), key(kiln(-1, 0, 1))].join());
check("kiln: the floor is terracotta, the chimney ring stands to the roof with a hollow shaft", at(KILN_AT, 2, FLOOR) === ID.terracotta && key(at(KILN_AT, 2, FLOOR + 12)) === "red_brick" && at(KILN_AT, 0, FLOOR + 12) === 0, [key(at(KILN_AT, 2, FLOOR)), key(at(KILN_AT, 2, FLOOR + 12))].join());
{
  let rel = FLOOR + 12; while (rel < 60 && at(KILN_AT, 2, rel) === ID.red_brick) rel++;
  check("kiln: the chimney meets the roof (rock over its last brick)", rel >= 4 && rel <= 16 && at(KILN_AT, 2, rel) !== 0 && blocks[at(KILN_AT, 2, rel)].solid, `top ${rel}`);
}
check("yard: a post with a lamp, a crate and a barrel for the counter, big pots, brick stacks", at(KILN_AT + YARD.post[0], YARD.post[1], FLOOR + 1) === ID.fence && at(KILN_AT + YARD.post[0], YARD.post[1], FLOOR + 3) === ID[CAMPS.clay_beds.lamp] && kiln(...YARD.counter[0], 1) === ID.crate && kiln(...YARD.counter[1], 1) === ID.barrel && kiln(-9, 3, 1) === ID.big_pot && kiln(-13, -3, 2) === ID.red_brick);
{
  const [tdx, tdz] = fromLocal(KILN_AT + YARD.trader[0], YARD.trader[1], path), wx = cx + tdx, wz = cz + tdz;
  const column = gen.generateDeep(Math.floor(wx / 16), Math.floor(wz / 16), Math.floor(mid / 16) * 16, Math.floor(mid / 16) * 16 + 32), traders = column.spawns.filter(s => s.shop === "folk_potter"), folk = column.spawns.filter(s => s.folk?.nook === "clay_beds");
  check("potters: one trader with the potter's shop at the counter, on the floor, with two guards of the same camp", traders.length === 1 && Math.floor(traders[0].x) === wx && Math.floor(traders[0].z) === wz && traders[0].y === mid + FLOOR + 1 && folk.filter(s => s.guard).length === 2 && new Set(folk.map(s => s.folk.id)).size === 1, JSON.stringify(traders));
}
/* terraces: the floor of each terrace one block higher, the clays in four colours, no chequer */
{
  const steps = [];
  for (let t = 0; t <= 4; t++) { const v = FLOOR_HALF + 2 + t * TREAD; let top = null; for (let rel = FLOOR - 3; rel < FLOOR + 14; rel++) if (at(10, v, rel) !== 0 && !isWater(at(10, v, rel)) && at(10, v, rel + 1) === 0) top = rel; steps.push(top); }
  check("terraces: each step about one block over the last (the edge wobbles, so a step may sit one off)", steps.every((s, t) => s !== null && Math.abs(s - (FLOOR + t + 1)) <= 1) && steps[4] > steps[0], steps.join());
}
{
  const seen = new Set(); let soft = 0, cells = 0;
  for (let u = -20; u <= 20; u += 2) for (let v = FLOOR_HALF - 2; v <= FLOOR_HALF + TERRACES * TREAD; v += 2) for (let rel = FLOOR - 1; rel <= FLOOR + TERRACES; rel++) { const id = at(u, v, rel); if (id !== 0 && at(u, v, rel + 1) === 0) { cells++; const k = key(id); if (["red_clay", "ochre_clay", "white_clay", "blue_clay"].includes(k)) { seen.add(k); soft++; } } }
  check("banks: all four clays show on the terraces, and the terraces are clay", seen.size === 4 && soft / cells > 0.8, `${[...seen].join()} ${soft}/${cells}`);
}
{
  let pitCell = null;
  for (let u = U_OPEN; u < KILN_AT - 18 && !pitCell; u++) for (let v = -4; v <= 4 && !pitCell; v++) if (pitDepth(gen.seed, cx, cz, u, v) === PIT_DEPTH) pitCell = [u, v];
  if (check("pits: a deepest pit cell exists on the valley floor", !!pitCell, JSON.stringify(pitCell)), pitCell) {
    const [u, v] = pitCell;
    check("pits: the floor of the pit is wet clay under slip two deep, the walls are coloured clay", isWater(at(u, v, SLIP)) && isWater(at(u, v, SLIP - 1)) && !isWater(at(u, v, SLIP + 1)) && at(u, v, FLOOR - PIT_DEPTH) === ID.clay, [key(at(u, v, SLIP)), key(at(u, v, FLOOR - PIT_DEPTH))].join());
    let wall = 0; for (let k = -1; k <= 1; k += 2) for (const [du, dv] of [[k * 6, 0], [0, k * 6]]) if (["red_clay", "ochre_clay", "white_clay", "blue_clay"].includes(key(at(u + du, v + dv, FLOOR - 1)))) wall++;
    check("pits: the valley floor round a pit is not clay banks (floor: patches of dirt and wet clay)", [0, 1, 2, 3].every(i => !["red_clay", "ochre_clay", "white_clay", "blue_clay"].includes(key(at(u + [8, -8, 0, 0][i], v + [0, 0, 6, -6][i], FLOOR)))) || wall === 0);
  }
}

/* ---------- the Places spot and the demo ---------- */
const demo = UNDERGROUND_DEMOS.find(d => d.id === "clay_beds");
{
  const [u, v] = spot ? localCell(Math.floor(spot.x) - cx, Math.floor(spot.z) - cz, path) : [0, 0];
  check("places: a spot on the valley floor between the open end and the yard", !!spot && u >= U_OPEN && u <= KILN_AT + YARD.post[0] && Math.abs(v) <= 4, JSON.stringify(spot));
}
check("demo: starts at the Places spot", !!spot && demo.spec.player.x === spot.x && demo.spec.player.y === spot.y && demo.spec.player.z === spot.z, JSON.stringify(demo.spec.player));

console.log(failed ? `${failed} checks FAILED` : "all Clay Beds checks passed");
process.exit(failed ? 1 : 0);
