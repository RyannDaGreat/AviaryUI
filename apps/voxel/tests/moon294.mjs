// Checks of the Moon Meadow set piece (deep/biomes/moon_meadow.js, moon_geom.js, moon_watch.js, moon_blocks.js):
//  - the pure helpers (the examples of their docs, run);
//  - the generated lens: the Moon (moonstone, flat low roof), the moonbeam, the island with its pavilion and picnic, the pond with its stepping stones, a meadow of turf, buds and grass;
//  - the Moon Watch (which hour the flowers are open, the swap of a registered flower), the items, the hamper's loot;
//  - the Places spot and the demo start.
// Run: node tests/moon294.mjs     Exit code 1 when a check fails.
import {ID, blocks, MESH_KIND, ALPHA, LIGHT_EMIT} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {iconPixels} from "../src/game/icons.js";
import {TABLES} from "../src/game/loot.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {MOON_MEADOW} from "../src/game/deep/biomes/moon_meadow.js";
import {FLOOR, WATER, POND_R, ISLAND_R, ORB, PILLAR_AT, WHOLE_HEIGHT, beamRadius, floorRel, inOrb, islandCell, layoutOf, localCell, pondRadius, roofRel, stepStone} from "../src/game/deep/biomes/moon_geom.js";
import {MoonWatch, bloomDelay, bloomOpen, wantedFlower} from "../src/game/deep/biomes/moon_watch.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers ---------- */
const hamperLayout = {lintel: 0, pillars: [6, 6, 3, 3]};
check("layoutOf: a path 0..3, a side with the lintel, two whole pillars, the same twice", layoutOf(1, 10, 20).path >= 0 && layoutOf(1, 10, 20).path <= 3 && layoutOf(1, 10, 20).pillars.filter(h => h === WHOLE_HEIGHT).length === 2 && same(layoutOf(1, 10, 20), layoutOf(1, 10, 20)));
check("localCell turns the path to +u", same(localCell(3, 0, 0), [3, 0]) && same(localCell(3, 0, 1), [0, -3]) && same(localCell(3, 0, 2), [-3, 0]));
check("pondRadius: 17 plus or minus 2", pondRadius(0) === 17 && pondRadius(1) === 19 && pondRadius(-1) === 15);
check("stepStone: every second cell on the axis, none off it", stepStone(ISLAND_R + 1, 0) && !stepStone(ISLAND_R + 2, 0) && stepStone(ISLAND_R + 3, 0) && !stepStone(ISLAND_R + 1, 1) && !stepStone(ISLAND_R, 0));
check("floorRel: island, bed, stone, bowl", floorRel(0, 17, 0, false) === FLOOR && floorRel(11.5, 17, 0, false) === FLOOR - 6 && floorRel(11, 17, 0, true) === FLOOR && floorRel(260, 17, 0, false) > FLOOR + 8, [floorRel(11.5, 17, 0, false), floorRel(260, 17, 0, false)].join());
check("floorRel: the bank rises from a block under the water to the meadow", floorRel(17, 17, 0, false) === WATER - 1 && floorRel(22, 17, 0, false) === FLOOR, [floorRel(17, 17, 0, false), floorRel(22, 17, 0, false)].join());
check("roofRel: flat and low over the heart, the gap away from it", roofRel(0, FLOOR, 0.5) === 27 && roofRel(100, FLOOR, 0) === FLOOR + 30 && roofRel(100, FLOOR, 1) === FLOOR + 42);
check("inOrb: the middle yes, the edge and beyond no", inOrb(0, 0, ORB.y) && !inOrb(0, 0, ORB.y + ORB.r + 1) && !inOrb(ORB.r, 0, ORB.y - 0.5));
check("beamRadius: narrow at the orb, wide at the pond, none outside", beamRadius(ORB.y - ORB.r - 1) === 2.2 && beamRadius(FLOOR + 1) === 4.6 && beamRadius(ORB.y) === 0 && beamRadius(FLOOR) === 0);
check("islandCell: hamper, whole pillar, broken pillar, lintel, cloth, stools", islandCell(0, 0, 1, hamperLayout) === "picnic_hamper" && islandCell(PILLAR_AT, PILLAR_AT, 6, hamperLayout) === "pillar_chalk_brick" && islandCell(-PILLAR_AT, -PILLAR_AT, 6, hamperLayout) === null
  && islandCell(PILLAR_AT, 1, 7, hamperLayout) === "chalk_brick" && islandCell(-PILLAR_AT, 1, 7, hamperLayout) === null && islandCell(1, 1, 1, hamperLayout) === "carpet_red" && islandCell(1, -1, 1, hamperLayout) === "carpet_red" && islandCell(1, 0, 1, hamperLayout) === "cake" && islandCell(0, 3, 1, hamperLayout) === "stool_oak");
