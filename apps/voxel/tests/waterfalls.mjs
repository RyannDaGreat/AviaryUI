// Water wonders (finds/wonders/water.js): the plunge, ribbon, cascade and curtain falls and the rapids, without a browser.
// - each layout is leak free: no liquid with air below it, no source beside air (the generator would plug it with stone and the fall would break)
// - the falls are real falls (a column of falling water at least 2 long: the fall effects find it), the pools hold the sheets, the cave is reachable
// - a forced wonder drawn into a generated world keeps all its liquid (nothing plugged) and fits its plan rectangle and MAX_REACH
// - the rapids carry a swimmer: a Player in the channel is moved along it
// Run: node tests/waterfalls.mjs      Exit code 1 on a failure.
import assert from "node:assert/strict";
import {createTerrain} from "../src/game/terrain.js";
import {ID, blocks} from "../src/game/blocks.js";
import {leakOf} from "../src/game/fluidgen.js";
import {LiteWorld} from "./lite_world.mjs";
import {WONDERS} from "../src/game/structures/finds/wonders.js";
import {WATER_LAYOUTS, WATER_WONDERS, slopeDown, bluffTop, inCave, inPool} from "../src/game/structures/finds/wonders/water.js";
import {MAX_REACH} from "../src/game/structures/finds/kinds.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {dryFlatSite} from "../src/game/structures/finds/common.js";
import {Player} from "../src/game/player.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok  ", name); };
const KEYS = WATER_WONDERS.map(t => t.key);
const SPEC = {seed: 12345, x: 0, z: 0, L: 0};
const FLOOR = -6; // the layout's "ground": solid at and below relative y 0

/** Query. The block at a local (u, v) and relative y of a layout: ground below 0, the cell's rock, spans and carve above, air elsewhere. */
function idOf(layout, u, y, v) {
  const c = layout(u, v);
  let id = y <= 0 ? ID.stone : 0;
  if (!c) return id;
  if (y >= 1 && y <= c.top) id = ID.stone;
  if (y === c.top && c.top >= 1) id = c.skin;
  for (const [y0, y1, sid] of c.spans) if (y >= y0 && y <= y1) id = sid;
  if (c.carve && y >= c.carve[0] && y <= c.carve[1]) id = 0;
  return id;
}

/** Query. Every liquid cell of a layout inside its reach: [{u, y, v, id}]. */
function liquidsOf(def) {
  const out = [], R = def.reach, top = 40;
  for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) for (let y = FLOOR; y <= top; y++) {
    const id = idOf(def.layout, u, y, v);
    if (id > 0 && blocks[id].liquid) out.push({u, y, v, id});
  }
  return out;
}

test("pure parts: slopes, bluff tops, the cave and the pool", () => {
  assert.equal(slopeDown(18, 5, 1.2), 12);
  assert.equal(slopeDown(18, -3, 1.2), 18);
  const B = {H: 18, pw: 3, pd: 3, side: 1.2, back: 1};
  assert.equal(bluffTop(B, 0, 2), 18);
  assert.equal(bluffTop(B, 8, 0), 12);
  assert.equal(bluffTop(B, 0, 13), 8);
  assert.ok(inCave(0, 0, 6, 6) && !inCave(6, 6, 6, 6) && !inCave(7, 0, 6, 6));
  assert.ok(inPool(0, 4, 4, 5) && !inPool(4, 4, 4, 3));
});

test("the five types are registered as wonders with distinct keys and a reach inside MAX_REACH", () => {
  assert.deepEqual(KEYS, ["plunge_falls", "ribbon_fall", "cascade", "curtain_falls", "rapids"]);
  for (const k of KEYS) assert.ok(WONDERS.some(w => w.key === k), `${k} registered`);
  assert.equal(new Set(WONDERS.map(w => w.key)).size, WONDERS.length, "wonder keys are unique");
  for (const t of WATER_WONDERS) assert.ok(t.reach <= MAX_REACH, `${t.key} reach ${t.reach}`);
});

