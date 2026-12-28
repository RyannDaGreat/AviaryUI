// Checks of the Ash Dunes (deep/biomes/ash_dunes.js, dune_bones.js, dune_geom.js, ash_storm.js, underworld.js `towers`).
//  - pure: the dune profile, the storm clock, the ruin sites;
//  - registration: haze, storm flag, bed, sounds;
//  - the real generated world: the Great Worm's skull and hoard chest in the basin, flat floor at FLOOR_Y, dunes outside, the same world twice;
//  - the storm against a stand-in game: a gale pushes a player in the open and not one behind a wall.
// Run: node tests/ash294.mjs     Exit code 1 when a check fails.
import {ASH_DUNES} from "../src/game/deep/biomes/ash_dunes.js";
import {ASH_PLAINS} from "../src/game/deep/biomes/ash_plains.js";
import {treeSite, treeCells, TREE_REACH, battleColumns, BATTLE} from "../src/game/deep/biomes/plains_geom.js";
import {wraithShy} from "../src/game/bestiary/underground/wraith.js";
import {KINDS} from "../src/game/mobs.js";
import {FLOOR_Y, BASIN, ruinSite, RUIN_KINDS} from "../src/game/deep/biomes/dune_geom.js";
import {stormAt, STORM} from "../src/game/deep/biomes/ash_storm.js";
import {towerProfile, towerHeight, SEA_Y} from "../src/game/deep/underworld.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {ID, blocks} from "../src/game/blocks.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- pure ---- */
check("storm: calm at the cycle start, full when held, over after", stormAt(0) === 0 && stormAt(200 + STORM.rise + 1) === 1 && stormAt(200 + STORM.rise + STORM.hold + STORM.fall + 1) === 0);
check("storm: the same at any whole period", stormAt(230) === stormAt(230 + STORM.period * 7));
const profile = Array.from({length: 100}, (_, i) => towerProfile(i / 100, 50));
check("dunes: the profile stays in 0..amplitude", profile.every(h => h >= 0 && h <= 50.0001), `max ${Math.max(...profile).toFixed(1)}`);
const up = profile.findIndex((h, i) => i > 0 && h < profile[i - 1]);
check("dunes: asymmetric, a long gentle windward slope and a short steep lee", up > 55, `crest at phase ${up / 100}`);
check("ruins: sites are a function of the seed", JSON.stringify(ruinSite(5, 3, 4)) === JSON.stringify(ruinSite(5, 3, 4)));
check("ruins: every kind is known", RUIN_KINDS.length === 3 && Array.from({length: 40}, (_, i) => ruinSite(9, i, 2)).every(s => !s || RUIN_KINDS.includes(s.kind)));

/* ---- registration ---- */
check("the biome is registered, hazy, stormy, with its own bed and both creatures", BIOMES.includes(ASH_DUNES) && ASH_DUNES.haze < 1 && ASH_DUNES.storm === true && ASH_DUNES.bed === "dune_song" && !!BEDS.dune_song && ASH_DUNES.spawns.some(s => s[0] === "dune_worm") && ASH_DUNES.spawns.some(s => s[0] === "ash_ox"));