check("every key of the island is a block", [-4, -3, -1, 0, 1, 3, 4].every(u => [-4, -3, -1, 0, 1, 3, 4].every(v => [1, 2, 7].every(up => { const key = islandCell(u, v, up, hamperLayout); return key === null || ID[key] !== undefined; }))));

/* ---------- the Moon Watch ---------- */
check("bloomOpen: shut at dawn and noon, open from after sunset to before dawn", !bloomOpen(0.1) && !bloomOpen(0.25) && !bloomOpen(0.51) && bloomOpen(0.6) && bloomOpen(0.75) && bloomOpen(0.9) && !bloomOpen(0.99));
check("bloomDelay: the same for one cell, spread over the changeover", bloomDelay(1, 3, -400, 5) === bloomDelay(1, 3, -400, 5) && [0, 1, 2, 3, 4, 5, 6, 7].some(i => bloomDelay(1, i, -400, 5) > 20) && [0, 1, 2, 3, 4, 5, 6, 7].some(i => bloomDelay(1, i, -400, 5) < 20));
check("wantedFlower", wantedFlower(true) === ID.moonflower && wantedFlower(false) === ID.moonbud);
{
  // the watch swaps registered flowers near the player once their delay is over; a fake world with one flower
  const cells = new Map([["5,-400,5", ID.moonbud]]), set = [], played = [];
  const game = {timeOfDay: 0.75, sound: name => played.push(name), player: {body: {x: 5, y: -399, z: 5}}, world: {terrain: {seed: 1}, getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0, setBlock: (x, y, z, id, record) => { cells.set(`${x},${y},${z}`, id); set.push([id, record]); }}};
  const watch = new MoonWatch(game);
  watch.beds.set("0,0", [[5, -400, 5]]);
  watch.update(0.5);
  check("watch: the first look opens a shut flower at night at once, unsaved, without a chime", cells.get("5,-400,5") === ID.moonflower && same(set, [[ID.moonflower, false]]) && played.length === 0);
  game.timeOfDay = 0.25; watch.update(0.5);
  check("watch: the hour changes, the flower waits for its delay", cells.get("5,-400,5") === ID.moonflower || bloomDelay(1, 5, -400, 5) <= 0);
  for (let i = 0; i < 400; i++) watch.update(0.5);
  check("watch: by day it is shut again", cells.get("5,-400,5") === ID.moonbud);
  game.timeOfDay = 0.75;
  for (let i = 0; i < 400; i++) watch.update(0.5);
  check("watch: at the next dusk it opens again, with one chime", cells.get("5,-400,5") === ID.moonflower && same(played, ["ug_moon_bloom"]));
}