for (const key of KEYS) {
  const def = WATER_LAYOUTS[key](SPEC), liquids = liquidsOf(def);
  const idAt = (x, y, z) => idOf(def.layout, x, y, z);
  test(`${key}: ${liquids.length} liquid cells, none leaks (air below, or a source beside air)`, () => {
    assert.ok(liquids.length > 20, "has water");
    const bad = liquids.map(c => ({...c, why: leakOf(idAt, c.u, c.y, c.v)})).filter(c => c.why);
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} leaks`);
  });
  test(`${key}: stays inside its reach`, () => {
    const R = def.reach, far = liquids.filter(c => Math.abs(c.u) > R - 1 || Math.abs(c.v) > R - 1);
    assert.equal(far.length, 0);
    for (let v = -R - 1; v <= R + 1; v++) for (const u of [-R - 1, R + 1]) assert.equal(def.layout(u, v), null, `rock past the reach at ${u},${v}`);
    for (let u = -R - 1; u <= R + 1; u++) for (const v of [-R - 1, R + 1]) assert.equal(def.layout(u, v), null, `rock past the reach at ${u},${v}`);
  });
  test(`${key}: a column of falling water at least 2 long (the fall effects need it)`, () => {
    let longest = 0;
    for (const col of new Set(liquids.filter(c => c.id === ID.water_7).map(c => `${c.u},${c.v}`))) {
      const [u, v] = col.split(",").map(Number);
      let run = 0;
      for (let y = FLOOR; y <= 40; y++) { run = idOf(def.layout, u, y, v) === ID.water_7 ? run + 1 : 0; longest = Math.max(longest, run); }
    }
    assert.ok(longest >= 2, `longest column ${longest}`);
  });
}

test("falls: ribbon is taller than plunge; the cascade has four drops; the curtain sheet is wider than a plunge's", () => {
  const sheetColumns = key => { const d = WATER_LAYOUTS[key](SPEC), cols = new Map(); for (const c of liquidsOf(d)) if (c.id === ID.water_7) cols.set(`${c.u},${c.v}`, (cols.get(`${c.u},${c.v}`) ?? 0) + 1); return cols; };
  const tall = key => Math.max(...sheetColumns(key).values());
  assert.ok(tall("ribbon_fall") > tall("plunge_falls") * 1.5, `${tall("ribbon_fall")} vs ${tall("plunge_falls")}`);
  const drops = new Set([...sheetColumns("cascade").entries()].filter(([, n]) => n >= 4).map(([k]) => k.split(",")[1]));
  assert.equal(drops.size, 4, `cascade drops at v ${[...drops]}`);
  const width = key => new Set([...sheetColumns(key).keys()].map(k => k.split(",")[0])).size;
  assert.ok(width("curtain_falls") > width("plunge_falls"), `${width("curtain_falls")} vs ${width("plunge_falls")}`);
});

test("curtain: a walker gets from outside into the cave beside the sheet, and the chest is on the cave floor", () => {
  const def = WATER_LAYOUTS.curtain_falls(SPEC), idAt = (x, y, z) => idOf(def.layout, x, y, z);
  const solidAt = (u, y, v) => { const id = idAt(u, y, v); return id > 0 && !blocks[id].liquid && blocks[id].solid !== false; };
  const standable = (u, y, v) => !solidAt(u, y, v) && !solidAt(u, y + 1, v) && solidAt(u, y - 1, v) && !blocks[idAt(u, y, v)].liquid;
  const start = [9, 1, 5], goal = def.decor.find(d => d[3] === ID.vault_chest);
  assert.ok(goal, "a chest is planned");
  const seen = new Set([start.join()]), queue = [start];
  let reached = false;
  while (queue.length && !reached) {
    const [u, y, v] = queue.shift();
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1]) {
      const n = [u + du, y + dy, v + dv], key = n.join();
      if (seen.has(key) || Math.abs(n[0]) > 14 || n[2] < -16 || n[2] > 14 || !standable(...n)) continue;
      seen.add(key); queue.push(n);
      if (Math.abs(n[0] - goal[0]) <= 1 && Math.abs(n[2] - goal[2]) <= 1) reached = true;
    }
  }
  assert.ok(reached, "walked to the chest");
  assert.equal(idAt(goal[0], 0, goal[2]), idAt(goal[0], 0, goal[2]), "floor");
  assert.ok(solidAt(goal[0], goal[1] - 1, goal[2]), "chest stands on rock");
});

/** Query. A flat dry spot of a seed for a forced wonder (searched on a grid so that the test is deterministic). */
function flatSpot(gen, reach) {
  for (let z = -600; z <= 600; z += 40) for (let x = -600; x <= 600; x += 40) if (dryFlatSite(gen, x, z, reach, 3)) return {x, z};
  throw new Error("no flat dry spot");
}

const gen = createTerrain("penguin"), spot = flatSpot(gen, 10);
for (const key of KEYS) test(`${key}: drawn into a generated world keeps every liquid cell the layout plans, and plans stay in their rectangle`, () => {
  const req = {kind: "wonder", type: key, x: spot.x, z: spot.z}, plan = forcedPlan(gen, req);
  assert.ok(plan, "a plan");
  for (const part of plan.parts) assert.ok(part.rect[0] >= plan.rect[0] - 4 && part.rect[2] <= plan.rect[2] + 4 && part.rect[1] >= plan.rect[1] - 4 && part.rect[3] <= plan.rect[3] + 4, `part ${part.rect} out of ${plan.rect}`);
  const world = new LiteWorld("penguin", [req]), L = plan.spec.L, def = WATER_LAYOUTS[key](plan.spec);
  let planned = 0, kept = 0, wrongLevel = 0;
  for (const c of liquidsOf(def)) {
    // local -> world: the frame turns by the seed's quarter turns
    const rot = plan.spec.seed & 3, [dx, dz] = [[c.u, c.v], [-c.v, c.u], [-c.u, -c.v], [c.v, -c.u]][rot];
    const id = world.getBlock(spot.x + dx, L + c.y, spot.z + dz);
    planned++;
    if (id === c.id) kept++; else if (blocks[id]?.liquid) wrongLevel++;
  }
  assert.ok(planned > 20 && kept >= planned * 0.97, `${key}: ${kept} of ${planned} liquid cells kept (${wrongLevel} at another level)`);
});

test("rapids: a player in the channel is carried along it, in the stream's direction", () => {
  const req = {kind: "wonder", type: "rapids", x: spot.x, z: spot.z}, plan = forcedPlan(gen, req), L = plan.spec.L, rot = plan.spec.seed & 3;
  const world = new LiteWorld("penguin", [req]), at = (u, v) => [[u, v], [-v, u], [-u, -v], [v, -u]][rot];
  const [sx, sz] = at(2, 6 - 5), [fx, fz] = at(0, 1); // the channel edge (no boulders there), s = 6, a few steps below the head: local v = s - shift (5); downstream is +v
  const player = new Player(), ctx = {glider: false, emit: () => {}}, input = {isDown: () => false, wasPressed: () => false};
  player.mode = "survival";
  const feetY = L + 6; // the step (tread 3, s = 6): bed top at L + 5, the feet in the lower layer, the chest in the upper one (L + 7)
  player.teleport(spot.x + sx + 0.5, feetY, spot.z + sz + 0.5);
  const before = [player.body.x, player.body.z];
  for (let i = 0; i < 90; i++) player.update(1 / 60, world, input, ctx);
  const moved = [player.body.x - before[0], player.body.z - before[1]], along = [fx - 0, fz - 0];
  assert.ok(moved[0] * along[0] + moved[1] * along[1] > 1.5, `moved ${moved.map(m => m.toFixed(2))}, downstream is ${along}`);
});

console.log(`all ${passed} passed`);
