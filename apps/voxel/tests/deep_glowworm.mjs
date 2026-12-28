// Checks of the Glowworm Cave (deep/biomes/glowworm_cave.js, bestiary/underground/glowworm.js, boats/moorings.js) with the real registry (the new layout, queen and watch are in glowworm294_layout.mjs):
//  - registration, the thread block and its item, the bed, the creature, the demo;
//  - the generated world: pools of still water under a hall hung with threads, banks of clay;
//  - the moorings are a pure function of the seed;
//  - glow is special (owner msg 262): of the biome's blocks only the thread and the snare line give light.
// Run: node tests/deep_glowworm.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {shoreSpot} from "../src/game/deep/biomes/still_cenote.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {iconPixels} from "../src/game/icons.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {GLOWWORM_DEMO} from "../src/game/deep/biomes/glowworm_demo.js";
import {mediumOf} from "../src/game/deep/biomes/spawns.js";
import {mooringSpots, searchPoints, MOORING_CELL} from "../src/game/boats/moorings.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const cave = BIOMES.find(b => b.id === "glowworm_cave");
const BIOMES_2_3_7 = 29; // the biomes of release 2.3.7: codes are registry order, so the cave comes after them
check("registered after the biomes of 2.3.7 (codes never move)", !!cave && BIOMES.indexOf(cave) >= BIOMES_2_3_7);
check("a Flooded biome with a danger, a blurb and five inspect lines", cave.layer === "flooded" && cave.danger > 0 && !!cave.blurb && cave.inspect.length === 5);

/* blocks, items */
const thread = blocks[ID.glow_thread];
check("thread block: hangs from a ceiling, not solid, cutout, soft light", thread.attached === "ceiling" && !thread.solid && thread.alpha === "cutout" && thread.light > 0 && thread.light <= 6, `${thread.attached} light ${thread.light}`);
check("thread block: has an item", ITEM.glow_thread !== undefined && items[ITEM.glow_thread].block === ID.glow_thread);
check("thread icon draws", iconPixels(items[ITEM.glow_thread], 32).some((v, i) => i % 4 === 3 && v > 0));
check("bed exists", !!BEDS[cave.bed], cave.bed);
check("spawn rows exist: frog and moth on the floor, shrimp in the water", cave.spawns.every(([k]) => !!KINDS[k]) && cave.spawns.filter(r => mediumOf(r) === "water").length === 1);
check("pale frog: a passive group of small frogs", !KINDS.pale_frog.hostile && KINDS.pale_frog.herd[0] >= 2);
check("the demo is in the demo list", [GLOWWORM_DEMO, ...UNDERGROUND_DEMOS].some(d => d.id === "glowworm_cave"));

/* the generated world */
const gen = createTerrain("penguin"), world = new GenWorld(gen), spot = findBiomeSpot(gen, 0, 0, cave);
const at = spot && [Math.floor(spot.x), spot.y, Math.floor(spot.z)];
check("places: a spot in the cave, on a shore", !!spot && biomeAt(gen.seed, ...at)?.biome === cave && shoreSpot(world, ...at), JSON.stringify(spot));
check("demo starts at the Places spot", !!spot && GLOWWORM_DEMO.spec.player.x === spot.x && GLOWWORM_DEMO.spec.player.y === spot.y && GLOWWORM_DEMO.spec.player.z === spot.z, JSON.stringify(GLOWWORM_DEMO.spec.player));
if (spot) {
  const n = new Map(), half = 40;
  for (let x = at[0] - half; x <= at[0] + half; x += 2) for (let z = at[2] - half; z <= at[2] + half; z += 2) for (let y = at[1] - 14; y <= at[1] + 30; y++) { const id = world.getBlock(x, y, z); n.set(id, (n.get(id) ?? 0) + 1); }
  const share = pred => [...n].filter(([id]) => pred(id)).reduce((s, [, c]) => s + c, 0);
  check("pools of water", share(id => blocks[id]?.liquid === "water") > 500, `${share(id => blocks[id]?.liquid === "water")}`);
  check("a hall of air over them", share(id => id === 0) > 4000, `${share(id => id === 0)}`);
  check("threads hang from the roof", share(id => id === ID.glow_thread) > 100, `${share(id => id === ID.glow_thread)}`);
  check("clay on the banks and pool beds", share(id => id === ID.clay) > 100, `${share(id => id === ID.clay)}`);
  check("the spot has headroom", world.getBlock(...at) === 0 && world.getBlock(at[0], at[1] + 3, at[2]) === 0);
  /* every thread hangs from rock or from another thread (no thread floats) */
  let floating = 0, seen = 0;
  for (let x = at[0] - half; x <= at[0] + half; x++) for (let z = at[2] - half; z <= at[2] + half; z++) for (let y = at[1] - 8; y <= at[1] + 30; y++) {
    if (world.getBlock(x, y, z) !== ID.glow_thread) continue;
    seen++;
    const above = world.getBlock(x, y + 1, z);
    if (above !== ID.glow_thread && !blocks[above]?.opaque) floating++;
  }
  check("no thread hangs from nothing", seen > 0 && floating === 0, `${floating} of ${seen}`);
  /* light: of the blocks inside the biome, only the thread gives light (ore of the layer's rock aside) */
  const lit = new Set();
  for (let x = at[0] - half; x <= at[0] + half; x += 2) for (let z = at[2] - half; z <= at[2] + half; z += 2) for (let y = at[1] - 14; y <= at[1] + 30; y++) {
    const id = world.getBlock(x, y, z);
    if (id > 0 && blocks[id].light > 0 && !blocks[id].key.endsWith("_ore") && biomeAt(gen.seed, x, y, z)?.biome === cave) lit.add(blocks[id].key);
  }
  check("the cave's only light is the thread and the snare line", [...lit].every(k => k === "glow_thread" || k === "glow_snare"), [...lit].join(" "));
}

/* moorings */
const a = mooringSpots(5, 10, 10), b = mooringSpots(5, 10, 10);
check("moorings: the same spots every time", JSON.stringify(a) === JSON.stringify(b) && a.length > 0, `${a.length} spots in 3 x 3 cells`);
check("moorings: a spot lies in its own cell", a.every(s => { const [ix, iz] = s.key.slice(5).split(",").map(Number); return s.x >= ix * MOORING_CELL && s.x < (ix + 1) * MOORING_CELL && s.z >= iz * MOORING_CELL && s.z < (iz + 1) * MOORING_CELL; }));
check("moorings: the search starts at the spot", JSON.stringify(searchPoints(a[0])[0]) === JSON.stringify([a[0].x, a[0].z]));

console.log(failed ? `${failed} checks FAILED` : "all Glowworm Cave checks passed");
process.exit(failed ? 1 : 0);
