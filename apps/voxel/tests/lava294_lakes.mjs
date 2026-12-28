// Checks of the Lava Lakes (deep/biomes/lake_layout.js, lava_lakes.js, ferry.js, bestiary/underground/skate.js).
//  - the layout is a pure function: the sea, the islets, the docks, the island, the shore, the lava tubes; ferry lanes stay clear of islets; the lighthouse has a door, a stair and a hoard chest;
//  - the ferry's clock: each raft docks at its pads, the raft that arrives at a pad and the raft that leaves from it stand there together;
//  - the real generated world: obsidian island and pads over a lava sea at the layout's height, the lighthouse, the same world twice;
//  - a Ferry made against the real world with a stand-in game: rafts are made for each leg and follow the clock; the Lava Skate kind and its heat cause.
// Run: node tests/lava294_lakes.mjs     Exit code 1 when a check fails.
import {KIND, D, makeLake, layoutAt, towerCells, segmentDistance, RAFT_HALF} from "../src/game/deep/biomes/lake_layout.js";
import {LAVA_LAKES} from "../src/game/deep/biomes/lava_lakes.js";
import {FERRY, legFraction, raftAt, raftBlocks, RaftController, Ferry} from "../src/game/deep/biomes/ferry.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {warpFor, warpedOrigin} from "../src/game/deep/biomes/field.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {armorDamage} from "../src/game/armor/wear.js";
import {KINDS} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- registration ---- */
check("the biome keeps its id, its bed and the skate in its lava rows", LAVA_LAKES.id === "lava_lakes" && BIOMES.includes(LAVA_LAKES) && !!BEDS[LAVA_LAKES.bed] && LAVA_LAKES.spawns.some(r => r[0] === "lava_skate" && r[2]?.lava));
check("the skate: hostile, fireproof, swims; its hit is a heat cause", KINDS.lava_skate?.hostile && KINDS.lava_skate.fireproof && KINDS.lava_skate.swim && armorDamage({worn: {heat: 0.95, points: 0}}, 6, "lava_skate") === 1);

/* ---- the layout, a pure function ---- */
const lens = makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}), noise = {n2: (a, b) => Math.sin(a * 1.7) * Math.cos(b * 2.3)}; // a rough stand-in noise in [-1, 1]
const kinds = new Set(), cells = new Map();
for (let z = -400; z <= 400; z += 3) for (let x = -400; x <= 400; x += 3) { const c = layoutAt(lens, noise, x, z); if (c) { kinds.add(c.kind); cells.set(`${x},${z}`, c); } }
for (const k of ["shore", "lake", "isle", "dock", "centre", "gate"]) check(`layout: has ${k} columns`, kinds.has(KIND[k]));
check("layout: the same lens and cell give the same column", JSON.stringify(layoutAt(lens, noise, 37, -12)) === JSON.stringify(layoutAt(makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}), noise, 37, -12)));
check("layout: the dome is capped (a bigger lens gives the same sea)", makeLake({x: 0, z: 0, r: 640, y: -700, h: 7}).Rd === D.domeMax && makeLake({x: 0, z: 0, r: 200, y: -700, h: 7}).Rd === 0.8 * 200);
check("layout: the island holds the lighthouse at a flat dock height", layoutAt(lens, noise, 0, 0).kind === KIND.centre && layoutAt(lens, noise, 0, 0).floor === D.dockFloor);
check("layout: the sea is lava under the lava top, the shore dry", layoutAt(lens, noise, 100, 0).top === D.lavaTop && layoutAt(lens, noise, lens.Rd * 0.95, 0).floor > D.lavaTop);
check("layout: outside the dome there is nothing (no tube there)", layoutAt(lens, noise, 400, 400) === null);
check("docks: seven, the landing on the shore side and the last at the island", lens.docks.length === D.docks && lens.docks[0].r > lens.lakeR - 2 * D.dockR && lens.docks.at(-1).r < D.centreR);
check("legs: six, each between the pads that it serves, with room for a raft at both ends", lens.legs.length === D.docks - 1 && lens.legs.every(l => l.len > 4 * RAFT_HALF && Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) > 10));
check("ferry lanes: no islet within the lane's width of a leg", (() => { let bad = 0; for (const [key, c] of cells) { if (c.kind !== KIND.isle) continue; const [x, z] = key.split(",").map(Number); if (lens.legs.some(l => segmentDistance(l.a, l.b, x, z) < D.lane - 3)) bad++; } return bad === 0; })());
const tower = towerCells(lens);
check("lighthouse: a hoard chest, glowing pillars, a lantern at the tip", tower.some(c => c[3] === ID.hoard_chest) && tower.some(c => c[3] === ID.magmarock) && tower.some(c => c[3] === ID.lantern));
check("lighthouse: the door is open at the island's dock side (no brick in the doorway, bricks beside it)", (() => { const door = lens.docks.at(-1).ang + Math.PI, at = r => [Math.round(Math.cos(door) * r), Math.round(Math.sin(door) * r)]; const [dx, dz] = at(4.5); const has = (x, y, z) => tower.some(c => c[0] === x && c[1] === y && c[2] === z); return !has(dx, D.dockFloor, dz) && !has(dx, D.dockFloor + 2, dz) && has(dx, D.dockFloor + 3, dz); })());
check("lighthouse: a stair with a step at every height up to the lamp room", (() => { const heights = new Set(tower.filter(c => Math.hypot(c[0], c[2]) < D.towerR[0] && c[3] === ID.basalt_brick).map(c => c[1])); for (let y = D.dockFloor; y <= D.dockFloor + D.towerHeight - 2; y++) if (!heights.has(y)) return false; return true; })());

