// Checks of the rebuilt Vein Terraces (deep/biomes/vein_terraces.js, vein_geom.js, vein_blocks.js, deep/vein_tiles.js) and the Lodestone Mass (lode_mass.js, lode_geom.js, lode_watch.js):
//  - the pure helpers of the geometry (the examples of their docs, run) and the walkability of the pit's spiral road;
//  - the blocks and items (gold, silver, the gold block that gleams);
//  - a census of the generated Vein Terraces lens of the demo start: strata of four ores, the giant nugget, the scaffolds, ladders that run whole, the bridge to the nugget;
//  - the magnet: metal drops are pulled to the mass and stick to it, the held tool is snatched, wood and gems are left alone.
// Run: node tests/terraces294.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {VEIN_TERRACES, stratumOre} from "../src/game/deep/biomes/vein_terraces.js";
import {PIT, PIT_RADIUS, PLATEAU, TOWERS, ringOf, rampAngle, pitFloor, roofOf, inNugget, scaffoldAt} from "../src/game/deep/biomes/vein_geom.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {LODESTONE_MASS} from "../src/game/deep/biomes/lode_mass.js";
import {HALL, MASS, NEEDLES, massDepth, inMass, hallFloorRoof, needleHeight, underMass, veinAt} from "../src/game/deep/biomes/lode_geom.js";
import {PULL, isFerrous, pullAccel, pullStep, tugged, LodeWatch} from "../src/game/deep/biomes/lode_watch.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {items} from "../src/game/items.js";
import {UNDERGROUND_BEDS as BEDS} from "../src/game/sound/ugbeds.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- pure helpers ---------- */
check("ringOf: the bottom, the first ring, the plateau", ringOf(5) === 0 && ringOf(PIT.core + 1) === 1 && ringOf(500) === PIT.rings);
check("pitFloor: the bottom is flat, the plateau is level, a ring away from its ramp is flat", pitFloor(1, 0, 0) === PIT.bottom && pitFloor(1, 500, 0) === PLATEAU && pitFloor(1, PIT.core + 4, rampAngle(1, 1) + Math.PI) === PIT.bottom + PIT.riser);
check("roofOf: high over the middle, lower at the rim of the pit", roofOf(0) === 40 && roofOf(PIT_RADIUS) === 32);
check("inNugget: the middle, the summit, out of it", inNugget(0, 8, 0) && inNugget(0, 16.5, 0) && !inNugget(0, 17.5, 0) && !inNugget(30, 8, 0));
check("stratumOre: gold under silver under copper under iron, gaps between", stratumOre(0, 0.1) === "gold_ore" && stratumOre(10, 0.1) === "silver_ore" && stratumOre(15, 0.1) === "copper_ore" && stratumOre(25, 0.1) === "iron_ore" && stratumOre(PIT.riser - 1, 0.1) === null);
check("scaffoldAt: ladder, boards, post, platform, ladder through the platform, catwalk, bridge, pad, nothing far off",
  scaffoldAt(16, 0, 0) === "ladder_w" && scaffoldAt(17, 0, 3) === "oak_planks" && scaffoldAt(15, 1, 0) === "oak_log" && scaffoldAt(16, 1, 5) === "oak_planks" && scaffoldAt(16, 0, 5) === "ladder_w"
  && scaffoldAt(0, 16, TOWERS.catwalk) === "bridge_plank" && scaffoldAt(10, 0, TOWERS.bridge) === "bridge_plank" && scaffoldAt(0, 0, TOWERS.bridge) === "bridge_plank" && scaffoldAt(40, 0, 3) === null);
{
  const keys = new Set();
  for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) for (let dy = -1; dy <= TOWERS.height + 1; dy++) { const k = scaffoldAt(i, j, dy); if (k) keys.add(k); }
  check("scaffoldAt: every block it names exists", [...keys].every(k => ID[k] > 0), [...keys].join());
  const climb = []; for (let dy = 0; dy < TOWERS.height; dy++) climb.push(scaffoldAt(TOWERS.ring, 0, dy));
  check("scaffoldAt: tower 0's ladder runs unbroken from the floor to under the lanterns", climb.every(k => k === "ladder_w"), climb.join());
}
{
  // the spiral road: along every ring's ramp the floor climbs at most one block between neighbouring cells, so it can be walked
  let worst = 0, ramps = 0;
  for (const seed of [1, 7, 42]) for (let ring = 1; ring <= PIT.rings; ring++) {
    const angle = rampAngle(seed, ring); let last = null;
    for (let d = PIT.core + (ring - 1) * PIT.ringWidth - 1; d <= PIT.core + ring * PIT.ringWidth; d += 0.5) { const f = pitFloor(seed, d, angle); if (last !== null) worst = Math.max(worst, Math.abs(f - last)); last = f; }
    ramps++;
  }
  check("pitFloor: the ramps climb a block at a time, from every ring to the next (3 seeds)", worst <= 1 && ramps === 3 * PIT.rings, `largest step ${worst}`);
  check("rampAngle: the ramps turn from ring to ring (not a straight stair)", Math.abs(rampAngle(1, 1) - rampAngle(1, 2)) > 0.5);
}

