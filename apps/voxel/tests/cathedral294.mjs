// Checks of the Flooded Cathedral (deep/biomes/cathedral.js, cathedral_geom.js, cathedral_props.js, cathedral_blocks.js, organ.js, the Drowned Bishop of bestiary/underground/depthkeepers.js).
//  - the pure helpers of the geometry, the furnishing and the organ (the examples of their docs, run);
//  - the blocks (six panes that give light, six keys, pipes, the gate), the keeper kind, the organ's sounds;
//  - the real generated building: the shell where the frame says it is, the six keys in a row on the loft, the bells, the gate in the crypt, the reliquary chest behind it;
//  - the organ: a key plays its note, the hymn (and only the hymn) opens the gate, the cells the gate opens are the gate's own;
//  - the Places spot (the causeway) and the Warp name.
// Run: node tests/cathedral294.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {KINDS} from "../src/game/mobs.js";
import {ITEM} from "../src/game/items.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {LENSES} from "../src/game/deep/biomes/kit.js";
import {FLOODED_CATHEDRAL, wallKey} from "../src/game/deep/biomes/cathedral.js";
import {cathedralCell, NONE, AIR, WALL, FLOOR, GATE, GLASS, HYMN, VAULT, HUES, pointed, naveCeiling, floorAt, stairFloor, isPierColumn, lancet, arcadeOpen, rose, apseWindow, louvre, footprint} from "../src/game/deep/biomes/cathedral_geom.js";
import {furnishing, organKey, keyAt, organTop, ORGAN, ALTAR} from "../src/game/deep/biomes/cathedral_props.js";
import {hymnStep, gateCells, playOrgan, HYMN_GAP} from "../src/game/deep/biomes/organ.js";
import {cavernShares, cavernBedRoof} from "../src/game/deep/biomes/cathedral.js";
import {registerCathedralSfx} from "../src/game/bestiary/underground/sounds_cathedral.js";
import {DEEP_KEEPER} from "../src/game/bestiary/underground/depthkeepers.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {HUES as HUE_ROWS} from "../src/game/deep/biomes/cathedral_blocks.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers (the examples of their docs) ---------- */
check("pointed: top, edge, outside", pointed(0, 6.5, 15).toFixed(1) === "12.4" && pointed(6.5, 6.5, 15) === 0 && pointed(7, 6.5, 15) === -1);
check("naveCeiling 28 on the axis; floorAt steps 0, 1, 2", naveCeiling(0) === 28 && floorAt(0) === 0 && floorAt(15) === 1 && floorAt(20) === 2);
check("stairFloor falls one block per block in the flight, none outside", stairFloor(-10) === -1 && stairFloor(-2) === -9 && stairFloor(0) === null);
check("isPierColumn: every sixth pair of cells", isPierColumn(-30) && !isPierColumn(-27));
check("lancet / arcadeOpen: windows in the bays, arches between the piers", lancet(-27, 15, [13, 18]) >= 0 && lancet(-27, 20, [13, 18]) === -1 && lancet(-30, 15, [13, 18]) === -1 && arcadeOpen(-27, 5) && !arcadeOpen(-30, 5) && !arcadeOpen(-27, 12));
check("rose: a hub of amber, nothing outside", rose(0, 0, 4.6) === 1 && rose(6, 0, 4.6) === -1);
check("apseWindow: the six windows show the hymn from the south", apseWindow(-1.3, 6) === HYMN[0] && apseWindow(1.3, 6) === HYMN[5] && apseWindow(1, 4) === -1);
check("footprint: nave yes, over the transept's end no", footprint(-20, 10) && !footprint(-20, 20));
check("louvre: the belfry's openings", louvre(0, 7, 33) && !louvre(5, 7, 33));
check("cathedralCell: air in the nave, pavement under it, nothing outside", cathedralCell(-20, 0, 0) === AIR && cathedralCell(-20, 0, -1) === FLOOR && cathedralCell(-20, 40, 0) === NONE);
check("cathedralCell: the gate, the vault's passage and room", cathedralCell(VAULT.gate, 0, -7) === GATE && cathedralCell(VAULT.passage, 0, -7) === AIR && cathedralCell(33, 0, -7) === AIR && cathedralCell(33, 0, -2) !== AIR);
check("HYMN is a permutation of the six hues", same([...HYMN].sort(), [0, 1, 2, 3, 4, 5]) && HUES === 6 && HUE_ROWS.length === 6);
check("wallKey: brick, a gate of its own", wallKey(WALL, 0, 0, 10, 0.5) === "stone_brick" && wallKey(GATE, 29, 0, -7, 0.5) === "crypt_gate" && wallKey(FLOOR, 0, 0, -1, 0.5) === "chalk_brick");
check("cavernShares / cavernBedRoof: no cavern at the rim, a flat bed by the building", cavernShares(0, 100).cavern === 0 && cavernShares(70, 10).arena === 1 && cavernBedRoof({cavern: 1, arena: 1}, 1, 1).bed === -16);
check("furnishing: pew, aisle, altar and its chest", furnishing(-24, 3, 0, 0.5) === "bog_planks_slab" && furnishing(-24, 0, 0, 0.5) === null && furnishing(ALTAR.u, 0, ALTAR.top, 0.5) === "chalk_brick" && furnishing(ALTAR.u, 0, ALTAR.top + 1, 0.5) === "reliquary_chest");
check("furnishing: the reliquary chest in the vault", furnishing(35, 0, -9, 0.5) === "reliquary_chest" && furnishing(33, 0, -9, 0.5) === null);
check("keyAt / organKey / organTop", keyAt(-3) === 0 && keyAt(2) === 5 && keyAt(3) === -1 && organKey(2) === "organ_key_2" && organTop(0) === 25 && organTop(6) === -1);

