// Checks of the Cinder Shoals (deep/biomes/cinder_shoals.js, vent_layout.js, vents.js, bestiary/underground/hopper.js).
//  - the vent layout is a pure function: cells, cycle phases, the column of fire;
//  - the real generated world: ember vents on cinder, a Cinder Cone with a vent in its crater, lava troughs between dunes, the same world twice;
//  - registration: blocks, bed, sounds, the hopper kind, its spawn row, the heat cause;
//  - a whole cycle of a vent played against the real world with a stand-in game (a player who stands in the column is hurt and thrown up; one beside it is not).
// Run: node tests/lava294_shoals.mjs     Exit code 1 when a check fails.
import {CINDER_SHOALS, CONE, coneTop, greatVent} from "../src/game/deep/biomes/cinder_shoals.js";
import {VENT, GREAT, ventsIn, ventAt, phaseOf, inColumn} from "../src/game/deep/biomes/vent_layout.js";
import {Vents, shakeAt, VENT_TAG} from "../src/game/deep/biomes/vents.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {SEA_Y} from "../src/game/deep/underworld.js";
import {ID, blocks} from "../src/game/blocks.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {armorDamage} from "../src/game/armor/wear.js";
import {KINDS} from "../src/game/mobs.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- registration ---- */
check("the blocks: ember vent and lava crust exist", blocks[ID.ember_vent] && blocks[ID.lava_crust]);
check("the biome is registered, has its own bed and a hopper spawn row", BIOMES.includes(CINDER_SHOALS) && !!BEDS[CINDER_SHOALS.bed] && CINDER_SHOALS.bed === "vent_hiss" && CINDER_SHOALS.spawns.some(r => r[0] === "cinder_hopper"));
check("the hopper: hostile, fireproof, lit", KINDS.cinder_hopper?.hostile && KINDS.cinder_hopper.fireproof && KINDS.cinder_hopper.lit);
check("vent fire is a heat cause: heat gear cuts it", (() => { const worn = heat => ({worn: {heat, points: 0}}); return armorDamage(worn(0.95), VENT.damage, VENT_TAG) === 1 && armorDamage(worn(0), VENT.damage, VENT_TAG) === VENT.damage; })());

/* ---- the layout, a pure function ---- */
const rows = ventsIn(7, -400, -400, 400, 400);
check("layout: a vent about every 60 blocks, each inside its own cell", rows.length > 80 && rows.length < 300 && rows.every(v => Math.floor(v.x / VENT.cell) * VENT.cell + VENT.edge <= v.x && v.x < (Math.floor(v.x / VENT.cell) + 1) * VENT.cell - VENT.edge), `${rows.length}`);
check("layout: ventAt finds a vent at its point and nowhere else", ventAt(7, rows[0].x, rows[0].z)?.x === rows[0].x && ventAt(7, rows[0].x + 1, rows[0].z) === null);
check("layout: the same cell, the same vent", JSON.stringify(ventsIn(7, 0, 0, 100, 100)) === JSON.stringify(ventsIn(7, 0, 0, 100, 100)));
check("layout: periods differ, so the field never goes off at once", new Set(rows.map(v => Math.round(v.period))).size > 10);
const v0 = {period: 40, phase: 0, tell: 4, blast: 2};
check("cycle: quiet, then the tell, then the blast at the end, then quiet again", phaseOf(0, v0).phase === "quiet" && phaseOf(36, v0).phase === "tell" && phaseOf(38.5, v0).phase === "blast" && phaseOf(40.5, v0).phase === "quiet" && phaseOf(40.5, v0).cycle === 1);
check("column: inside the radius and up to its height, not beside or above it", inColumn(VENT, [0, 0, 0], [1, 3, 0]) && !inColumn(VENT, [0, 0, 0], [4, 3, 0]) && !inColumn(VENT, [0, 0, 0], [0, VENT.height + 3, 0]));
check("the Great Geyser is bigger and slower than a small vent", GREAT.height > 2 * VENT.height && GREAT.period[0] > VENT.period[1] && GREAT.damage > VENT.damage);
check("the tremble fades with distance", shakeAt(0) > shakeAt(20) && shakeAt(1000) === 0);

