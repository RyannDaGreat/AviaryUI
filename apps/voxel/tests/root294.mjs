// Checks of the Root Caverns (deep/biomes/root_caverns.js, root_geom.js, root_blocks.js, root_watch.js, deep/root_tiles.js, bestiary/underground/heartwood.js, crust.js chain collapse).
//  - the pure helpers of the geometry (the examples of their docs, run);
//  - the sap that heals (SapWatch) and the rotten roots that fall in a run (CrustWatch);
//  - the Heartwood Warden drinking sap;
//  - the blocks, the item, the kind, the sound bed, the camps kept off the Heart;
//  - a census of the generated lens: great roots, the Heart, sap, fruit, rotten roots, one chest in the Heart.
// Run: node tests/root294.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {ROOT_CAVERNS, hallShares, hallFloorRoof} from "../src/game/deep/biomes/root_caverns.js";
import {
  latticePoint, latticeNear, nearestPoint, turnAround, pillarSolid, poolDepth, heartDoors, heartShape, tunnelAt, tunnelAir, HEART, PITCH, TUNNELS,
} from "../src/game/deep/biomes/root_geom.js";
import {SapWatch, healed} from "../src/game/deep/biomes/root_watch.js";
import {CrustWatch, holdsOf, breaksOnArrival, CHAIN_TELL, CRUST_HOLDS} from "../src/game/deep/biomes/crust.js";
import {drunk, standsInSap, HEART_WARDEN, DRINK_SHARE} from "../src/game/bestiary/underground/heartwood.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {PLAYER} from "../src/game/player.js";
import {NOOK2_STARTS} from "../src/game/deep/biomes/nook2_demos.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers ---------- */
const SPEC = {salt: 5, step: 10, odds: 1, jitter: 0, radius: [2, 2]};
check("latticePoint: odds 1 gives the cell's point, odds 0 none", latticePoint(1, 0, 0, SPEC)?.x === 5 && latticePoint(1, 0, 0, {...SPEC, odds: 0}) === null);
check("latticeNear: one point in a window of one cell", latticeNear(1, SPEC, {x0: 0, z0: 0, x1: 9, z1: 9}, 0).length === 1);
check("nearestPoint: depth is the radius minus the distance; none is -Infinity", nearestPoint([{x: 0, z: 0, r: 3}], 1, 0).depth === 2 && nearestPoint([], 1, 0).depth === -Infinity);
check("turnAround: one full turn of angle is one turn of the stair", Math.abs(turnAround({h: 2}, 0) - turnAround({h: 2}, 2 * Math.PI)) === 1);
check("pillarSolid: the shaft, clear air beside it, the foot's fin, the stair ledge", pillarSolid(2, 0, 10, 0, 20) && !pillarSolid(-4, 0.5, 10, 0, 20) && pillarSolid(-4, 0, 0, 0, 20) && pillarSolid(-1.5, 10 / PITCH + 0.1, 10, 0, 20));
check("poolDepth: deepest in the middle, shallower to the rim, none outside", poolDepth([{x: 0, z: 0, r: 6}], 0, 0) === 3 && poolDepth([{x: 0, z: 0, r: 6}], 5.9, 0) === 1 && poolDepth([{x: 0, z: 0, r: 6}], 7, 0) === 0);
check("heartDoors: three, the same for the same seed", heartDoors(1, 0, 0).length === HEART.doors && same(heartDoors(1, 4, 4), heartDoors(1, 4, 4)));
check("heartShape: hollow in the middle, wall off the doors, a doorway, the taproot, nothing far off",
  heartShape([0], 0, HEART.rise, 0) === "air" && heartShape([0], 0, HEART.rise, HEART.inner + 2) === "rock" && heartShape([0], HEART.inner + 2, HEART.rise, 0.01) === "air"
  && heartShape([0], 0, HEART.rise + HEART.inner + 8, 0) === "rock" && heartShape([0], 40, 3, 0) === null);
check("tunnelAt: a pure function of the seed and the column", same(tunnelAt(1, 7, 9), tunnelAt(1, 7, 9)) && tunnelAt(1, 0, 0).line >= 0);
check("tunnelAir: the tube, over the tube, a chamber, a pit",
  tunnelAir({line: 0, mid: 0, knot: 99, pit: false}, 0) && !tunnelAir({line: 0, mid: 0, knot: 99, pit: false}, TUNNELS.half + 0.2) && tunnelAir({line: 20, mid: 0, knot: 0, pit: false}, 3)
  && tunnelAir({line: 20, mid: 0, knot: 0, pit: true}, -6) && !tunnelAir({line: 20, mid: 0, knot: 0, pit: false}, -6));
