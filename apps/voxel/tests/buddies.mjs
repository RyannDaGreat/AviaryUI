// Buddyball checks that need no browser (agents/plans/buddyballs.md): catch rules, the gym plan and mazes, every gym walkable from its
// door to its gate, the painter's edits for land not loaded yet, the gym regions and atlas rows, and the creature fields a Buddy uses.
// Usage: node apps/voxel/tests/buddies.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {ID, blocks} from "../src/game/blocks.js";
import {Mobs} from "../src/game/mobs.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {catchChance, levelOf, xpFor, buddyMaxHealth, tackleDamage} from "../src/game/buddies/rules.js";
import {ringFor, phaseOf} from "../src/game/buddies/battle.js";
import {PLAN, GATE_CELLS, maze, mazePlan, rng, painter, buildGym, onGym, crest} from "../src/game/buddies/gyms/kit.js";
import {plateUp, plateRows} from "../src/game/buddies/gyms/forge.js";
import {GYMS} from "../src/game/buddies/gyms/index.js";
import {GYM_SITES, median} from "../src/game/buddies/gyms/sites.js";
import {GYM_ROWS, GYM_PLACES} from "../src/game/buddies/gyms/atlas.js";
import {REGIONS, layoutProblems} from "../src/game/universe/regions.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

// ---------- catch rules ----------
const full = catchChance({health: 10, maxHealth: 10, base: 0.6, bonus: 1}), weak = catchChance({health: 2, maxHealth: 10, base: 0.6, bonus: 1});
check("a weakened creature is easier to catch", weak > full, `${full.toFixed(3)} -> ${weak.toFixed(3)}`);
check("a better ball catches better", catchChance({health: 5, maxHealth: 10, base: 0.6, bonus: 2.2}) > catchChance({health: 5, maxHealth: 10, base: 0.6, bonus: 1}));
check("a rarer kind is harder to catch", catchChance({health: 5, maxHealth: 10, base: 0.36, bonus: 1}) < catchChance({health: 5, maxHealth: 10, base: 0.6, bonus: 1}));
check("a boss is caught only when weak", catchChance({health: 50, maxHealth: 100, base: 0, boss: true, bonus: 3.5}) === 0 && catchChance({health: 10, maxHealth: 100, base: 0, boss: true, bonus: 3.5}) > 0);
check("chance stays within 0..1", [0, 1, 5, 10].every(h => { const c = catchChance({health: h, maxHealth: 10, base: 0.6, bonus: 3.5}); return c >= 0 && c <= 1; }));
check("levels and experience agree", [1, 2, 5, 13].every(l => levelOf(xpFor(l)) === l && levelOf(xpFor(l + 1) - 1) === l));
check("a higher level is tougher and hits harder", buddyMaxHealth(8, 10) > buddyMaxHealth(8, 1) && tackleDamage(8, 10) > tackleDamage(8, 1));

// ---------- battles ----------
const ring = ringFor({x: 0, z: 0}, {x: 6, z: 0});
check("the battle ring holds both", Math.hypot(ring.x, ring.z) <= ring.r && Math.hypot(ring.x - 6, ring.z) <= ring.r, JSON.stringify(ring));
check("boss phases at two thirds and one third", JSON.stringify([1, 0.6, 0.3].map(phaseOf)) === "[0,1,2]");

// ---------- mazes ----------
const reachable = (m, cols, rows) => { // cells reached from the bottom middle through open walls
  const seen = new Set(["0," + Math.floor(cols / 2)]), todo = [[Math.floor(cols / 2), 0]];
  while (todo.length) {
    const [c, r] = todo.pop();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [c + dc, r + dr];
      if (n[0] < 0 || n[1] < 0 || n[0] >= cols || n[1] >= rows || seen.has(n[1] + "," + n[0])) continue;
      const key = [[c, r], n].map(x => x.join()).sort().join("|");
      if (m.open.has(key)) { seen.add(n[1] + "," + n[0]); todo.push(n); }
    }
  }
  return seen.size;
};
const m = maze(7, 6, rng(5));
check("a maze reaches every cell", reachable(m, 7, 6) === 42, `${reachable(m, 7, 6)} of 42`);
check("a maze path runs from the bottom middle to the top row", m.path[0].join() === "3,0" && m.path.at(-1)[1] === 5);
const plan = mazePlan(1181, [0.3, 0.7]);
check("a gym maze plan fits inside the gym, with its clearings on the path", plan.x0 >= -PLAN.half && plan.z0 >= PLAN.routeStart && plan.rooms.length === 2, JSON.stringify({x0: plan.x0, z0: plan.z0, cols: plan.cols, rows: plan.rows}));

// ---------- the forge's plates ----------
const rows = plateRows();
check("forge plates: the two groups move out of step", [0, 1, 2, 3, 4].some(t => plateUp(0, t) !== plateUp(1, t)), JSON.stringify([0, 1, 2, 3, 4].map(t => [plateUp(0, t), plateUp(1, t)])));
check("forge plates: every row is up some of the time", rows.every(r => [0, 1, 2, 3, 4].some(t => plateUp(r.group, t))));

