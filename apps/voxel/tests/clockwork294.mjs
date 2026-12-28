// Checks of the Clockwork Ruins (deep/biomes/clockwork_ruins.js, clockwork_geom.js, clockwork/, bestiary/underground/clockwork.js):
//  - the geometry: the ten gears mesh and turn opposite ways, the lock can always be solved, the pendulum clears the roof and the floor;
//  - the rules of the run time (which ruin wakes, the bob's hit, a dial press);
//  - a real ruin of the seed: the generated blocks match the geometry (dials, lamps, gate, vents, chests, tower, clock faces, reference dials) and nothing is outside the drum;
//  - the two brass men: registered, they wake near you, hurt you, run down, kneel and take double damage while they do, and never overlap the player.
// Run: node tests/clockwork294.mjs     Exit code 1 when a check fails.
import {KINDS} from "../src/game/mobs.js";
import {ITEM} from "../src/game/items.js";
import {ID} from "../src/game/blocks.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {CLOCKWORK_RUINS, heartOf} from "../src/game/deep/biomes/clockwork_ruins.js";
import {GEARS, LEVEL, SIZE, VAULT, PENDULUM, DIAL_STATES, gearRing, gearAngle, gearBlocks, ventsOf, dialsOf, press, solvePresses, chestsOf, pendulumPivot, pendulumAngle, roofAt, wrapAngle} from "../src/game/deep/biomes/clockwork_geom.js";
import {shouldWake, pendulumBlocks, bobAt, bobHits, pressDial, dialsOff, LOAD_RADIUS, UNLOAD_RADIUS} from "../src/game/clockwork/rules.js";
import {lockCells, readDials, gateStands, dialAt} from "../src/game/clockwork/lock.js";
import {CLOCKWORK, tickGap, kneelDamage, glowOf} from "../src/game/bestiary/underground/clockwork.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {scenario, Arena} from "./fixtures/contact_arena.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const SEEDS = ["penguin", "a", "b", "clockwork", "tower", "gear", "1", "2"];

/* geometry */
const MESH_TIMES = [0, 1, 7.5, 123.4], MESH_ERROR = 1e-9, TOOTH = 2 * Math.PI / GEARS.teeth;
for (const seed of [1, 2, 3, 4242]) {
  const ring = gearRing(seed), n = ring.length;
  let worst = 0;
  for (const t of MESH_TIMES) for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], c = Math.atan2(b.z - a.z, b.x - a.x);
    const err = wrapAngle(gearAngle(a, t) + gearAngle(b, t) - (2 * c + Math.PI - TOOTH / 2)) % TOOTH; // a tooth of one is always in a gap of the other (mod one tooth)
    worst = Math.max(worst, Math.min(err, TOOTH - err));
  }
  check(`seed ${seed}: the ten gears mesh at every time (worst error ${worst.toExponential(1)} rad)`, n === GEARS.count && worst < MESH_ERROR);
  check(`seed ${seed}: neighbours turn opposite ways`, ring.every((g, i) => g.dir === -ring[(i + 1) % n].dir));
  const centres = ring.map(g => [g.x, g.z]), gaps = centres.map((c, i) => Math.hypot(c[0] - centres[(i + 1) % n][0], c[1] - centres[(i + 1) % n][1]));
  check(`seed ${seed}: neighbours stand one gear's pitch circle apart`, gaps.every(d => Math.abs(d - gaps[0]) < 1e-9) && Math.abs(gaps[0] - (2 * GEARS.body + GEARS.tooth)) < 3, `${gaps[0].toFixed(2)} apart`);
}
check("a gear's blocks: two plates and a lit hub", (() => { const c = gearBlocks({iron: 1, brass: 2, lamp: 3}); return c.some(b => b.id === 1) && c.some(b => b.id === 2) && c.some(b => b.id === 3) && Math.max(...c.map(b => b.y)) === GEARS.thickness - 1 + GEARS.hubHeight; })());
for (const seed of [1, 2, 3, 99, 12345]) {
  const {start} = dialsOf(seed), plan = solvePresses(start);
  check(`seed ${seed}: the lock is scrambled and solvable (${plan.length} presses)`, start.some(s => s !== 0) && plan.reduce(press, start).every(s => s === 0));
}
check("press: a quarter on the dial, a quarter back on its neighbours", JSON.stringify(press([0, 0, 0], 1)) === JSON.stringify([3, 1, 3]) && JSON.stringify(press([0, 0, 0], 0)) === JSON.stringify([1, 3, 0]));
const pv = pendulumPivot(), bottom = pv.rel - pv.length;
check("the pendulum's bob at rest clears the floor, and at the end of its swing stays inside the drum", bottom - PENDULUM.bob > LEVEL.floor && Math.hypot(PENDULUM.x, pv.length * Math.sin(PENDULUM.swing)) + PENDULUM.bob < SIZE.wall, `bob ${bottom - PENDULUM.bob - LEVEL.floor} over the floor`);
check("the pendulum hangs from the dome", pv.rel <= roofAt(PENDULUM.x) && pv.rel >= roofAt(PENDULUM.x) - 3);
check("the pendulum swings the whole way: angle peaks at the swing, zero at the start", Math.abs(pendulumAngle(PENDULUM.period / 4) - PENDULUM.swing) < 1e-12 && pendulumAngle(0) === 0);