/* ---- the clock ---- */
const half = FERRY.dwell + FERRY.travel;
check("clock: docked at one end for the dwell, glides, docked at the other, glides back", legFraction(0, 1) === 0 && legFraction(0, FERRY.dwell + FERRY.travel / 2) > 0.4 && legFraction(0, half + 1) === 1 && legFraction(0, 2 * half - 1) > 0 && legFraction(0, 2 * half - 1) < 1 && legFraction(0, 2 * half + 1) === 0);
check("clock: the raft that arrives at a pad and the one that leaves from it are docked there together", (() => { for (let t = half; t < half + FERRY.dwell; t += 0.5) if (legFraction(0, t) !== 1 || legFraction(1, t) !== 0) return false; return true; })());
check("clock: a raft is never faster than a walk's sprint", (() => { const leg = lens.legs[0]; let top = 0; for (let t = 0; t < 2 * half; t += 0.1) { const [a, b] = [raftAt(leg, 0, t), raftAt(leg, 0, t + 0.1)]; top = Math.max(top, Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1); } return top < 9; })());
check("the raft: 25 obsidian cells, four posts, two lanterns", (() => { const b = raftBlocks({deck: ID.obsidian, post: ID.fence, lamp: ID.lantern}); return b.filter(c => c[3] === ID.obsidian).length === 25 && b.filter(c => c[3] === ID.fence).length === 4 && b.filter(c => c[3] === ID.lantern).length === 2; })());
check("the controller sets the place the clock says and stops the raft", (() => { const asm = {pos: [0, 0, 0], vel: [9, 9, 9]}, c = new RaftController({leg: {a: [0, 0], b: [10, 20]}, k: 0, y: 5}, () => (FERRY.dwell + FERRY.travel) * 1000); c.update(0.05, asm); return asm.pos[0] === 9.5 && asm.pos[1] === 5 && asm.pos[2] === 19.5 && asm.vel.every(v => v === 0); })());