// ---------- the painter on land not loaded yet ----------
/** A stand-in world over flat land at height `ground` (terrain.surfaceY): columns with cx < 0 have not loaded (setBlock and getBlock give -1 there, as world.js does). */
const fakeWorld = (ground = 9) => {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  return {edits: new Map(), cells, terrain: {surfaceY: () => ground}, column: cx => (cx < 0 ? null : {ready: true}),
    getBlock: (x, y, z) => (x < 0 ? -1 : cells.get(key(x, y, z)) ?? 0),
    setBlock: (x, y, z, id) => { if (x < 0) return -1; const old = cells.get(key(x, y, z)) ?? 0; cells.set(key(x, y, z), id); return old; }};
};
{
  const w = fakeWorld(), p = painter(w, {x: 0, y: 10, z: 0});
  p.set(3, 0, 0, ID.stone); p.set(-3, 0, 0, ID.glass);
  check("painter: loaded land takes the block at once", w.cells.get("3,10,0") === ID.stone);
  check("painter: land not loaded keeps it in the edits", [...w.edits.values()].some(e => [...e.values()].includes(ID.glass)) && p.get(-3, 0, 0) === ID.glass);
}

// ---------- every gym: built once, walkable from the door to its gate ----------
/** Query. Whether a walker (2 blocks tall) gets from inside the door to the cells in front of the gate, with the gate shut. */
function walkable(p) {
  const open = (x, z) => [0, 1].every(y => { const id = p.get(x, y, z); return id === 0 || !blocks[id].solid; });
  const start = [0, PLAN.front + 1], seen = new Set([start.join()]), todo = [start];
  while (todo.length) {
    const [x, z] = todo.pop();
    if (z === PLAN.gate - 1 && Math.abs(x) <= 1) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [x + dx, z + dz];
      if (Math.abs(n[0]) >= PLAN.half || n[1] <= PLAN.front || n[1] >= PLAN.gate || seen.has(n.join()) || !open(...n)) continue;
      seen.add(n.join()); todo.push(n);
    }
  }
  return false;
}
for (const [key, gym] of Object.entries(GYMS)) {
  const w = fakeWorld(63), o = {x: 200, y: 64, z: 0}, g = {world: w}; // flat land one block under the floor
  const p = buildGym(g, o, gym);
  const writes = w.cells.size;
  buildGym(g, o, gym);
  check(`${key}: a second visit builds nothing`, w.cells.size === writes);
  check(`${key}: the gate is shut`, GATE_CELLS.every(c => p.get(...c) !== 0));
  check(`${key}: the route leads from the door to the gate`, walkable(p));
  check(`${key}: a Buddy Box in the hall`, [...w.cells.values()].includes(ID.buddy_box));
  const backWall = p.get(0, 3, PLAN.arenaEnd - 1), crestMiddle = [6, 7, 8, 9, 10].map(y => p.get(0, y, PLAN.arenaEnd - 1));
  check(`${key}: a crest over the dais, out from the back wall`, backWall === 0 && crestMiddle.some(b => b !== 0), crestMiddle);
}

{
  const p = painter(fakeWorld(), {x: 0, y: 10, z: 0});
  let threw = "";
  try { crest(p, ["ab", "a"], {a: 1, b: 2}); } catch (e) { threw = e.message; }
  check("a crest with rows of two widths is refused", threw.includes("row 1"), threw);
  threw = "";
  try { crest(p, ["ax"], {a: 1}); } catch (e) { threw = e.message; }
  check("a crest letter without a block is refused", threw.includes('"x"'), threw);
}

// ---------- the gyms in the universe ----------
check("the gym regions overlap nothing", layoutProblems(REGIONS).length === 0, layoutProblems(REGIONS).join("; "));
check("one site per gym", GYM_SITES.length === Object.keys(GYMS).length && GYM_SITES.every(s => GYMS[s.gym]));
check("an atlas row per gym, starting in the yard", GYM_ROWS.length === GYM_PLACES.length && GYM_ROWS.every(r => {
  const s = GYM_SITES.find(x => x.gym === r.id); return onGym(s, r.start[0], r.start[2]) && r.start[2] > s.z;
}));
check("the floor height ignores one tree", median([64, 64, 71, 63, 64, 65, 64]) === 64);

// ---------- creature fields ----------
const flat = {minY: -64, seed: "penguin", terrain: {}, getBlock: (x, y) => (y < 0 ? ID.stone : 0), getLight: () => ({sky: 15, block: 0}), topY: () => -1, column: () => null, raycast: () => null};
const mobs = new Mobs(new THREE.Scene(), flat, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}});
const frog = mobs.spawn("puddlehop", 0, 0, 0);
check("every creature carries the Buddy fields from the start (one shape)", ["buddy", "owner", "trainer", "buddyTarget", "foe", "foeTime", "rage", "stuck", "boss", "mat", "watching", "rematch", "cheer", "calm"].every(k => k in frog));

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all Buddyball checks pass");