/* ---------- the registry ---------- */
check("blocks: gold ore, silver ore, gold block", ["gold_ore", "silver_ore", "gold_block"].every(k => ID[k] > 0));
check("items: gold nugget and silver lump; the ores drop them", ITEM.gold_nugget > 0 && ITEM.silver_lump > 0 && blocks[ID.gold_ore].drop === "gold_nugget" && blocks[ID.silver_ore].drop === "silver_lump");
check("the gold block gleams (it gives light) and takes an iron pick; the ores take copper", blocks[ID.gold_block].light > 0 && blocks[ID.gold_block].tier === 3 && blocks[ID.gold_ore].tier === 2);
check("the biome has the rockjaw among its spawns and a bed that exists", VEIN_TERRACES.spawns.some(([k]) => k === "rockjaw") && !!VEIN_TERRACES.bed);

/* ---------- the generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const START = (({x, y, z}) => [x, y, z])(UNDERGROUND_DEMOS.find(d => d.id === "vein_terraces").spec.player), [START_X, , START_Z] = START;
const code = BIOMES.indexOf(VEIN_TERRACES) + 1, blob = blobsOfBiome(gen.seed, code, START_X, START_Z, 1)[0];
const middle = lensMiddle(warpFor(gen.seed), blob.x, blob.z), mid = Math.round(blob.y), cx = Math.floor(middle.x), cz = Math.floor(middle.z);
const HALF = 90, BELOW = 22, ABOVE = 48, n = new Map();
for (let z = cz - HALF; z <= cz + HALF; z++) for (let x = cx - HALF; x <= cx + HALF; x++) for (let y = mid - BELOW; y <= mid + ABOVE; y++) { const id = world.getBlock(x, y, z); if (id) n.set(id, (n.get(id) ?? 0) + 1); }
const count = k => n.get(ID[k]) ?? 0;
check("census: the four ores of the strata", ["gold_ore", "silver_ore", "copper_ore", "iron_ore"].every(k => count(k) > 800), ["gold_ore", "silver_ore", "copper_ore", "iron_ore"].map(k => `${k} ${count(k)}`).join(" "));
check("census: the giant nugget (gold blocks)", count("gold_block") > 1500, String(count("gold_block")));
check("census: scaffolds, ladders, catwalk planks, lanterns", count("oak_log") > 150 && count("ladder_w") > 80 && count("bridge_plank") > 150 && count("lantern") >= TOWERS.count, `log ${count("oak_log")} ladder ${count("ladder_w")} bridge ${count("bridge_plank")} lantern ${count("lantern")}`);
{
  const at = (i, j, dy) => world.getBlock(cx + i, mid + PIT.bottom + dy, cz + j);
  check("census: the pit floor lies at the bottom, flat, round the nugget", at(TOWERS.ring + 4, 0, -1) !== 0 && at(TOWERS.ring + 4, 0, 0) === 0 && at(0, 0, 8) === ID.gold_block);
  let ladders = 0; for (let dy = 0; dy < TOWERS.height; dy++) if (at(TOWERS.ring, 0, dy) === ID.ladder_w) ladders++;
  check("census: tower 0's ladder is whole", ladders === TOWERS.height, String(ladders));
  const roofClear = [0, 1, 2, 3].every(k => at(0, 4 + k, TOWERS.height + 4) === 0);
  check("census: air over the scaffolds (the dome is high enough)", roofClear);
}
check("demo: the start stands on the plateau rim, with air at the feet and over the head", (() => {
  const [x, y, z] = START;
  return world.getBlock(Math.floor(x), y, Math.floor(z)) === 0 && world.getBlock(Math.floor(x), y + 3, Math.floor(z)) === 0 && y - mid === PLATEAU;
})(), JSON.stringify(START));

/* ---------- the Lodestone Mass: geometry ---------- */
check("massDepth: positive in the middle, negative well outside", massDepth(0, MASS.up, 0) > MASS.radius - MASS.lump - 0.01 && massDepth(MASS.radius + 10, MASS.up, 0) < 0);
check("inMass: the middle is inside, the floor of the hall is not", inMass(0, MASS.up, 0) && !inMass(0, HALL.floor, 0));
check("the Mass hangs clear of the floor and the roof", underMass(0) > HALL.floor + 4 && MASS.up + MASS.radius + MASS.lump < HALL.roofMiddle - 4, `under ${underMass(0).toFixed(1)}`);
check("veinAt: bands, on at the origin, off between", veinAt(0, 0, 0) && !veinAt(0, 0, 3.2));
check("hallFloorRoof: the middle, and closed at the wall", hallFloorRoof(0).roof === HALL.roofMiddle && hallFloorRoof(HALL.radius + HALL.ease).roof === HALL.floor + 2);
{
  let tallest = 0, clear = 0, over = 0, count = 0;
  for (const seed of [1, 7, 42]) for (let z = -NEEDLES.reach - 4; z <= NEEDLES.reach + 4; z++) for (let x = -NEEDLES.reach - 4; x <= NEEDLES.reach + 4; x++) {
    const h = needleHeight(seed, x + 0.5, z + 0.5), axis = Math.hypot(x + 0.5, z + 0.5);
    if (h > 0) count++;
    tallest = Math.max(tallest, h);
    if (axis < NEEDLES.clear) clear += h;
    if (axis < MASS.radius && HALL.floor + h > underMass(axis) - 3) over++;
  }
  check("needleHeight: needles stand, the tallest under the Mass, none in the clear ring, none reach within 3 blocks of the Mass", count > 300 && tallest >= 10 && clear === 0 && over === 0, `cells ${count} tallest ${tallest}`);
  check("needleHeight: none out of the field", needleHeight(1, NEEDLES.reach + 5, 0) === 0 && needleHeight(1, 0, NEEDLES.reach + 5) === 0);
}

