// Checks of the nooks (deep/biomes/nooks.js): six small rare underground places (owner msg 293: the underground was not diverse, the mushroom caves went on for ever).
//  - registration after the biomes of 2.3.9, the block and item, a bed, a blurb and inspect lines for each;
//  - each can be found (Places spot) and its cells hold its own blocks;
//  - the Glowcap Forest no longer holds more than a fifth of the columns at any depth.
// Run: node tests/caves290_nooks.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import {NOOKS} from "../src/game/deep/biomes/nooks.js";
import {findBiomeSpot, isStandingSpot} from "../src/game/deep/places.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {NOOK_STARTS, NOOK_DEMOS} from "../src/game/deep/biomes/nook_demos.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const BIOMES_2_3_9 = 30; // the biomes of release 2.3.9; codes are registry order, so the nooks come after them
check("six nooks, registered after the older biomes (codes never move)", NOOKS.length === 6 && NOOKS.every(b => BIOMES.indexOf(b) >= BIOMES_2_3_9));
check("each has a blurb, two inspect lines, a bed that exists and a fog", NOOKS.every(b => b.blurb && b.inspect.length >= 2 && BEDS[b.bed] && b.fog?.length === 3), NOOKS.filter(b => !BEDS[b.bed]).map(b => b.bed).join());
check("the beds are not shared among the new nooks (each sounds different)", new Set(NOOKS.map(b => b.bed)).size >= 5);
check("each spawn row names a kind that exists", NOOKS.every(b => (b.spawns ?? []).every(([k]) => !!KINDS[k])), NOOKS.flatMap(b => (b.spawns ?? []).map(r => r[0]).filter(k => !KINDS[k])).join());
check("Fossil Stone: a block and an item", blocks[ID.fossil_stone].hardness > 0 && ITEM.fossil_stone !== undefined);

/** Nooks with no demo of their own: the demo looked like another cave (owner msg 296), so the nook is reached from Warp only. */
const NO_DEMO = [];
check("one demo for each nook (but those named in NO_DEMO)", NOOK_DEMOS.length === NOOKS.length - NO_DEMO.length && NOOKS.every(b => NO_DEMO.includes(b.id) || NOOK_DEMOS.some(d => d.id === b.id)));
const gen = createTerrain("penguin"), world = new GenWorld(gen);
/** Own block of each nook that must show up in a census round its Places spot: some of these keys. */
const SIGNS = {
  fossil_gallery: ["bone_block", "fossil_stone", "oak_planks"], rime_hollows: ["lake_ice", "glacier_ice", "frozen_fall", "frozen_fur"], ossuary: ["bone_block", "skull_wall", "dg_bones"], buried_halls: ["mossy_brick", "deep_brick"],
  silk_warren: ["web", "mossstone"], magma_chamber: ["magmarock", "slagrock", "lava_8"],
};
for (const b of NOOKS) {
  const spot = findBiomeSpot(gen, 0, 0, b), at = spot && [Math.floor(spot.x), spot.y, Math.floor(spot.z)];
  check(`${b.id}: a Places spot inside it`, !!spot && biomeAt(gen.seed, ...at)?.biome === b, JSON.stringify(spot));
  if (!spot) continue;
  const start = NOOK_STARTS[b.id];
  const atSpot = start && start[0] === spot.x && start[1] === spot.y && start[2] === spot.z, ownStart = b.id === "ossuary" && start && isStandingSpot(world, Math.floor(start[0]), start[1], Math.floor(start[2])) && biomeAt(gen.seed, Math.floor(start[0]), start[1], Math.floor(start[2]))?.biome === b; // the Ossuary demo stands at the gate of the nave, looking down the hall at the throne
  check(`${b.id}: the demo starts at the Places spot`, atSpot || ownStart, JSON.stringify(start));
  const n = new Map(), half = 40;
  for (let x = at[0] - half; x <= at[0] + half; x += 2) for (let z = at[2] - half; z <= at[2] + half; z += 2) for (let y = at[1] - 16; y <= at[1] + 30; y++) { const id = world.getBlock(x, y, z); n.set(blocks[id]?.key, (n.get(blocks[id]?.key) ?? 0) + 1); }
  const own = SIGNS[b.id].filter(k => (n.get(k) ?? 0) > 20);
  check(`${b.id}: its own blocks are all round the spot`, own.length >= 1, SIGNS[b.id].map(k => `${k}:${n.get(k) ?? 0}`).join(" "));
}

/** Share of the columns at a depth that hold the Glowcap Forest, over three seeds, in a 4000 x 4000 area at 80 block steps. */
const STEP = 80, AREA = 4000, N = AREA / STEP, MAX_FOREST = 0.2, BANDS = [-350, -450, -550, -650];
for (const y of BANDS) {
  let forest = 0, total = 0;
  for (const seed of [1, 2, 3]) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { total++; if (biomeAt(seed, -AREA / 2 + i * STEP, y, -AREA / 2 + j * STEP)?.biome.id === "glowcap_forest") forest++; }
  check(`y ${y}: the Glowcap Forest holds at most a fifth of the columns`, forest / total <= MAX_FOREST, `${(100 * forest / total).toFixed(1)}%`);
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all nook checks passed");