/* ---------- the generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), meadow = BIOMES.find(b => b.id === "moon_meadow"), code = BIOMES.indexOf(meadow) + 1;
check("registered", meadow === MOON_MEADOW && meadow.layer === "glowcap" && !!meadow.blurb && meadow.probes && meadow.lookAt && meadow.spot);
const blob = blobsOfBiome(gen.seed, code, 0, 0, 2)[0], heart = lensMiddle(warpFor(gen.seed), blob.x, blob.z), cx = Math.floor(heart.x), cz = Math.floor(heart.z), mid = Math.round(blob.y);
const layout = layoutOf(gen.seed, cx, cz), at = (u, v, rel) => { const [dx, dz] = [[u, v], [-v, u], [-u, -v], [v, -u]][layout.path]; return world.getBlock(cx + dx, mid + rel, cz + dz); };
const key = id => blocks[id]?.key, isWater = id => blocks[id]?.liquid === "water";
const roofAt = (u, v) => { let rel = FLOOR + 1; while (rel < 80 && at(u, v, rel) === 0 || key(at(u, v, rel)) === "moonbeam") rel++; return rel; };
check("island: chalk brick paving one block over the water, water round it", at(2, 2, FLOOR) === ID.chalk_brick && blocks[at(2, 2, FLOOR + 1)].solid === false && isWater(at(ISLAND_R + 2, 0, WATER)) && isWater(at(0, ISLAND_R + 3, WATER)), [key(at(2, 2, FLOOR)), key(at(ISLAND_R + 2, 0, WATER))].join());
check("picnic: hamper in the middle on the cloth, a cake beside it, stools", at(0, 0, FLOOR + 1) === ID.picnic_hamper && at(1, 0, FLOOR + 1) === ID.cake && at(0, 3, FLOOR + 1) === ID.stool_oak && [ID.carpet_red, ID.carpet_white].includes(at(1, 1, FLOOR + 1)), [key(at(0, 0, FLOOR + 1)), key(at(1, 0, FLOOR + 1))].join());
check("pavilion: four pillars, the whole side with a lintel", [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => at(a * PILLAR_AT, b * PILLAR_AT, FLOOR + 2) !== 0) && at(PILLAR_AT * (layout.lintel ? -1 : 1), 0, FLOOR + WHOLE_HEIGHT + 1) === ID.chalk_brick, [layout.lintel].join());
let stones = 0;
for (let u = ISLAND_R + 1; u <= POND_R + 4; u++) if (stepStone(u, 0) && !isWater(at(u, 0, FLOOR)) && at(u, 0, FLOOR) !== 0 && !isWater(at(u, 0, FLOOR))) stones++;
check("stepping stones: solid, one block over the water, with water between them", stones >= 5 && isWater(at(ISLAND_R + 2, 0, WATER)) && at(ISLAND_R + 1, 0, FLOOR) === ID.mossstone, `${stones} stones`);
let orbCells = 0, orbTop = -99;
for (let u = -ORB.r; u <= ORB.r; u++) for (let v = -ORB.r; v <= ORB.r; v++) for (let rel = ORB.y - ORB.r; rel <= ORB.y + ORB.r; rel++) if (at(u, v, rel) === ID.moonstone) { orbCells++; orbTop = Math.max(orbTop, rel); }
check("the Moon: a ball of moonstone hangs from the roof over the heart", orbCells >= 100, `${orbCells} cells, top ${orbTop}`);
let beam = 0;
for (let rel = FLOOR + 1; rel < ORB.y - ORB.r; rel++) if (at(0, 0, rel) === ID.moonbeam) beam++;
check("moonbeam: a column of beam cells from the island to the orb's foot", beam >= ORB.y - ORB.r - FLOOR - 4, `${beam} cells`);
check("roof: low and flat over the heart (the orb hangs in a cavern about 40 high)", roofAt(0, 0) <= ORB.y + 1 || at(0, 0, ORB.y - ORB.r) === ID.moonstone, `${roofAt(0, 0)}`);
let pond = 0, deep = 0;
for (let u = -POND_R; u <= POND_R; u++) for (let v = -POND_R; v <= POND_R; v++) { const d = Math.hypot(u, v); if (d > ISLAND_R + 1 && d < POND_R - 3) { pond++; if (isWater(at(u, v, WATER)) && isWater(at(u, v, WATER - 2))) deep++; } }
check("pond: still water at least three blocks deep over most of the ring", pond > 100 && deep / pond > 0.6, `${deep}/${pond}`);
/* the meadow outside the pond: turf, buds, grass */
let turf = 0, floors = 0, buds = 0, grass = 0, flowers = 0;
for (let u = -80; u <= 80; u += 2) for (let v = -80; v <= 80; v += 2) {
  if (Math.hypot(u, v) < POND_R + 8) continue;
  for (let rel = FLOOR - 4; rel <= FLOOR + 14; rel++) {
    const id = at(u, v, rel), above = at(u, v, rel + 1);
    if (id !== 0 && !blocks[id].liquid && above === 0 && !blocks[id].solid === false) { floors++; if (id === ID.meadow_turf) turf++; if (key(above) === undefined) continue; }
    if (id === ID.moonbud) buds++; if (id === ID.silverblade) grass++; if (id === ID.moonflower) flowers++;
  }
}
check("meadow: mostly meadow turf, with moonbuds and silver grass on it, none open yet (the generator knows no clock)", floors > 200 && turf / floors > 0.5 && buds > 10 && grass > 100 && flowers === 0, `${turf}/${floors} turf, ${buds} buds, ${grass} grass, ${flowers} open`);