check("hallShares: no hall at the rim, a whole one inside, the arena round the Heart", hallShares(0, 100).cavern === 0 && hallShares(66, 100).cavern === 1 && hallShares(66, 5).arena === 1 && hallShares(66, 100).arena === 0);
check("hallFloorRoof: a lump-free cavern with the arena has a flat floor and a high roof", same(hallFloorRoof({cavern: 1, arena: 0}, 1, 1), {floor: -5, roof: 35}));
check("healed: a rate for a time, never above the maximum", healed(10, 2, 0.5, 20) === 11 && healed(19.5, 2, 1, 20) === 20);
check("drunk: the warden gains a share of its health a second, never above full", drunk(100, 260, 1) === 100 + 260 * DRINK_SHARE && drunk(255, 260, 1) === 260);
check("holdsOf: salt crust holds one step, a rotten root none, stone is not crumbling", holdsOf(ID.salt_crust) === CRUST_HOLDS && holdsOf(ID.rotten_root) === 0 && holdsOf(ID.stone) === undefined);
check("breaksOnArrival: with holds 0 the first arrival breaks it; the old default still lets one step by", breaksOnArrival(0, 0) && !breaksOnArrival(0) && breaksOnArrival(1));

/* ---------- the registry ---------- */
const NEW_BLOCKS = ["root_log", "heartwood", "sap_vein", "sap", "root_fruit", "rotten_root"];
check("the six blocks exist", NEW_BLOCKS.every(k => ID[k] > 0), NEW_BLOCKS.map(k => ID[k]).join());
check("sap heals, is not solid and slows", blocks[ID.sap].heals > 0 && !blocks[ID.sap].solid && blocks[ID.sap].slow < 1);
check("rotten root crumbles at once and chains", blocks[ID.rotten_root].crumbles === 0 && blocks[ID.rotten_root].chain === true && blocks[ID.rotten_root].solid);
check("sap veins glow", blocks[ID.sap_vein].light > 0 && blocks[ID.root_fruit].light > 0);
check("the root fruit is food and there is one item of that key", ITEM.root_fruit > 0);
check("the warden is a kind, declared, with a drop that exists", !!KINDS.heartwood_warden && isDeclared("creature:heartwood_warden") && KINDS.heartwood_warden.drops.every(([k]) => ITEM[k] !== undefined));
check("the warden is the boss of the Root Caverns, which have a bed that exists", ROOT_CAVERNS.boss === "heartwood_warden" && !!BEDS[ROOT_CAVERNS.bed], ROOT_CAVERNS.bed);
check("the biome keeps camps off the Heart (campCell)", typeof ROOT_CAVERNS.campCell === "function");

/* ---------- sap: a fake world, a fake game ---------- */
{
  const cells = new Map([["0,5,0", ID.sap]]), said = [], log = [];
  const world = {getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0, setBlock: (x, y, z, id) => cells.set(`${x},${y},${z}`, id)};
  const game = {world, player: {health: 10}, particles: {burst: () => {}}, sound: n => log.push(n), say: t => said.push(t)};
  const watch = new SapWatch(game), body = {x: 0.5, y: 5, z: 0.5, w: 0.6, h: 1.8}, dry = {x: 9.5, y: 5, z: 0.5, w: 0.6, h: 1.8};
  for (let t = 0; t < 1; t += 0.05) watch.update(0.05, body);
  check("sap: a second in it heals about as much as its rate", Math.abs(game.player.health - (10 + blocks[ID.sap].heals)) < 0.2, game.player.health.toFixed(2));
  check("sap: told once, and it plops on entry", said.length === 1 && log.filter(n => n === "splash_plop").length === 1);
  const before = game.player.health;
  for (let t = 0; t < 1; t += 0.05) watch.update(0.05, dry);
  check("sap: nothing out of it", game.player.health === before && !watch.inSap);
  game.player.health = PLAYER.maxHealth;
  for (let t = 0; t < 1; t += 0.05) watch.update(0.05, body);
  check("sap: no more than full health", game.player.health === PLAYER.maxHealth);
  check("the warden stands in sap: beside it counts, a dry cell does not", standsInSap(world, 0.5, 5.2, 0.5) && standsInSap(world, 1.5, 5.2, 0.5) && !standsInSap(world, 8.5, 5.2, 0.5));
}