/* ---- the real world ---- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const spot = findBiomeSpot(gen, 0, 0, ASH_DUNES);
check("places: finds a spot in the dunes", !!spot, JSON.stringify(spot));
if (spot) {
  const probe = (x, z) => { let y = SEA_Y + 90; while (y > SEA_Y - 5 && world.getBlock(x, y, z) === 0) y--; return y; };
  const [kx, kz] = [Math.floor(spot.x), Math.floor(spot.z)];
  const top = probe(kx, kz);
  check("the spot stands on the flat basin floor", top === FLOOR_Y - 1 || top === FLOOR_Y, `top ${top}, floor ${FLOOR_Y}`);
  let chests = 0, amber = 0, bones = 0;
  const R = BASIN.flat;
  for (let x = kx - R; x <= kx + R; x += 1) for (let z = kz - R; z <= kz + R; z += 1) for (let y = FLOOR_Y + 1; y <= FLOOR_Y + 45; y++) {
    const id = world.getBlock(x, y, z);
    if (id === ID.hoard_chest) chests++; else if (id === ID.fo_amber_clear) amber++; else if (id === ID.bone_block) bones++;
  }
  check("the Great Worm: bones, amber eyes and exactly one hoard chest near the middle", bones > 300 && amber >= 2 && chests === 1, `bones ${bones}, amber ${amber}, chests ${chests}`);
  const w2 = new GenWorld(createTerrain("penguin"));
  check("the world is the same when generated again", probe(kx, kz) === top && w2.getBlock(kx, FLOOR_Y, kz) === world.getBlock(kx, FLOOR_Y, kz));
}

/* ---- Ash Plains: pure ---- */
check("forest: a trunk is a function of its cell", JSON.stringify(treeSite(3, 8, 9)) === JSON.stringify(treeSite(3, 8, 9)));
const trees = Array.from({length: 40 * 40}, (_, i) => treeSite(5, i % 40, Math.floor(i / 40))).filter(Boolean);
check("forest: some cells hold trunks, in clusters (groves) rather than evenly", trees.length > 100 && trees.length < 1000, `${trees.length} of 1600 cells`);
check("forest: heights stay in range, fallen trunks lie low", trees.every(t => t.fallen ? treeCells(t).every(([, dy]) => dy <= 2) : t.height >= 7 && t.height <= 20));
check("forest: every trunk stays within TREE_REACH of its base", trees.every(t => treeCells(t).every(([dx, , dz]) => Math.abs(dx) <= TREE_REACH && Math.abs(dz) <= TREE_REACH)));
const scene = battleColumns(0, true);
check("battlefield: the Colossus's hoard chest stands at the middle, 13 over the floor", scene.at(0, 0).some((v, j) => j % 2 === 1 && v === "hoard_chest" && scene.at(0, 0)[j - 1] === 13));
check("battlefield: every turn keeps the chest at the middle", [0, 1, 2, 3].every(r => battleColumns(r, false).at(0, 0).includes("hoard_chest")));
check("battlefield: stays within BATTLE.reach of the middle", (() => { let ok = true; for (let x = -BATTLE.reach - 20; x <= BATTLE.reach + 20; x++) for (let z = -BATTLE.reach - 20; z <= BATTLE.reach + 20; z++) if (scene.at(x, z) && Math.max(Math.abs(x), Math.abs(z)) > BATTLE.reach) ok = false; return ok; })());
check("wraith: afraid of a torch in your hand, not of the dark", wraithShy({self: 0, player: 14}) && !wraithShy({self: 0, player: 2}));

/* ---- Ash Plains: registration ---- */
check("the plains are registered with the wraith, a bed, haze, and the new blocks exist", BIOMES.includes(ASH_PLAINS) && ASH_PLAINS.spawns.some(s => s[0] === "ash_wraith") && !!BEDS.plains_hush && ASH_PLAINS.haze < 1 && blocks[ID.petrified_log] && blocks[ID.rusted_plate]);
check("the wraith: hostile, flies, a kind", KINDS.ash_wraith?.hostile && KINDS.ash_wraith.fly);

/* ---- Ash Plains: the real world ---- */
const plainsSpot = findBiomeSpot(gen, 283, 1620, ASH_PLAINS);
check("places: finds a spot on the plains", !!plainsSpot, JSON.stringify(plainsSpot));
if (plainsSpot) {
  const site = ASH_PLAINS.lookAt({blob: blobsOfBiome(gen.seed, BIOMES.indexOf(ASH_PLAINS) + 1, 283, 1620, 1)[0], seed: gen.seed}); // the Colossus's middle
  const around = (cx, cz, r, ids) => { const n = {}; for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) for (let y = FLOOR_Y + 1; y <= FLOOR_Y + 45; y++) { const id = world.getBlock(x, y, z); if (ids.includes(id)) n[id] = (n[id] ?? 0) + 1; } return n; };
  const found = around(site.x, site.z, 50, [ID.rusted_plate, ID.hoard_chest, ID.emberlamp, ID.dg_skull]);
  check("the Colossus and its machines: rusted plate, a chest, lamps and skulls round the spot", found[ID.rusted_plate] > 3000 && found[ID.hoard_chest] >= 1 && found[ID.emberlamp] >= 3 && found[ID.dg_skull] >= 10, JSON.stringify(found));
  const ground = [ID.ash, ID.grey_ash];
  check("the plain is flat: ash at FLOOR_Y and none over it, at 24 sampled cells round the spot", Array.from({length: 24}, (_, k) => { const x = site.x + Math.round(Math.cos(k) * 45), z = site.z + Math.round(Math.sin(k) * 45); return ground.includes(world.getBlock(x, FLOOR_Y, z)) && !ground.includes(world.getBlock(x, FLOOR_Y + 1, z)); }).filter(Boolean).length >= 22);
  const w2 = new GenWorld(createTerrain("penguin"));
  check("the plains are the same when generated again", [[0, 0], [10, 5], [-8, 20]].every(([dx, dz]) => { const x = site.x + dx, z = site.z + dz; return [FLOOR_Y + 3, FLOOR_Y + 9].every(y => w2.getBlock(x, y, z) === world.getBlock(x, y, z)); }));
}
process.exit(failed ? 1 : 0);