/* ---- the real world ---- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), code = BIOMES.indexOf(LAVA_LAKES) + 1;
const spot = findBiomeSpot(gen, 0, 0, LAVA_LAKES);
check("Places finds a standing spot at a lake", !!spot, JSON.stringify(spot));
const blob = blobsOfBiome(gen.seed, code, spot.x, spot.z, 1)[0], [lx, lz] = warpedOrigin(warpFor(gen.seed), blob.x, blob.z), real = makeLake({x: lx, z: lz, r: blob.r, y: blob.y, h: blob.h}), mid = real.mid;
const cx = Math.floor(real.x), cz = Math.floor(real.z);
check("the island: obsidian under the lighthouse, air above the lamp room's ring", world.getBlock(cx + 10, mid + D.dockFloor - 1, cz) === ID.obsidian && world.getBlock(cx + 10, mid + D.dockFloor, cz) === 0, `${world.getBlock(cx + 10, mid + D.dockFloor - 1, cz)}`);
const [chestX, chestY, chestZ] = towerCells(real).find(c => c[3] === ID.hoard_chest);
check("the lighthouse stands: the hoard chest is in the lamp room", world.getBlock(chestX, mid + chestY, chestZ) === ID.hoard_chest);
let lava = 0, pads = 0;
for (const d of real.docks) if (d.pad && world.getBlock(Math.round(d.x), mid + D.dockFloor - 1, Math.round(d.z)) === ID.obsidian) pads++;
for (let r = real.lakeR * 0.3; r < real.lakeR; r += 6) for (let a = 0; a < 6.28; a += 0.4) if (blocks[world.getBlock(Math.round(real.x + Math.cos(a) * r), mid + D.lavaTop, Math.round(real.z + Math.sin(a) * r))].liquid === "lava") lava++;
check("the sea is lava at the layout's height, and the pads are obsidian", lava > 100 && pads === D.docks - 1, `${lava} lava samples, ${pads} pads`);
check("the world is the same when generated again", (() => { const w2 = new GenWorld(createTerrain("penguin")); for (let i = 0; i < 400; i++) { const x = cx - 50 + (i * 7) % 100, y = mid - 10 + (i * 3) % 40, z = cz - 50 + (i * 11) % 100; if (world.getBlock(x, y, z) !== w2.getBlock(x, y, z)) return false; } return true; })());

/* ---- a Ferry against the real world ---- */
const made = [], game = {world, player: {body: {x: real.x, y: mid, z: real.z}}, assemblies: {createAssembly(cells, origin, meta) { const asm = {cells, meta, dead: false, setPose(pos, quat) { this.pos = pos; this.quat = quat; }}; made.push(asm); return asm; }, remove(asm) { asm.dead = true; }}};
game.world.terrain = gen;
const unloaded = new Ferry({...game, world: {getBlock: () => -1, terrain: gen}, assemblies: {createAssembly() { throw new Error("a raft was made over unloaded ground"); }}});
unloaded.update(0.05);
check("a ferry waits for the chunks to load: no raft over unloaded ground, nothing thrown", unloaded.lakes.size === 1 && [...unloaded.lakes.values()][0].pending.length === D.docks - 1);
const ferry = new Ferry(game);
ferry.update(0.05);
check("a ferry wakes the lake near the player and makes six rafts", ferry.lakes.size === 1 && made.length === D.docks - 1 && made.every(a => a.meta.kind === "lava_raft" && a.cells.length === 31), `${ferry.lakes.size} lakes, ${made.length} rafts`);
check("each raft rides its own leg, at the deck height over the pad", made.every((a, k) => segmentDistance(real.legs[k].a, real.legs[k].b, a.pos[0] + 0.5, a.pos[2] + 0.5) < 1e-6 && a.pos[1] === mid + D.dockFloor - 1));
game.player.body.x += 2000; ferry.scanT = 0; ferry.update(0.05);
check("the rafts are removed when the player leaves", ferry.lakes.size === 0 && made.every(a => a.dead));

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Lava Lakes checks passed");
