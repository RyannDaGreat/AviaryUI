// Checks of the second set of nooks (deep/biomes/nooks2.js): Flooded Cathedral, Crystal Geode Hall, Root Caverns, Clockwork Ruins, Sunken Library.
//  - registered after the first six nooks (biome codes never move), each with a blurb, inspect lines, a bed that exists, a fog, a demo;
//  - their own beds are all different from each other and from the first set;
//  - each can be found (Places spot), the demo starts there, and its own blocks are round the spot;
//  - the first six nooks did not move (their Places spots are the same as the ones recorded in nook_demos.js).
// Run: node tests/caves290_nooks2.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import {NOOKS} from "../src/game/deep/biomes/nooks.js";
import {NOOKS2} from "../src/game/deep/biomes/nooks2.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {blocks, ID} from "../src/game/blocks.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {NOOK_STARTS} from "../src/game/deep/biomes/nook_demos.js";
import {NOOK2_STARTS, NOOK2_DEMOS} from "../src/game/deep/biomes/nook2_demos.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const FIRST_NOOK = BIOMES.indexOf(NOOKS[0]);
check("five nooks, registered right after the first six", NOOKS2.length === 5 && NOOKS2.every((b, i) => BIOMES.indexOf(b) === FIRST_NOOK + NOOKS.length + i));
check("each has a blurb, two inspect lines, a bed that exists and a fog", NOOKS2.every(b => b.blurb && b.inspect.length >= 2 && BEDS[b.bed] && b.fog?.length === 3), NOOKS2.filter(b => !BEDS[b.bed]).map(b => b.bed).join());
const beds = [...NOOKS, ...NOOKS2].map(b => b.bed);
check("every nook has a bed of its own", new Set(beds).size === beds.length, beds.join());
check("each spawn row names a kind that exists", NOOKS2.every(b => b.spawns.every(([k]) => !!KINDS[k])), NOOKS2.flatMap(b => b.spawns.map(r => r[0]).filter(k => !KINDS[k])).join());
check("a nook's boss, when it has one, is a kind that exists", NOOKS2.filter(b => b.boss).every(b => KINDS[b.boss]));
check("one demo for each nook", NOOK2_DEMOS.length === NOOKS2.length && NOOKS2.every(b => NOOK2_DEMOS.some(d => d.id === b.id)));

const gen = createTerrain("penguin"), world = new GenWorld(gen);
/** Own block of each nook that must show up in a census round its Places spot: some of these keys. */
const SIGNS = {
  flooded_cathedral: ["stone_brick", "polished", "mossy_brick"], crystal_geode_hall: ["geode_shell", "giant_crystal_violet", "giant_crystal_teal", "giant_crystal_amber"], root_caverns: ["root_log", "heartwood", "sap", "root_mat"],
  clockwork_ruins: ["iron_plate", "brass_plate", "brass_pipe", "chain"], sunken_library: ["oak_planks", "bookshelf", "stone_brick"],
};
for (const b of NOOKS2) {
  const spot = findBiomeSpot(gen, 0, 0, b), at = spot && [Math.floor(spot.x), spot.y, Math.floor(spot.z)];
  check(`${b.id}: a Places spot inside it`, !!spot && biomeAt(gen.seed, ...at)?.biome === b, JSON.stringify(spot));
  if (!spot) continue;
  const start = NOOK2_STARTS[b.id];
  check(`${b.id}: the demo starts at the Places spot`, start && start[0] === spot.x && start[1] === spot.y && start[2] === spot.z, JSON.stringify(start));
  const EYE = 1.62; // the HUD name, the fog and the bed read the biome at the eye: the start must be inside it there too (the cathedral once started at the top rim)
  check(`${b.id}: the eye at the demo start is inside it`, biomeAt(gen.seed, at[0], Math.floor(spot.y + EYE), at[2])?.biome === b);
  const n = new Map(), half = 40;
  for (let x = at[0] - half; x <= at[0] + half; x++) for (let z = at[2] - half; z <= at[2] + half; z += 2) for (let y = at[1] - 16; y <= at[1] + 30; y++) { const key = blocks[world.getBlock(x, y, z)]?.key; n.set(key, (n.get(key) ?? 0) + 1); }
  const own = SIGNS[b.id].filter(k => (n.get(k) ?? 0) > 5);
  check(`${b.id}: its own blocks are round the spot`, own.length >= 2, SIGNS[b.id].map(k => `${k}:${n.get(k) ?? 0}`).join(" "));
}
/** Nooks whose demo starts in a hand-picked place, apart from the Places spot (the Ossuary, rebuilt as a catacomb in 6dd8531b: its demo opens in the Skull Hall). The start must lie inside the nook. */
const OWN_START = ["ossuary"];
for (const b of NOOKS) {
  const spot = findBiomeSpot(gen, 0, 0, b), start = NOOK_STARTS[b.id];
  if (OWN_START.includes(b.id)) check(`${b.id}: the demo starts inside it, at its own place`, !!spot && biomeAt(gen.seed, Math.floor(start[0]), Math.floor(start[1]), Math.floor(start[2]))?.biome === b);
  else check(`${b.id}: did not move`, spot && start[0] === spot.x && start[1] === spot.y && start[2] === spot.z);
}

/* tombs: a sarcophagus of crypt brick with a skull, in the ossuary (the Buried Halls are a built city now: halls.js) */
const TOMB_HALF = 80, TOMB_MIN_CELLS = 3;
{
  const spot = findBiomeSpot(gen, 0, 0, NOOKS.find(b => b.id === "ossuary")), [sx, sy, sz] = [Math.floor(spot.x), spot.y, Math.floor(spot.z)];
  let bricks = 0;
  for (let x = sx - TOMB_HALF; x <= sx + TOMB_HALF; x++) for (let z = sz - TOMB_HALF; z <= sz + TOMB_HALF; z++) for (let y = sy - 16; y <= sy + 30; y++) if (world.getBlock(x, y, z) === ID.dg_crypt_brick) bricks++;
  check("the ossuary holds at least one tomb (crypt brick)", bricks >= TOMB_MIN_CELLS, `${bricks} cells`);
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all second nook checks passed");