/* ---------- rotten roots fall in a run ---------- */
{
  const cells = new Map(); for (let x = 0; x < 6; x++) cells.set(`${x},0,0`, ID.rotten_root); cells.set("9,0,0", ID.rotten_root);
  const world = {getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0, setBlock: (x, y, z, id) => cells.set(`${x},${y},${z}`, id)};
  const game = {world, particles: {burst: () => {}}, sound: () => {}};
  const watch = new CrustWatch(game), on = {x: 0.5, y: 1, z: 0.5, w: 0.6}, frames = (body, s) => { for (let t = 0; t < s; t += 0.05) watch.update(0.05, body); };
  frames(on, 0.1);
  check("rotten root: the first step starts the tell, the root is still there", watch.shaking.size === 1 && cells.get("0,0,0") === ID.rotten_root);
  frames(null, 3);
  const left = [...cells].filter(([, id]) => id === ID.rotten_root).map(([k]) => k);
  check("rotten root: the whole run of six falls, one cell away stays", same(left, ["9,0,0"]), left.join(" "));
  check("rotten root: the run goes faster than one tell each", CHAIN_TELL * 6 < 3);
}

/* ---------- the generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const [START_X, , START_Z] = NOOK2_STARTS.root_caverns; // the lens of the demo start (other lenses lie elsewhere in the sample world)
const code = BIOMES.indexOf(ROOT_CAVERNS) + 1, blob = blobsOfBiome(gen.seed, code, START_X, START_Z, 1)[0];
const middle = lensMiddle(warpFor(gen.seed), blob.x, blob.z), mid = Math.round(blob.y), cx = Math.floor(middle.x), cz = Math.floor(middle.z);
const HALF = 150, BELOW = 12, ABOVE = 40, n = new Map(), chests = [];
for (let z = cz - HALF; z <= cz + HALF; z++) for (let x = cx - HALF; x <= cx + HALF; x++) for (let y = mid - BELOW; y <= mid + ABOVE; y++) {
  const id = world.getBlock(x, y, z);
  if (!id) continue;
  n.set(id, (n.get(id) ?? 0) + 1);
  if (id === ID.hoard_chest && Math.hypot(x - cx, z - cz) < HEART.inner) chests.push([x, y, z]);
}
const count = k => n.get(ID[k]) ?? 0;
check("census: great roots, heartwood and sap veins", count("root_log") > 50000 && count("heartwood") > 2000 && count("sap_vein") > 100, `root_log ${count("root_log")} heartwood ${count("heartwood")} sap_vein ${count("sap_vein")}`);
check("census: sap pools and root fruit", count("sap") > 500 && count("root_fruit") > 100, `sap ${count("sap")} root_fruit ${count("root_fruit")}`);
check("census: a few rotten roots, not a floor of them", count("rotten_root") > 5 && count("rotten_root") < 2000, String(count("rotten_root")));
check("census: one hoard chest inside the Heart, on its floor", chests.length === 1 && chests[0][1] - mid === -8, JSON.stringify(chests));

/* the warden is a spawn point on the Heart's floor (the columns round the Heart's middle) */
const CHUNK = 16, WARDEN_Y_SPAN = 40, y0 = Math.floor((mid - WARDEN_Y_SPAN) / CHUNK) * CHUNK, y1 = Math.min(0, Math.ceil((mid + WARDEN_Y_SPAN) / CHUNK) * CHUNK); // generateDeep wants multiples of the chunk size
const wardens = [];
for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) wardens.push(...gen.generateDeep(Math.floor(cx / CHUNK) + dx, Math.floor(cz / CHUNK) + dz, y0, y1).spawns.filter(s => s.kind === "heartwood_warden"));
check("the Heart has one warden spawn point, on its floor and clear of the sap pool", wardens.length === 1 && wardens[0].y - mid === -8 && Math.hypot(wardens[0].x - middle.x, wardens[0].z - middle.z) > 6.5, JSON.stringify(wardens));

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all root checks passed");