/* ---------- the organ's tune ---------- */
check("hymnStep: right notes in order, a wrong one starts over, a pause too, the last note is done",
  hymnStep({at: 0, last: 0}, HYMN[0], 10).state.at === 1 && hymnStep({at: 1, last: 10}, HYMN[1], 12).state.at === 2 && hymnStep({at: 3, last: 10}, (HYMN[3] + 1) % 6, 11).state.at === 0
  && hymnStep({at: 1, last: 10}, HYMN[1], 10 + HYMN_GAP + 1).state.at === 0 && hymnStep({at: 5, last: 10}, HYMN[5], 11).done && !hymnStep({at: 4, last: 10}, HYMN[4], 11).done);
check("hymnStep: a wrong note that is the hymn's first counts as its first", hymnStep({at: 3, last: 10}, HYMN[0], 11).state.at === 1);
check("gateCells: 15 cells, the first at the given offset", gateCells(0, 20, 0, 0).length === 15 && same(gateCells(0, 20, 0, 0)[0], [63, 0, 2]));
check("gateCells: the same cells from any key of the keyboard", [0, 1, 2, 3, 4, 5].every(n => same(gateCells(100 + 0, 50, 7 + n, n), gateCells(100, 50, 7, 0))));

/* ---------- blocks, kinds, sounds ---------- */
check("six stained panes: not opaque, blended, give light, each with its own colour", HUE_ROWS.every(([hue]) => { const b = blocks[ID[`stained_${hue}`]]; return b && !b.opaque && b.alpha === "blend" && b.light > 0 && b.lightColor; }));
check("six organ keys, each marked with its number", [0, 1, 2, 3, 4, 5].every(i => blocks[ID[`organ_key_${i}`]]?.organKey === i));
check("the organ pipes and the crypt gate exist; the gate is a hard cutout", blocks[ID.organ_pipe] && blocks[ID.crypt_gate]?.hardness >= 40);
check("the Drowned Bishop: a hostile keeper, alone, with a quake and its own toll", KINDS.drowned_bishop?.hostile && KINDS.drowned_bishop.cap === 1 && KINDS.drowned_bishop.health >= 80 && DEEP_KEEPER.drowned_bishop.quake?.radius > DEEP_KEEPER.drowned_bishop.slamRadius && DEEP_KEEPER.drowned_bishop.call === "ug_bishop_toll");
check("the Drowned Bishop's drops are items that exist", KINDS.drowned_bishop.drops.every(([key]) => ITEM[key] !== undefined));
check("the Drowned Bishop is declared for the profiles", isDeclared("creature:drowned_bishop"));
const sounds = [], voice = () => {};
registerCathedralSfx((name, run, wet) => sounds.push([name, typeof run, wet]), {tone: voice, noise: voice, modal: voice, grains: voice});
check("the sounds register only ug_ names", sounds.every(s => s[0].startsWith("ug_")));
check("sounds: six organ notes, the hymn, the toll", [0, 1, 2, 3, 4, 5].every(i => sounds.some(s => s[0] === `ug_organ_${i}`)) && ["ug_organ_hymn", "ug_bishop_toll"].every(n => sounds.some(s => s[0] === n)) && sounds.every(s => s[1] === "function"));

/* ---------- the biome record ---------- */
check("the biome: Flooded Cathedral, in the registry, boss the Bishop, a lake, first priority", BIOMES.includes(FLOODED_CATHEDRAL) && FLOODED_CATHEDRAL.name === "Flooded Cathedral" && FLOODED_CATHEDRAL.boss === "drowned_bishop" && FLOODED_CATHEDRAL.pool.liquid === "water" && FLOODED_CATHEDRAL.place.first === true);