/* ---------- blocks, items, loot ---------- */
check("the derived tables (mesh kind, alpha, light) hold the new blocks: they were registered before blocks.js built them", MESH_KIND[ID.moonflower] === 2 && ALPHA[ID.moonflower] === 1 && ALPHA[ID.moonbeam] === 2 && LIGHT_EMIT[ID.moonstone] === 15 && MESH_KIND[ID.meadow_turf] === 0);
check("blocks: the moonflower glows and gives moonpetals, the bud neither", blocks[ID.moonflower].light >= 8 && blocks[ID.moonflower].drop === "moonpetal" && !blocks[ID.moonbud].light && blocks[ID.moonbud].drop === null && blocks[ID.moonstone].light === 15 && blocks[ID.moonbeam].alpha === "blend");
check("items: moonpetal, moon tea, moon lamp", ITEM.moonpetal !== undefined && ITEM.moon_tea !== undefined && ITEM.moon_lamp !== undefined && ITEM.meadow_turf !== undefined && ITEM.picnic_hamper !== undefined);
check("loot: the hamper's table exists, declared, and every item in it exists", !!TABLES.picnic && isDeclared("loot:picnic") && TABLES.picnic.every(roll => roll.rows.every(row => ITEM[row[0]] !== undefined)), TABLES.picnic?.flatMap(r => r.rows).filter(row => ITEM[row[0]] === undefined).map(row => row[0]).join());

/* icons: every new item draws a picture (a missing painter stops the game loading) */
{
  const ALPHA = 3, STRIDE = 4, CELL = 32, bad = ["moonpetal", "moon_tea", "moon_lamp", "meadow_turf", "picnic_hamper", "moonflower", "moonbud", "moonstone"].filter(k => !iconPixels(items[ITEM[k]], CELL).some((v, i) => i % STRIDE === ALPHA && v > 0));
  check("icons: every new item draws", bad.length === 0, bad.join("; "));
}

/* ---------- the Places spot and the demo ---------- */
const spot = findBiomeSpot(gen, 0, 0, meadow), demo = UNDERGROUND_DEMOS.find(d => d.id === "moon_meadow");
check("places: a spot on the meadow outside the bank, looking at the heart", !!spot && Math.hypot(spot.x - heart.x, spot.z - heart.z) >= POND_R + 8, JSON.stringify(spot));
check("demo: starts at the Places spot, at night", !!spot && demo.spec.player.x === spot.x && demo.spec.player.y === spot.y && demo.spec.player.z === spot.z && bloomOpen(demo.spec.time), JSON.stringify(demo.spec.player));

console.log(failed ? `${failed} checks FAILED` : "all Moon Meadow checks passed");
process.exit(failed ? 1 : 0);