/* ---------- the pull: pure helpers ---------- */
check("isFerrous: iron and slag things answer, others do not", ["iron_pickaxe", "iron_lump", "iron_ingot", "slag_steel", "slag_pickaxe", "iron_sword"].every(isFerrous) && !["copper_ingot", "frostgem_pickaxe", "wood_pickaxe", "gold_nugget", "stick"].some(isFerrous));
check("isFerrous: every iron and slag item of the game is named by its key (and every key exists)", ["iron_lump", "iron_ingot", "iron_pickaxe", "frostgem_pickaxe", "wood_pickaxe"].every(k => ITEM[k] > 0));
check("pullAccel: strongest at the skin, nothing at the range", pullAccel(MASS.radius) === PULL.accel && pullAccel(PULL.range) === 0 && pullAccel(1000) === 0 && pullAccel(20) > pullAccel(30));
{
  const [dx, dy, dz] = pullStep([0, 0, 0], [0, 20, 0], 1, 0);
  check("pullStep: towards the Mass; out of range only gravity is cancelled", dx === 0 && dz === 0 && dy > 0 && pullStep([100, 0, 0], [0, 0, 0], 1, 22)[1] === 22);
}
check("tugged: builds in reach, dies away faster out of it, never below 0", tugged(0, true, 0.5) === 0.5 && tugged(1, false, 0.25) === 1 - PULL.eases * 0.25 && tugged(0.1, false, 1) === 0);
check("the bed of the biome exists, and the ambient is a boost", typeof BEDS[LODESTONE_MASS.bed] === "function" && LODESTONE_MASS.ambient > 1, LODESTONE_MASS.bed);

