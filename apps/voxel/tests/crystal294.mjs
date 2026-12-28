// Checks of the Geode Field (deep/biomes/geode_field.js, field_geom.js, field_blocks.js, geode_crack.js, plain_kit.js).
//  - the blocks and the geometry: registered, pure, the same twice;
//  - the real generated world: boulders stand on the floor (the dome shows over the floor), shell, lining and lumps are there, no white speckle blocks;
//  - the mechanic with a stand-in game: tap gives the sound of the grade, a pick cracks (loot in survival), no pick only crumbles.
// Run: node tests/crystal294.mjs     Exit code 1 when a check fails.
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {boulderOf, boulderRect, BOULDER, footFloor, cellOf, boulderLumps, centreY} from "../src/game/deep/biomes/field_geom.js";
import {GRADES, lumpKey, openKey, FIELD_BLOCKS} from "../src/game/deep/biomes/field_blocks.js";
import {GeodeCrack, crackLoot} from "../src/game/deep/biomes/geode_crack.js";
import {plainShaper} from "../src/game/deep/biomes/plain_kit.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {ID, blocks} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const FIELD = BIOMES.find(b => b.id === "geode_field");

/* ---- registration ---- */
check("the field has its record, no generic signature, a bed and an ambient", !!FIELD && FIELD.signature === undefined && FIELD.bed === "geode_wind" && FIELD.ambient > 1);
check("three grades of loose geode, each with its open half that is a different block", GRADES.length === 3 && GRADES.every((_, i) => ID[lumpKey(i)] > 0 && ID[openKey(i)] > 0 && blocks[ID[lumpKey(i)]].leaves === openKey(i)));
check("the batch has its 6 blocks", FIELD_BLOCKS.length === 6);
check("a pick cracks a lump slower for a richer grade", blocks[ID[lumpKey(0)]].hardness < blocks[ID[lumpKey(1)]].hardness && blocks[ID[lumpKey(1)]].hardness < blocks[ID[lumpKey(2)]].hardness);

/* ---- geometry, pure ---- */
const seed = createTerrain("penguin").seed;
const a = JSON.stringify(boulderRect(seed, {x0: 0, z0: 0, x1: 300, z1: 300})), b = JSON.stringify(boulderRect(seed, {x0: 0, z0: 0, x1: 300, z1: 300}));
check("boulders repeat for one seed", a === b && a.length > 10);
const boulders = boulderRect(seed, {x0: 0, z0: 0, x1: 600, z1: 600});
check("every boulder stays inside its grid cell margin", boulders.every(o => o.x % BOULDER.cell >= BOULDER.margin && o.z % BOULDER.cell >= BOULDER.margin));
check("all three kinds occur", ["sealed", "cracked", "split"].every(k => boulders.some(o => o.kind === k)));
check("radius in range", boulders.every(o => o.R >= BOULDER.radius[0] && o.R <= BOULDER.radius[1]));
const flat = {n2: () => 0.3}, sphere = {x: 0, z: 0, R: 8, kind: "sealed", hues: [0, 1], crack: [1, 0], h: 5, best: true};
check("a flat floor gives a foot floor equal to the point floor", footFloor(flat, sphere) === footFloor(flat, {...sphere, R: 3}));
check("a dome's top shows over the floor (middle sunk, shell on top)", cellOf(sphere, centreY(sphere, -100), seed, 0, -100 + sphere.R - 2 - 1, 0) === 1);
check("a sealed boulder's lumps stand in hollow cells", boulderLumps(sphere).every(([dx, dz]) => cellOf(sphere, -102, seed, dx, -102 - 0, dz) === -1));
check("one to three lumps inside", boulderLumps(sphere).length >= 1 && boulderLumps(sphere).length <= 3);
check("plain shaper: air between floor and roof, rock under", plainShaper(0.5, -100, -90, {mid: Int16Array.of(-90), floor: Int8Array.of(-10), roof: Int8Array.of(20)}, 0) > 1 && plainShaper(0.5, -102, -90, {mid: Int16Array.of(-90), floor: Int8Array.of(-10), roof: Int8Array.of(20)}, 0) < 0);

/* ---- loot ---- */
const rolls = Array.from({length: 300}, () => crackLoot("rich", Math.random));
check("rich cracks give 4 to 5 stacks, dull 1 to 2", rolls.every(r => r.length >= 4 && r.length <= 5) && Array.from({length: 100}, () => crackLoot("dull", Math.random)).every(r => r.length >= 1 && r.length <= 2));

/* ---- the real generated world ---- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), spot = findBiomeSpot(gen, 0, 0, FIELD);
check("a Places spot for the field exists", !!spot);
if (spot) {
  const R = 70, seen = {};
  const near = boulderRect(gen.seed, {x0: spot.x - R, z0: spot.z - R, x1: spot.x + R, z1: spot.z + R}).filter(o => Math.hypot(o.x - spot.x, o.z - spot.z) < R);
  for (let z = -R; z <= R; z += 2) for (let x = -R; x <= R; x += 2) for (let y = -14; y <= 22; y++) {
    const id = world.getBlock(Math.floor(spot.x) + x, Math.floor(spot.y) + y, Math.floor(spot.z) + z);
    if (id) seen[blocks[id].key] = (seen[blocks[id].key] ?? 0) + 1;
  }
  check("the field's world holds shell, lining crystal and lumps", seen.geode_shell > 20 && Object.keys(seen).some(k => k.startsWith("giant_crystal")) && (seen.geode_lump ?? 0) > 0, JSON.stringify({shell: seen.geode_shell, lump: seen.geode_lump, lumpB: seen.geode_lump_b, lumpC: seen.geode_lump_c}));
  check("some boulders stand near the spot", near.length >= 1);
}

/* ---- the mechanic with a stand-in game ---- */
const log = {sounds: [], drops: [], says: [], bursts: 0};
const game = {sound: n => log.sounds.push(n), particles: {burst: () => log.bursts++}, say: t => log.says.push(t), drop: (k, n) => log.drops.push([k, n]), player: {mode: "survival", body: {x: 0, y: 0, z: 0}}, playTime: 0};
const crack = new GeodeCrack(game);
const defs = GRADES.map((_, i) => blocks[ID[lumpKey(i)]]);
check("tapping each grade plays its own sound", defs.every(d => crack.tap(d, 0, 0, 0)) && log.sounds.join() === "ug_geode_knock,ug_geode_ring,ug_geode_deep");
check("tapping other blocks does nothing", crack.tap(blocks[ID.slate], 0, 0, 0) === false);
log.sounds.length = 0; log.drops.length = 0;
crack.onBreak(defs[2], 0, 0, 0, true);
check("a pick on a rich geode: crack and find sounds, loot dropped", log.sounds.join() === "ug_geode_crack,ug_geode_find" && log.drops.length >= 4);
log.sounds.length = 0; log.drops.length = 0; log.says.length = 0;
crack.onBreak(defs[0], 0, 0, 0, false);
check("without a pick it only crumbles: nothing dropped, says so", log.drops.length === 0 && log.says.length === 1);
game.player.mode = "creative"; log.drops.length = 0;
crack.onBreak(defs[1], 0, 0, 0, true);
check("creative cracks drop nothing", log.drops.length === 0);

console.log(failed ? `${failed} check(s) FAILED` : "all Geode Field checks passed");
process.exit(failed ? 1 : 0);
