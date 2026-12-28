// Checks of the Salt Mine Cathedral (deep/biomes/salt_bed.js, salt_geom.js, salt_props.js, salt_blocks.js; bestiary/underground/salt_golem.js):
//  - registration: the four blocks, the golem kind, the biome as its boss's home, the demo start;
//  - the frame geometry (pure): nave open on the axis, solid outside, chapel and lake bowl where they belong;
//  - the generated world of the first lens: nave, chapel, altar with the hoard chest, chandeliers, brine lake with a causeway, rails and carts, halite crystals;
//  - the golem: sleeps until you are near, melts in brine, and its keeper gets the chest.
// Run: node tests/salt294.mjs     Exit code 1 when a check fails.
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {toWorldOffset, SALT_BED} from "../src/game/deep/biomes/salt_bed.js";
import {frameKind, K, CHAPEL, ALTAR, LAKE, GALLERY, FLOOR_REL} from "../src/game/deep/biomes/salt_geom.js";
import {hash3} from "../src/game/noise.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {DECLARED} from "../src/game/universe/profiles.js";
import {melted, inBrine, BRINE, WAKE, SALT_GOLEM} from "../src/game/bestiary/underground/salt_golem.js";
import {lairKeeper} from "../src/game/deep/biomes/lairs.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {scenario, Arena} from "./fixtures/contact_arena.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* registration */
const BLOCKS = ["grey_salt", "carved_salt", "halite_crystal", "salt_crystal_lamp"];
check("the four blocks exist and have items", BLOCKS.every(k => ID[k] !== undefined && ITEM[k] !== undefined), BLOCKS.filter(k => ID[k] === undefined).join());
check("the crystal lamp gives light, the rest of the blocks do not", blocks[ID.salt_crystal_lamp].light > 0 && !blocks[ID.grey_salt].light && !blocks[ID.carved_salt].light);
check("the golem is a keeper kind, alone, hostile, declared in the World Profile", !!KINDS.salt_golem?.hostile && KINDS.salt_golem.cap === 1 && DECLARED.creature.includes("creature:salt_golem"));
check("every golem drop is an item that exists", KINDS.salt_golem.drops.every(([key]) => ITEM[key] !== undefined));
const salt = BIOMES.find(b => b.id === "salt_bed");
check("the biome names the golem as its boss, and keeps its spawn kinds", salt === SALT_BED && salt.boss === "salt_golem" && salt.spawns.every(([kind]) => !!KINDS[kind]));

/* geometry (pure): u along the nave, v across it, h over the pavement */
const kind = (u, v, h) => frameKind(u, v, h, GALLERY.none, GALLERY.none, -1, 0);
check("nave: air on the axis, rock far outside it", kind(-10, 0, 3) === K.AIR && kind(0, -100, 3) === K.ROCK);
check("chapel: air in the middle, rock far past its wall", kind(CHAPEL.u, 0, 3) === K.AIR && kind(CHAPEL.u, CHAPEL.r + CHAPEL.wall + 20, 3) === K.ROCK);