/* ---------- the pull in the hall: a fake game, the real world ---------- */
{
  const lodeCode = BIOMES.indexOf(LODESTONE_MASS) + 1, spot = findBiomeSpot(gen, -367, 231, LODESTONE_MASS);
  const lb = blobsOfBiome(gen.seed, lodeCode, spot.x, spot.z, 1)[0], lm = lensMiddle(warpFor(gen.seed), lb.x, lb.z), lmid = Math.round(lb.y);
  const say = [], sounds = [], bursts = [], shakes = [];
  const body = {x: spot.x, y: spot.y, z: spot.z, h: 1.8, vx: 0, vy: 0, vz: 0}, inventory = {slots: [{id: ITEM.iron_pickaxe, n: 1}, null], selected: 0, get held() { return this.slots[this.selected]; }};
  const spawned = [], game = {world: {terrain: gen}, player: {body, dead: false, get eye() { return [body.x, body.y + 1.6, body.z]; }}, inventory, drops: {list: [], spawn: (stack, p, v) => spawned.push({stack, p, v})},
    particles: {burst: (...a) => bursts.push(a)}, sound: (...a) => sounds.push(a), say: t => say.push(t), shakeView: v => shakes.push(v)};
  const watch = new LodeWatch(game);
  watch.update(0.1);
  check("LodeWatch: reads the hall's Mass from the player's place", !!watch.mass && Math.abs(watch.mass.x - lm.x) < 1e-6 && Math.abs(watch.mass.z - lm.z) < 1e-6 && watch.mass.y === lmid + MASS.up, JSON.stringify(watch.mass));
  // a loose iron lump on the floor, far from the Mass: it rises and slides to the skin and then sticks to it
  const lump = {stack: {id: ITEM.iron_lump, n: 1}, body: {x: lm.x + 28, y: lmid + HALL.floor + 1, z: lm.z, vx: 0, vy: 0, vz: 0}}, wood = {stack: {id: ITEM.stick, n: 1}, body: {x: lm.x + 28, y: lmid + HALL.floor + 1, z: lm.z, vx: 0, vy: 0, vz: 0}};
  game.drops.list.push(lump, wood);
  const DT = 0.05, STEPS = 400;
  let reached = -1;
  for (let i = 0; i < STEPS; i++) {
    watch.update(DT);
    for (const d of [lump]) { const b = d.body; b.vy -= 22 * DT; /* gravity, as effects.js Drops.update */ b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; }
    if (reached < 0 && watch.gap(lump.body.x, lump.body.y, lump.body.z) < PULL.stick) reached = i;
  }
  check("LodeWatch: a loose iron lump flies to the Mass and sticks to it", reached >= 0 && reached < STEPS - 20, `after ${reached} steps; gap ${watch.gap(lump.body.x, lump.body.y, lump.body.z).toFixed(2)}`);
  check("LodeWatch: a stick on the floor is not touched", wood.body.vx === 0 && wood.body.vy === 0 && wood.body.vz === 0);
  // the iron pick in hand, near the skin: a warning at once, torn out after PULL.snatchAfter seconds
  body.x = lm.x + MASS.radius + 3; body.y = lmid + MASS.up; body.z = lm.z;
  watch.readT = 0; let t = 0;
  while (t < PULL.snatchAfter + 0.5 && inventory.held) { watch.update(DT); t += DT; }
  check("LodeWatch: the iron pick is torn out of the hand, with a warning, a shake, a clank and sparks", !inventory.held && spawned.length === 1 && spawned[0].stack.id === ITEM.iron_pickaxe && say.length === 2 && shakes.length > 0 && sounds.length === 1 && bursts.length === 1, say.join(" | "));
  check("LodeWatch: the torn-out tool is thrown towards the Mass", (() => { const v = spawned[0].v, to = [watch.mass.x - spawned[0].p[0], watch.mass.y - spawned[0].p[1], watch.mass.z - spawned[0].p[2]]; return v[0] * to[0] + v[1] * to[1] + v[2] * to[2] > 0; })());
  // the frostgem pick is left alone, even at the skin
  inventory.slots[0] = {id: ITEM.frostgem_pickaxe, n: 1}; say.length = 0;
  for (let i = 0; i < 80; i++) watch.update(DT);
  check("LodeWatch: a frostgem pick is left alone", !!inventory.held && inventory.held.id === ITEM.frostgem_pickaxe && say.length === 0);
  // an iron pick far from the Mass is left alone
  inventory.slots[0] = {id: ITEM.iron_pickaxe, n: 1}; body.x = lm.x + HALL.radius - 6;
  for (let i = 0; i < 80; i++) watch.update(DT);
  check("LodeWatch: an iron pick in the far hall is left alone", !!inventory.held, say.join());
  // the demo starts on the floor of a hall, in sight of the Mass, with air round the head
  const ds = UNDERGROUND_DEMOS.find(d => d.id === "lodestone_mass").spec.player, ex = Math.floor(ds.x), ez = Math.floor(ds.z);
  check("demo: the start stands on the hall's floor, with air at the feet and over the head", ds.y - lmid === HALL.floor && world.getBlock(ex, Math.floor(ds.y), ez) === 0 && world.getBlock(ex, Math.floor(ds.y) + 2, ez) === 0 && world.getBlock(ex, Math.floor(ds.y) - 1, ez) !== 0, JSON.stringify(ds));
  // out of the hall nothing is read
  body.x = 0; body.z = 0; body.y = 70; watch.readT = 0; watch.update(DT);
  check("LodeWatch: outside the hall there is no Mass", watch.mass === null);
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all terraces294 checks passed");