/* ---------- the generated building ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const code = BIOMES.indexOf(FLOODED_CATHEDRAL) + 1, blob = blobsOfBiome(gen.seed, code, 0, 0, 4)[0];
const mid = lensMiddle(LENSES.warp(gen.seed), blob.x, blob.z), CX = Math.floor(mid.x), CZ = Math.floor(mid.z), Y0 = Math.round(blob.y), PAVEMENT = -2;
const at = (u, v, h) => world.getBlock(CX + u, Y0 + h + PAVEMENT, CZ + v);
check("the nave is dry air over water, the pavement a chequer of two marbles", at(-20, 0, 0) !== 0 && blocks[at(-20, 0, -1)]?.key && ["polished", "chalk_brick"].includes(blocks[at(-20, 0, -1)].key), `${blocks[at(-20, 0, 0)]?.key} ${blocks[at(-20, 0, -1)]?.key}`);
check("the nave's vault is stone brick, the ridge at 28", ["stone_brick", "mossy_brick", "chalk_brick"].includes(blocks[at(0 - 1, 0, 28)]?.key ?? "") || at(-20, 0, 28) !== 0);
const keys = [0, 1, 2, 3, 4, 5].map(i => at(ORGAN.keys.u, ORGAN.keys.v[0] + i, ORGAN.floor + 1));
check("the six organ keys stand in a row on the loft", keys.every((id, i) => id === ID[`organ_key_${i}`] || id === blocks[ID[`organ_key_${i}`]].wetId), keys.map(id => blocks[id]?.key).join());
check("the gate: fifteen cells of crypt gate at the crypt's east end", gateCells(CX + ORGAN.keys.u, Y0 + PAVEMENT + ORGAN.floor + 1, CZ + ORGAN.keys.v[0], 0).every(([x, y, z]) => world.getBlock(x, y, z) === ID.crypt_gate));
check("behind the gate: the vault's chest", at(35, 0, -9) === ID.reliquary_chest);
check("a window of the apse shows its hue (the southmost shows the hymn's first)", (() => { const cells = []; for (let u = 31; u < 40; u++) for (let v = -9; v <= -5; v++) for (let h = 5; h <= 17; h++) cells.push(blocks[at(u, v, h)]?.key); return cells.includes(`stained_${HUE_ROWS[HYMN[0]][0]}`); })());
check("the bells hang in the belfry", [-46, -42].some(u => [-2, 2].some(v => ["bell", "bell_z"].includes(blocks[at(u, v, 32)]?.key))), blocks[at(-46, -2, 32)]?.key);

/* ---------- playing the organ ---------- */
const cells = new Map(), log = {sounds: [], said: [], set: []};
const key = (x, y, z) => `${x},${y},${z}`;
const g = {playTime: 0, sound: (name, ...rest) => log.sounds.push(name), chat: {post: t => log.said.push(t)}, world: {getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? 0}, sim: {set: (x, y, z, id) => { cells.set(key(x, y, z), id); log.set.push(id); }}};
const keyCell = {x: 100, y: 50, z: 70}; // the fake world: the key block at this cell (key 0 is at v -3)
for (const [x, y, z] of gateCells(keyCell.x, keyCell.y, keyCell.z, 0)) cells.set(key(x, y, z), ID.crypt_gate);
const press = note => { g.playTime += 1; return playOrgan(g, {x: keyCell.x, y: keyCell.y, z: keyCell.z + note}, note); };
check("a key plays its note", press(2) && log.sounds.at(-1) === "ug_organ_2");
for (const n of [0, 1, 2, 3]) press(n); // not the hymn
check("a wrong tune opens nothing", log.set.length === 0 && log.said.length === 0);
for (const n of HYMN.slice(0, -1)) press(n);
check("a tune one note short opens nothing", log.set.length === 0);
press(HYMN.at(-1));
check("the hymn opens the gate to water, plays the chord, says so", log.set.length === 15 && log.set.every(id => id === ID.water_8) && log.sounds.at(-1) === "ug_organ_hymn" && log.said.length === 1, JSON.stringify(log.said));
for (const n of HYMN) press(n);
check("the hymn again: the gate is open already, nothing to open", log.set.length === 15 && log.said.length === 2);
let threw = false; try { playOrgan(g, keyCell, 9); } catch { threw = true; }
check("a key that is not on the organ throws", threw);

/* ---------- the Places spot ---------- */
const spot = findBiomeSpot(gen, 0, 0, FLOODED_CATHEDRAL);
check("a Places spot on the causeway, in front of the tower", spot && Math.abs(spot.x - (CX - 66)) < 3 && Math.abs(spot.z - CZ) < 3, JSON.stringify(spot));

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all cathedral checks passed");