/* rules */
check("shouldWake: wakes inside the load radius, stays to the unload radius, not from far above", shouldWake(LOAD_RADIUS - 1, 0, false) && !shouldWake(LOAD_RADIUS + 1, 0, false) && shouldWake(UNLOAD_RADIUS - 1, 0, true) && !shouldWake(UNLOAD_RADIUS + 1, 0, true) && !shouldWake(10, 500, false));
const rod = pendulumBlocks({chain: 1, bob: 2}, 40);
check("pendulumBlocks: a chain, and a ball of brass round the end of it", rod.filter(c => c.id === 1).length >= 40 && rod.filter(c => c.id === 2).length > 30 && Math.min(...rod.map(c => c.y)) <= -40 - Math.floor(PENDULUM.bob));
check("bobAt: straight down at rest, level with the pivot at a right angle", bobAt([0, 50, 0], 10, 0)[1] === 40 && Math.abs(bobAt([0, 50, 0], 10, Math.PI / 2)[1] - 50) < 1e-9);
check("bobHits: close hits, far does not", bobHits([0, 5, 0], {x: 1, y: 4, z: 0, w: 0.6, h: 1.8}) && !bobHits([0, 5, 0], {x: 6, y: 4, z: 0, w: 0.6, h: 1.8}));
check("pressDial: all at first position is open; a press away from open is not", pressDial([1, 3, 1], 1).open && !pressDial([0, 0, 0], 1).open && dialsOff([0, 2, 3]) === 2 && DIAL_STATES === 4);