/* ---- the real world ---- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const spot = findBiomeSpot(gen, 0, 0, CINDER_SHOALS);
check("Places finds a standing spot in the shoals", !!spot, JSON.stringify(spot));
let vents = [], cone = null;
{
  const seed = gen.seed, X = Math.floor(spot.x), Z = Math.floor(spot.z), HALF = 100;
  const lookX = X + Math.round(-Math.sin(spot.yaw) * 30), lookZ = Z + Math.round(-Math.cos(spot.yaw) * 30);
  for (const v of ventsIn(seed, X - HALF, Z - HALF, X + HALF, Z + HALF)) {
    for (let y = spot.y + 30; y > spot.y - 50; y--) if (world.getBlock(v.x, y, v.z) === ID.ember_vent) { vents.push({...v, y}); break; }
  }
  check("ember vents stand on the dunes round the spot", vents.length >= 3, `${vents.length} of ${ventsIn(seed, X - HALF, Z - HALF, X + HALF, Z + HALF).length} vent points (the rest are over lava)`);
  check("each vent stands on solid ground with air above it", vents.every(v => world.getBlock(v.x, v.y - 1, v.z) !== 0 && world.getBlock(v.x, v.y + 1, v.z) === 0));
  check("the world is the same when generated again", (() => { const w2 = new GenWorld(createTerrain("penguin")); return vents.every(v => w2.getBlock(v.x, v.y, v.z) === ID.ember_vent); })());
  void lookX; void lookZ;
}

/* ---- the Cinder Cone and its Great Geyser ---- */
const { blobsOfBiome } = await import("../src/game/deep/biomes/index.js"), { warpFor, warpedOrigin } = await import("../src/game/deep/biomes/field.js");
const code = BIOMES.indexOf(CINDER_SHOALS) + 1, [blob] = blobsOfBiome(gen.seed, code, spot.x, spot.z, 1), [lx, lz] = warpedOrigin(warpFor(gen.seed), blob.x, blob.z), great = greatVent({x: lx, z: lz});
check("the cone's vent block stands in the crater", world.getBlock(great.x, great.y, great.z) === ID.ember_vent, JSON.stringify(great));
check("the cone is solid under its crater and stands CONE.height over the sea", world.getBlock(great.x, great.y - 1, great.z) !== 0 && world.getBlock(great.x + CONE.crater, coneTop(CONE.crater) + 1, great.z) === 0 && world.getBlock(great.x + CONE.crater, coneTop(CONE.crater), great.z) !== 0);
check("the cone's rim is obsidian", world.getBlock(great.x + CONE.crater, coneTop(CONE.crater), great.z) === ID.obsidian);

/* ---- one cycle of a vent against the real world ---- */
const small = vents[0], at = (dx) => ({x: small.x + 0.5 + dx, y: small.y + 0.5, z: small.z + 0.5}), counts = {particles: 0, shakes: 0, sounds: []}, hurts = [], pushes = [];
let clock = 0;
const player = {body: at(0), dead: false, push: (...v) => pushes.push(v)};
const game = {world, player, particles: {add() { counts.particles++; }}, sound(n) { counts.sounds.push(n); }, shakeView() { counts.shakes++; }, hurtPlayer(a, fx, fz, k, tag) { hurts.push({a, tag}); return true; }};
const run = (body) => {
  player.body = body; hurts.length = 0; pushes.length = 0; counts.particles = 0; counts.shakes = 0; counts.sounds.length = 0;
  const game2 = new Vents(game, () => clock), DT = 0.05;
  for (let t = 0; t < small.period + 2; t += DT) { clock = t - small.phase; game2.update(DT); }
  return game2;
};
const standing = run(at(0));
check("a player on the vent is read as inside the shoals", standing.inside);
check("one cycle: the hiss of the tell and the roar of the blast, steam and fire, the view shook", counts.sounds.includes("ug_vent_hiss") && counts.sounds.includes("ug_vent_blast") && counts.particles > 50 && counts.shakes > 10, JSON.stringify({...counts, sounds: counts.sounds.length}));
check("one cycle: a player on the vent is burned (the heat cause) and thrown up", hurts.length === 1 && hurts.every(h => h.tag === VENT_TAG && h.a === VENT.damage) && pushes.some(v => v[1] === VENT.launch), JSON.stringify({hurts, pushes: pushes.length}));
run(at(VENT.radius + 3));
check("one cycle: a player three blocks off the column is not touched", hurts.length === 0 && pushes.length === 0);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Cinder Shoals checks passed");