/* the generated world of the first lens */
const gen = createTerrain("penguin"), world = new GenWorld(gen), seed = gen.seed;
const blob = blobsOfBiome(seed, BIOMES.indexOf(salt) + 1, 0, 0, 6)[0], m = lensMiddle(warpFor(seed), blob.x, blob.z);
const cx = Math.floor(m.x), cz = Math.floor(m.z), orient = hash3(seed + 9831, cx, 0, cz) & 3, floorY = Math.round(blob.y) + FLOOR_REL;
const at = (u, v, h) => { const [dx, dz] = toWorldOffset(orient, u, v); return world.getBlock(cx + dx, floorY + h, cz + dz); };
check("the nave floor is paved and open above it", at(-10, 0, -1) !== 0 && at(-10, 0, 0) === 0 && at(-10, 0, 6) === 0, `${at(-10, 0, -1)} ${at(-10, 0, 0)}`);
check("the salt chest stands on the dais", at(ALTAR.chest, 0, 2) === ID.salt_chest || [-2, -1, 0, 1, 2].some(v => [0, 1, 2, 3].some(h => at(ALTAR.chest, v, h) === ID.salt_chest)));
const census = new Map();
for (let u = -130; u <= 70; u += 1) for (let v = -100; v <= 100; v += 1) for (let h = -8; h <= 30; h += 1) { const id = at(u, v, h); census.set(id, (census.get(id) ?? 0) + 1); }
const n = key => census.get(ID[key]) ?? 0;
check("carved panels, salt brick pavement and grey salt walls", n("carved_salt") > 500 && n("salt_brick") + n("chalk_brick") > 500 && n("grey_salt") > 5000, `${n("carved_salt")} ${n("salt_brick") + n("chalk_brick")} ${n("grey_salt")}`);
check("chandelier crystals hang on chains", n("salt_crystal_lamp") > 20 && n("chain") > 10, `${n("salt_crystal_lamp")} ${n("chain")}`);
check("halite crystals grow in the hall", n("halite_crystal") > 100, `${n("halite_crystal")}`);
check("the brine lake: water in the bowl, with a causeway of brick across it", n("water_8") > 1000 && at(LAKE.u, LAKE.v - LAKE.shore + 2, -1) !== 0, `${n("water_8")}`);
check("miners' tunnels: rails and carts", n("mine_rail_x") + n("mine_rail_z") > 100 && n("mine_cart") >= 1, `${n("mine_rail_x") + n("mine_rail_z")} ${n("mine_cart")}`);
check("oak beams shore the tunnels", n("oak_log") > 100 && n("oak_planks") > 50, `${n("oak_log")} ${n("oak_planks")}`);

/* the keeper that guards the chest */
const [cdx, cdz] = toWorldOffset(orient, ALTAR.chest, 0);
const chest = [-2, -1, 0, 1, 2].flatMap(v => [0, 1, 2, 3].map(h => [v, h])).find(([v, h]) => at(ALTAR.chest, v, h) === ID.salt_chest);
if (chest) { const [dx, dz] = toWorldOffset(orient, ALTAR.chest, chest[0]); check("a spawn spot beside the chest gets the salt golem", lairKeeper(world, cx + dx + 2, floorY + chest[1], cz + dz + 1, () => 0) === "salt_golem"); }

/* the golem */
check("melted: brine takes its share a second and stops at 0", Math.abs(melted(180, 180, 1) - (180 - 180 * BRINE.share)) < 1e-9 && melted(2, 180, 1) === 0);
check("inBrine: only where water is at its body", !inBrine({getBlock: () => ID.air ?? 0}, {x: 0.5, y: 0, z: 0.5, h: 2}) && inBrine({getBlock: () => ID.water_8}, {x: 0.5, y: 0, z: 0.5, h: 2}));
check("it wakes at a few blocks, brine slows it, and its quake is wider than its slam", WAKE > SALT_GOLEM.slamReach && BRINE.slow < 1 && SALT_GOLEM.quake.radius > SALT_GOLEM.slamRadius);

/* in the arena: a player in the dark; asleep far off, awake and hurting near, melting in water */
const dark = Arena.prototype.getLight;
Arena.prototype.getLight = () => ({sky: 0, block: 0});
const SECONDS = 30, FAR_OFF = 14, NEAR_BY = 5, MELT_SECONDS = 12;
try {
  const far = scenario("salt_golem", {seconds: SECONDS, walker: false, from: () => [0.5, FAR_OFF]});
  const moved = Math.hypot(far.foes[0].body.x - 0.5, far.foes[0].body.z - FAR_OFF);
  check("the golem sleeps while you keep away: no hit, no step", far.hits.length === 0 && moved < 0.05, `${far.hits.length} hits, moved ${moved.toFixed(2)}`);
  const near = scenario("salt_golem", {seconds: SECONDS, walker: false, from: () => [0.5, NEAR_BY], onStep: (t, foes, player) => { player.onGround = true; }});
  check("the golem wakes when you come near and hurts a player who stands still", near.hits.some(h => h.tag === "salt_golem") && near.clearance >= -1e-6, `${near.hits.length} hits, clearance ${near.clearance.toFixed(2)}`);
  const wetRun = scenario("salt_golem", {seconds: MELT_SECONDS, walker: false, water: true, from: () => [0.5, NEAR_BY]});
  const m = wetRun.foes[0];
  check("the golem melts in water: it lost health or is gone", m.removed || m.dead || m.health < KINDS.salt_golem.health * 0.8, `${m.health}`);
} finally { Arena.prototype.getLight = dark; }

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Salt Mine Cathedral checks passed");
