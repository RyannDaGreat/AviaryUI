// Sectioned world checks without a browser: the real World class and the real worker code, run in this process (a fake Worker
// calls worker.js's handler). Covers section storage, the deep band streaming, edits below y = 0, slab drop and reload, mesh
// windows, and that the light of a mesh window equals the light of the whole column.
// Run: node tests/sections.mjs     Exit code 1 when a check fails.
import {CS, MIN_Y, DEEP_SLAB, SY_MIN, colIndex} from "../src/game/constants.js";

const jobs = [], replies = [];
let current = null;
globalThis.self = {postMessage: data => { const w = current; if (w) replies.push(() => { w.onmessage({data}); }); }}; // no worker yet: the "started" message a worker sends as its module loads
globalThis.Worker = class {
  constructor() { this.onmessage = null; this.onerror = null; }
  addEventListener() {} // health.js watchWorker listens; the fake never fails
  postMessage(m) { jobs.push(() => { current = this; self.onmessage({data: m}); }); }
  terminate() {}
};
await import("../src/game/worker.js");
const {World, sectionRuns, slabsIn, sitesIn} = await import("../src/game/world.js");
const {Column, sectionize, uniformSection, isShared, idsOf, SLAB} = await import("../src/game/column.js");
const {computeLight, RW, RSY} = await import("../src/game/light.js");
const {createTerrain} = await import("../src/game/terrain.js");
const {ID} = await import("../src/game/blocks.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/** Command. Runs the world's streaming until nothing is left to do (or `steps` rounds pass). */
function settle(world, x, y, z, steps = 400) {
  for (let i = 0; i < steps; i++) {
    world.update(x, y, z);
    if (!jobs.length && !replies.length && !world.results.length) { world.update(x, y, z); if (!jobs.length) return i; }
    while (jobs.length) jobs.shift()();
    while (replies.length) replies.shift()();
  }
  return steps;
}

// pure helpers
check("sectionRuns splits runs", JSON.stringify(sectionRuns([0, 1, 2, 5, 6], 2)) === "[[0,1],[2,2],[5,6]]");
check("slabsIn finds the slabs of a range", JSON.stringify(slabsIn(-70, -1, MIN_Y, DEEP_SLAB)) === "[14,15]");
check("sitesIn keeps sites in a y range", Array.from(sitesIn(Float32Array.from([1, 0.5, 3, 0.5, 6, 1, 0.5, 20, 0.5, 6]), 16, 32)).join() === "1,0.5,20,0.5,6");
check("sectionize drops air, keeps uniform ids", JSON.stringify(sectionize(new Uint16Array(2 * 4096).fill(5, 0, 4096), 0)) === "[[0,5]]");
{
  const c = new Column(0, 0);
  c.ready = true;
  c.putSections([[0, ID.stone]]);
  check("a uniform section is shared", isShared(c.secs[0 - SY_MIN]) && c.get(3, 5, 3) === ID.stone);
  c.set(3, 5, 3, 0);
  check("writing copies a shared section", !isShared(c.secs[0 - SY_MIN]) && c.get(3, 5, 3) === 0 && uniformSection(ID.stone)[colIndex(3, 5, 3)] === ID.stone);
  c.set(1, 40, 1, ID.stone);
  check("a write into air makes a section and raises the top", c.top === 40 && c.get(1, 40, 1) === ID.stone);
}

// streaming
const world = new World({seed: "penguin", workers: 2});
world.viewDistance = 2;
let t0 = performance.now();
settle(world, 8, 80, 8);
const genMs = performance.now() - t0;
const col = world.column(0, 0), terrain = createTerrain("penguin"), flat = terrain.generateColumn(0, 0, []).blocks;
let same = true;
for (let y = 0; y < flat.length / 256 && same; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) if (world.getBlock(x, y, z) !== flat[colIndex(x, y, z)]) { same = false; break; }
check("surface band equals the generator's column", same);
check("columns in view are meshed", col.meshed && col.meshSecs.size > 0, `${col.meshSecs.size} sections, ${genMs.toFixed(0)} ms to settle`);
const deepAtSurface = [...world.columns.values()].reduce((n, c) => n + c.deep.filter(s => s === SLAB.READY).length, 0);
check("near the surface only the top deep slabs load", deepAtSurface > 0 && [...world.columns.values()].every(c => c.deep.slice(0, 10).every(s => s === SLAB.NONE)), `${deepAtSurface} slabs`);
check("an unloaded deep cell reads -1", world.getBlock(8, -900, 8) === -1);
check("under the floor is bedrock", world.getBlock(8, MIN_Y - 1, 8) === ID.bedrock);

// down to the deep band
t0 = performance.now();
settle(world, 8, -500, 8);
check("deep slabs load around a deep eye", world.column(0, 0).hasY(-500) && world.getBlock(8, -500, 8) >= 0, `${(performance.now() - t0).toFixed(0)} ms`);
check("slabs far above the deep eye are dropped", !world.column(0, 0).hasY(-10));
check("the eye's place is ready", world.readyAt(8, -500, 8));
const old = world.setBlock(5, -500, 6, ID.glass);
check("an edit below y = 0 is recorded with a negative index", old >= 0 && world.edits.get(0).get(colIndex(5, -500, 6)) === ID.glass && colIndex(5, -500, 6) < 0);
settle(world, 8, 80, 8);
check("the slab with the edit was dropped when the eye left", !world.column(0, 0).hasY(-500));
settle(world, 8, -500, 8);
check("the edit comes back with the slab", world.getBlock(5, -500, 6) === ID.glass);

// the light of a mesh window equals the light of the whole column (the margin and the light falling in from above make it exact)
{
  const w2 = new World({seed: "penguin", workers: 1});
  w2.viewDistance = 1;
  settle(w2, 8, 70, 8);
  const c = w2.column(0, 0);
  // whole-column light: the 3 x 3 surface bands from y = 0 to the top, open sky above
  const top = Math.max(...[-1, 0, 1].flatMap(dz => [-1, 0, 1].map(dx => w2.column(dx, dz).top))) + 2, h = Math.ceil(top / CS) * CS + CS;
  const region = new Uint16Array(RSY * h);
  let regionTop = 0;
  for (let dz = 0; dz < 3; dz++) for (let dx = 0; dx < 3; dx++) {
    const n = w2.column(dx - 1, dz - 1);
    for (let y = 0; y < h; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const id = n.get(x, y, z);
      region[(y * RW + dz * CS + z) * RW + dx * CS + x] = id;
      if (id) regionTop = Math.max(regionTop, y);
    }
  }
  const whole = computeLight(region, h, null, regionTop);
  let diff = 0, cells = 0;
  for (const [sy] of c.meshSecs) {
    const l = c.light[sy - SY_MIN];
    if (!l || sy < 1) continue; // section 0 sees the deep band under it, which the whole-column region leaves out
    for (let i = 0; i < 4096; i++) {
      const y = sy * CS + (i >> 8), z = (i >> 4) & 15, x = i & 15, j = (y * RW + CS + z) * RW + CS + x;
      if ((l[i] >> 12) !== whole.sky[j] || (l[i] & 0xfff) !== whole.blk[j]) diff++; // sky << 12 | red, green, blue (mesher.js packCentreLight)
      cells++;
    }
  }
  check("window light equals whole-column light", diff === 0 && cells > 0, `${diff} of ${cells} cells differ`);
  w2.dispose();
}

// memory: bytes of block storage per column near the surface
{
  let bytes = 0, own = 0, n = 0;
  settle(world, 8, 80, 8);
  for (const c of world.columns.values()) { if (!c.ready) continue; n++; for (const s of c.secs) if (s && !isShared(s)) { bytes += s.byteLength; own++; } }
  console.log(`info: ${n} columns, ${own} own sections, ${(bytes / n / 1024).toFixed(1)} KiB of blocks per column near the surface`);
}
// census: forEachWhere skips sections without the wanted ids, and still finds ids written after the census was taken
{
  const col = new Column(0, 0), WANT = 7, OTHER = 9;
  col.putSections([[0, uniformSection(OTHER)], [1, (() => { const a = new Uint16Array(4096); a[10] = OTHER; return a; })()]]);
  const table = []; table[WANT] = 1;
  const found = () => { const out = []; col.forEachWhere(table, (id, x, y, z) => out.push([id, x, y, z].join())); return out; };
  check("census: nothing wanted, nothing found", found().length === 0);
  check("census: a section knows its ids", idsOf(col.section(16)).has(OTHER) && idsOf(col.section(16)).has(0) && !idsOf(col.section(16)).has(WANT));
  col.set(3, 20, 4, WANT); // an own section, census already taken
  check("census: an id set after the census is found", found().join("|") === [WANT, 3, 20, 4].join());
  col.set(1, 2, 1, WANT); // a shared uniform section, copied on the write
  check("census: a write into a shared section is found", found().length === 2 && !idsOf(uniformSection(OTHER)).has(WANT));
  col.set(1, 2, 1, 0); // overwritten again: the census may keep the id, the scan must not report the cell
  check("census: an overwritten id is not reported", found().length === 1);
}

world.dispose();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
