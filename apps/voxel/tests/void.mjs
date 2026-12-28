// The eye far outside the world's range (a spectator flying down past the bedrock floor, up past the sky ceiling, or far out sideways) without a
// browser: the real World class and worker code run in this process (a fake Worker calls worker.js's handler). Every position-based query must
// give a defined answer (never a throw or NaN), streaming must skip what does not exist, and nothing may be allocated for y outside the world.
// Run: node tests/void.mjs     Exit code 1 when a check fails.
import {MIN_Y, MAX_Y, SY_MIN, CS, DEEP_SLAB} from "../src/game/constants.js";

const jobs = [], replies = [];
let current = null;
globalThis.self = {postMessage: data => { const w = current; if (w) replies.push(() => { w.onmessage({data}); }); }}; // a message outside a job ("started") goes nowhere
globalThis.Worker = class {
  constructor() { this.onmessage = null; this.onerror = null; }
  postMessage(m) { jobs.push(() => { current = this; self.onmessage({data: m}); }); }
  addEventListener() {}
  terminate() {}
};
await import("../src/game/worker.js");
const {World, slabsIn} = await import("../src/game/world.js");
const {SLAB} = await import("../src/game/column.js");
const {ID} = await import("../src/game/blocks.js");
const {deepFogAt, VOID_FADE, LAYERS} = await import("../src/game/deep/layers.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/** Command. Runs the world's streaming for an eye at (x, y, z) until nothing is left to do (or `steps` rounds pass). */
function settle(world, x, y, z, steps = 400) {
  for (let i = 0; i < steps; i++) {
    world.update(x, y, z);
    if (!jobs.length && !replies.length && !world.results.length) { world.update(x, y, z); if (!jobs.length) return i; }
    while (jobs.length) jobs.shift()();
    while (replies.length) replies.shift()();
  }
  return steps;
}
/** An eye this far under the floor (blocks) is out of reach of every deep slab: the vertical view, a slab of load margin and the unload gap are all shorter. */
const FLOOR_REACH = 400;
/** Query. Whether a value is a finite number. */
const finite = v => typeof v === "number" && Number.isFinite(v);

// pure helpers
check("no deep slab is wanted far under the world", slabsIn(-5000, -4000, MIN_Y, DEEP_SLAB).length === 0);
check("no deep slab is wanted above the deep band", slabsIn(100, 600000, MIN_Y, DEEP_SLAB).length === 0);
check("the slabs of a range that reaches under the floor are the bottom one", JSON.stringify(slabsIn(-1100, -1000, MIN_Y, DEEP_SLAB)) === "[0]");
const fog = y => deepFogAt(y).join();
check("the fog above the floor is the Underworld's", fog(-1000) === LAYERS[LAYERS.length - 1].fog.join());
check("the fog fades to black under the floor", deepFogAt(MIN_Y - VOID_FADE / 2).every((v, k) => Math.abs(v - LAYERS[LAYERS.length - 1].fog[k] / 2) < 1e-9) && deepFogAt(MIN_Y - VOID_FADE).every(v => v === 0));
check("the fog far under the world is black, never NaN", deepFogAt(-5e6).every(v => v === 0) && deepFogAt(5e6).every(finite));

// streaming with the eye out of range
const world = new World({seed: "penguin", workers: 2});
world.viewDistance = 2;
settle(world, 8, 80, 8);
settle(world, 8, MIN_Y + 40, 8);
check("the floor is loaded before the eye leaves the world", world.getBlock(8, MIN_Y, 8) === ID.bedrock && world.readyAt(8, MIN_Y + 40, 8));

const FAR = [MIN_Y - 6, -5000, -1e6, -5e7, MAX_Y + 6, 600000, 5e7];
for (const y of FAR) {
  let threw = null, rounds = 0;
  try { rounds = settle(world, 8, y, 8); } catch (e) { threw = e.stack.split("\n").slice(0, 4).join(" | "); }
  check(`streaming with the eye at y ${y} does not throw`, !threw, threw ?? `${rounds} rounds`);
  if (threw) continue;
  const cell = Math.floor(y), light = world.getLight(8, cell, 8), box = world.cullBox(0, 0, y, 400);
  check(`y ${y}: the block is bedrock under the floor and air above the ceiling`, world.getBlock(8, cell, 8) === (y < MIN_Y ? ID.bedrock : 0), String(world.getBlock(8, cell, 8)));
  check(`y ${y}: the light is dark under the floor and open sky above the ceiling`, y < MIN_Y ? light.sky === 0 && light.block === 0 : light.sky === 15 && light.block === 0, JSON.stringify(light));
  check(`y ${y}: the cull box is finite and holds at least one layer`, [box.x0, box.z0, box.y0, box.w, box.d, box.h].every(Number.isInteger) && box.h >= 1 && box.y0 >= SY_MIN, JSON.stringify(box));
  check(`y ${y}: readyAt and topY answer`, typeof world.readyAt(8, cell, 8) === "boolean" && finite(world.topY(8, 8)));
  const cols = [...world.columns.values()];
  check(`y ${y}: no section is stored outside the world's section range`, cols.every(c => c.secs.length <= (MAX_Y >> 4) - SY_MIN && Object.keys(c.secs).every(k => +k >= 0)));
  if (y < MIN_Y - FLOOR_REACH || y > 0) check(`y ${y}: no deep slab is loaded or asked for`, cols.every(c => c.deep.every(s => s === SLAB.NONE)), `${cols.reduce((n, c) => n + c.deep.filter(s => s !== SLAB.NONE).length, 0)} slabs`);
}

// the highlight ray: nothing to hit in the void, the floor from underneath
settle(world, 8, MIN_Y + 40, 8);
check("a ray from the void going down hits nothing", world.raycast([8.5, MIN_Y - 6.5, 8.5], [0, -1, 0], 40) === null);
const up = world.raycast([8.5, MIN_Y - 6.5, 8.5], [0, 1, 0], 40);
check("a ray from the void going up hits the bedrock floor", up !== null && up.id === ID.bedrock && up.y === MIN_Y, JSON.stringify(up));

// the eye comes back: everything loads again
settle(world, 8, 80, 8);
settle(world, 8, MIN_Y + 40, 8);
check("coming back from far under the world loads the deep band again", world.getBlock(8, MIN_Y + 40, 8) >= 0 && world.readyAt(8, MIN_Y + 40, 8));

// far out sideways (the column key reaches |cx| < 32768; past it columns share keys, which must not throw)
for (const [x, z] of [[400000, 8], [524300, 8], [-3e6, 3e6], [1e10, 8]]) {
  let threw = null;
  try { settle(world, x, 80, z, 120); world.getBlock(Math.floor(x), 70, Math.floor(z)); world.readyAt(Math.floor(x), 70, Math.floor(z)); } catch (e) { threw = e.stack.split("\n").slice(0, 4).join(" | "); }
  check(`streaming with the eye at x ${x}, z ${z} does not throw`, !threw, threw ?? "");
}

console.log(failed ? `${failed} checks FAILED` : "all checks passed");
process.exit(failed ? 1 : 0); // the fake workers keep timers alive