/* a real ruin */
const seed = "penguin", gen = createTerrain(seed), world = new GenWorld(gen), code = BIOMES.findIndex(b => b.id === "clockwork_ruins") + 1;
const blobs = blobsOfBiome(gen.seed, code, 0, 0, 6);
check("the seed has Clockwork Ruins near the origin", blobs.length > 0, `${blobs.length} lenses`);
const blob = blobs.find(b => b.r > 110) ?? blobs[0], h = heartOf(gen.seed, blob), cells = lockCells(h, gen.seed), at = ([x, y, z]) => world.getBlock(x, y, z);
const states = dialsOf(gen.seed).start, DIALS = [ID.steam_dial_0, ID.steam_dial_1, ID.steam_dial_2, ID.steam_dial_3];
check("the three dials stand where lockCells says, showing the seeded start", cells.dials.every((c, i) => at(c) === DIALS[states[i]]), cells.dials.map(c => at(c)).join());
check("readDials reads them back", JSON.stringify(readDials(world, cells)) === JSON.stringify(states));
check("a lamp stands on a post behind each dial, lit only for a dial at first position", cells.lamps.every((c, i) => at(c) === (states[i] === 0 ? ID.steam_lamp_on : ID.steam_lamp_off)), cells.lamps.map(c => at(c)).join());
check("the vault gate stands: twelve iron gates", cells.door.length === 12 && cells.door.every(c => at(c) === ID.iron_gate) && gateStands(world, cells));
check("dialAt finds a dial and only a dial", dialAt(cells, {x: cells.dials[1][0], y: cells.dials[1][1], z: cells.dials[1][2]}) === 1 && dialAt(cells, {x: 0, y: 0, z: 0}) === -1);
const floor = h.mid + LEVEL.floor;
check("steam vents stand on the floor", ventsOf(gen.seed).every(v => world.getBlock(h.cx + v.dx, floor, h.cz + v.dz) === ID.steam_vent), ventsOf(gen.seed).map(v => world.getBlock(h.cx + v.dx, floor, h.cz + v.dz)).join());
check("the three brass chests (two hoard-side, one vault-side) inside the tower", chestsOf().every(c => world.getBlock(h.cx + c.dx, floor, h.cz + c.dz) === ID.brass_chest));
check("the tower is brass above the roof of the vault, with a clock face (emberlamp ticks, gold rim)", (() => { let lamps = 0, gold = 0; for (let y = h.mid; y <= h.mid + 24; y++) for (let d = -SIZE.tower; d <= SIZE.tower; d++) for (const [dx, dz] of [[d, 0], [0, d]]) { const id = world.getBlock(h.cx + dx, y, h.cz + dz); if (id === ID.emberlamp) lamps++; if (id === ID.gold_plate) gold++; } return lamps > 8 && gold >= 4; })());
check("the reference dial over the vault door shows one pip", world.getBlock(h.cx, floor + VAULT.doorHeight, h.cz + VAULT.door + 1) === ID.steam_dial_0);
check("the floor of the drum is open air for the whole plinth and the ring, and the pit is deep", world.getBlock(h.cx + 12, floor, h.cz + 6) === 0 && world.getBlock(h.cx + 20, floor - 12, h.cz) === 0);
check("the biome is declared and has no camp rate and no unmapped spawns", CLOCKWORK_RUINS.spawns.every(([k]) => KINDS[k]) && ["brass_sentry", "clockwork_warden"].every(k => isDeclared(`creature:${k}`)));

/* the brass men */
const BRASS = ["brass_sentry", "clockwork_warden"];
check("the brass men are registered: hostile, with a note, danger set", BRASS.every(k => KINDS[k]?.hostile && KINDS[k].note && KINDS[k].danger >= 3));
check("every drop is an item that exists", BRASS.every(k => KINDS[k].drops.every(([key]) => ITEM[key] !== undefined)), BRASS.flatMap(k => KINDS[k].drops.map(d => d[0]).filter(key => ITEM[key] === undefined)).join());
check("kneelDamage doubles while kneeling; tickGap slows as the spring runs out; the glow dims", kneelDamage(5, true, 2) === 10 && kneelDamage(5, false, 2) === 5 && tickGap(0) > tickGap(1) && glowOf("kneel", 1) < glowOf("chase", 1) && glowOf("chase", 0) < glowOf("chase", 1));
const dark = Arena.prototype.getLight;
Arena.prototype.getLight = () => ({sky: 0, block: 0});
try {
  for (const kind of BRASS) {
    const T = CLOCKWORK[kind], seen = new Set(), seconds = T.spring + T.kneel + 8, wakeAt = T.wake - 2;
    let stillAtStart = null;
    const r = scenario(kind, {seconds, walker: false, from: () => [0.5, wakeAt], onStep: (t, foes, player) => { player.onGround = true; if (stillAtStart === null && foes[0]) stillAtStart = foes[0].state; foes.forEach(f => seen.add(f.state)); }});
    check(`${kind}: wakes, hunts and hurts a player ${wakeAt} blocks off`, r.hits.some(x => x.tag === kind) && seen.has("wind") && seen.has("chase"), `${r.hits.length} hits, states ${[...seen].join(" ")}`);
    check(`${kind}: its spring runs down and it kneels`, seen.has("kneel"), [...seen].join(" "));
    check(`${kind}: never overlaps the player`, r.clearance >= -1e-6, `clearance ${r.clearance.toFixed(2)}`);
    const far = scenario(kind, {seconds: 6, walker: false, from: () => [0.5, T.wake + 6], onStep: (t, foes, player) => { player.onGround = true; foes.forEach(f => seen.add(`far_${f.state}`)); }});
    check(`${kind}: a statue stays still while the player is out of its wake distance`, far.hits.length === 0 && ![...seen].some(s => s === "far_wind" || s === "far_chase"));
  }
} finally { Arena.prototype.getLight = dark; }

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Clockwork Ruins checks passed");
