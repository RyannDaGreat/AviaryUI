// Cave culling checks without a browser (cull.js): face joins, the walk, and on the real world (the real World class and worker code,
// run in this process) that no section a straight line of sight reaches is left out: thousands of rays are cast from random points
// of the eye's section through open cells, and every section they pass, up to and with the first opaque cell, must be drawn.
// Run: node tests/cull.mjs     Exit code 1 when a check fails.
import {CS} from "../src/game/constants.js";

const jobs = [], replies = [];
let current = null;
globalThis.self = {postMessage: data => { const w = current; replies.push(() => { w?.onmessage({data}); }); }}; // (the worker's "started" message at load comes with no worker running a job)
globalThis.Worker = class {
  constructor() { this.onmessage = null; this.onerror = null; }
  addEventListener() {} // health.js watchWorker listens for errors and messages
  postMessage(m) { jobs.push(() => { current = this; self.onmessage({data: m}); }); }
  terminate() {}
};
await import("../src/game/worker.js");
const {World} = await import("../src/game/world.js");
const {faceJoins, joined, reachableSections, boxInPlanes, ALL_JOINED} = await import("../src/game/cull.js");
const {OPAQUE} = await import("../src/game/blocks.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/** Command. Runs the world's streaming until nothing is left to do (or `steps` rounds pass). */
function settle(world, x, y, z, steps = 3000) {
  for (let i = 0; i < steps; i++) {
    world.update(x, y, z);
    if (!jobs.length && !replies.length && !world.results.length) { world.update(x, y, z); if (!jobs.length) return i; }
    while (jobs.length) jobs.shift()();
    while (replies.length) replies.shift()();
  }
  return steps;
}

// face joins
const OP = [0, 1];
check("all air joins every face", faceJoins(new Uint16Array(4096), 0, 256, 16, OP) === ALL_JOINED);
check("solid rock joins none", faceJoins(new Uint16Array(4096).fill(1), 0, 256, 16, OP) === 0);
const wall = new Uint16Array(4096); for (let i = 0; i < 4096; i++) if ((i & 15) === 8) wall[i] = 1;
const wj = faceJoins(wall, 0, 256, 16, OP);
check("a wall across x splits +x from -x", !joined(wj, 0, 1) && joined(wj, 2, 3) && joined(wj, 0, 2) && joined(wj, 1, 4));
// a one-cell tunnel along y through rock: only +y and -y are joined
const shaft = new Uint16Array(4096).fill(1); for (let y = 0; y < 16; y++) shaft[(y * 16 + 5) * 16 + 5] = 0;
check("a vertical shaft joins only +y and -y", faceJoins(shaft, 0, 256, 16, OP) === (1 << 9), faceJoins(shaft, 0, 256, 16, OP));
// a section read out of a larger array (strides of a 48-wide region)
const big = new Uint16Array(48 * 48 * 32).fill(1), RW = 48;
for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) big[(y + 8) * RW * RW + 16 * RW + 16 + x] = 0; // a slot along x at z = 0
{
  const j = faceJoins(big, 8 * RW * RW + 16 * RW + 16, RW * RW, RW, OP), touched = new Set([0, 1, 2, 3, 5]);
  let ok = true;
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) if (joined(j, a, b) !== (touched.has(a) && touched.has(b))) ok = false;
  check("strides: a slab of air on the -z face joins +x, -x, +y, -y and -z, never +z", ok, j);
}

// the walk
check("walk: rock stops the view after itself", Array.from(reachableSections({x0: 0, z0: 0, y0: 0, w: 3, d: 1, h: 1}, [0, 0, 0], cx => cx === 1 ? 0 : ALL_JOINED)).join() === "1,1,0");
check("walk: open air reaches all", Array.from(reachableSections({x0: 0, z0: 0, y0: 0, w: 3, d: 1, h: 1}, [0, 0, 0], () => ALL_JOINED)).join() === "1,1,1");
// frustum test of a section box (boxInPlanes): a plane keeps what is at x >= 0 here
const xPlane = [{normal: {x: 1, y: 0, z: 0}, constant: 0}];
check("box: straddling a plane is in", boxInPlanes(xPlane, -1, 0, 0, 1, 1, 1));
check("box: wholly behind a plane is out", !boxInPlanes(xPlane, -2, 0, 0, -1, 1, 1));
check("box: wholly in front of a plane is in", boxInPlanes(xPlane, 1, 0, 0, 2, 1, 1));
const slant = [{normal: {x: -1, y: -1, z: 0}, constant: 1}]; // keeps x + y <= 1
check("box: a corner past a slanted plane is out, the near corner in", !boxInPlanes(slant, 1, 1, 0, 2, 2, 1) && boxInPlanes(slant, 0, 0, 0, 2, 2, 1));
// up and over a wall, then down: a straight line cannot do that, so the section behind and below the wall is not reached
{
  const box = {x0: 0, z0: 0, y0: 0, w: 3, d: 1, h: 2};
  const r = reachableSections(box, [0, 0, 0], (x, y) => x === 1 && y === 0 ? 0 : ALL_JOINED);
  const at = (x, y) => r[x * 2 + y];
  check("walk: never steps back against an earlier step (up, over the rock, then down is not a straight line)", at(2, 1) === 1 && at(2, 0) === 0, `far upper ${at(2, 1)}, far lower ${at(2, 0)}`);
}
{
  // an eye in an open pocket closed on every side: only its six neighbours are entered
  const box = {x0: 0, z0: 0, y0: 0, w: 5, d: 5, h: 5};
  const r = reachableSections(box, [2, 2, 2], (x, y, z) => (x === 2 && y === 2 && z === 2) ? ALL_JOINED : 0);
  check("walk: a sealed pocket shows its walls only", r.reduce((n, v) => n + v, 0) === 7, r.reduce((n, v) => n + v, 0));
}

// the real world: rays from the eye's section
const OPEN_RAYS = 4000, EYES = 6, STEP_LIMIT = 4000;
for (const [name, eye, R] of [["deep y -600", [8.5, -600, 8.5], 4], ["surface", [8.5, 80, 8.5], 4], ["deep y -300", [40.5, -300, -20.5], 3]]) {
  const world = new World({seed: "penguin", workers: 2});
  world.viewDistance = R;
  const rounds = settle(world, ...eye);
  // the eye goes to the most open section near the start (a cave, not inside rock)
  let best = null;
  for (let cz = Math.floor(eye[2] / CS) - 1; cz <= Math.floor(eye[2] / CS) + 1; cz++) for (let cx = Math.floor(eye[0] / CS) - 1; cx <= Math.floor(eye[0] / CS) + 1; cx++) for (let s = Math.floor(eye[1] / CS) - 2; s <= Math.floor(eye[1] / CS) + 2; s++) {
    let open = 0;
    for (let i = 0; i < 4096; i++) { const id = world.getBlock(cx * CS + (i & 15), s * CS + (i >> 8), cz * CS + ((i >> 4) & 15)); if (id >= 0 && !OPAQUE[id]) open++; }
    if (!best || open > best.open) best = {cx, s, cz, open};
  }
  const ecx = best.cx, esy = best.s, ecz = best.cz;
  const reachBlocks = R * CS;
  const box = world.cullBox(ecx, ecz, eye[1], reachBlocks + CS * 2);
  const reached = reachableSections(box, [ecx, esy, ecz], (x, y, z) => world.sectionJoins(x, y, z));
  const idx = (cx, sy, cz) => ((cz - box.z0) * box.w + (cx - box.x0)) * box.h + (sy - box.y0);
  let meshed = 0, drawn = 0;
  for (const col of world.columns.values()) {
    if (Math.max(Math.abs(col.cx - ecx), Math.abs(col.cz - ecz)) > R) continue;
    for (const sy of col.meshSecs.keys()) { if (sy < box.y0 || sy >= box.y0 + box.h) continue; meshed++; if (reached[idx(col.cx, sy, col.cz)]) drawn++; }
  }
  let rays = 0, misses = 0, firstMiss = "";
  for (let e = 0; e < EYES; e++) {
    const o = [ecx * CS + Math.random() * CS, esy * CS + Math.random() * CS, ecz * CS + Math.random() * CS];
    if (OPAQUE[world.getBlock(Math.floor(o[0]), Math.floor(o[1]), Math.floor(o[2]))] || world.getBlock(Math.floor(o[0]), Math.floor(o[1]), Math.floor(o[2])) < 0) { e--; continue; }
    for (let k = 0; k < OPEN_RAYS / EYES; k++) {
      let dx = Math.random() * 2 - 1, dy = Math.random() * 2 - 1, dz = Math.random() * 2 - 1;
      const len = Math.hypot(dx, dy, dz); dx /= len; dy /= len; dz /= len;
      rays++;
      // voxel walk
      let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]);
      const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
      const tdx = Math.abs(1 / dx), tdy = Math.abs(1 / dy), tdz = Math.abs(1 / dz);
      let tx = (sx > 0 ? x + 1 - o[0] : o[0] - x) * tdx, ty = (sy > 0 ? y + 1 - o[1] : o[1] - y) * tdy, tz = (sz > 0 ? z + 1 - o[2] : o[2] - z) * tdz;
      for (let n = 0; n < STEP_LIMIT; n++) {
        if (tx < ty && tx < tz) { x += sx; tx += tdx; } else if (ty < tz) { y += sy; ty += tdy; } else { z += sz; tz += tdz; }
        const cx = x >> 4, cz = z >> 4, s = y >> 4;
        if (Math.max(Math.abs(cx - ecx), Math.abs(cz - ecz)) > R || s < box.y0 || s >= box.y0 + box.h) break;
        const id = world.getBlock(x, y, z);
        const col = world.column(cx, cz);
        if (col?.meshSecs.has(s) && !reached[idx(cx, s, cz)]) { misses++; if (!firstMiss) firstMiss = `cell ${x},${y},${z} from ${o.map(v => v.toFixed(2))}`; break; }
        if (id < 0 || OPAQUE[id]) break;
      }
    }
  }
  check(`${name}: no section a line of sight reaches is culled`, misses === 0, `${rays} rays, ${misses} misses ${firstMiss}; settled in ${rounds} rounds`);
  check(`${name}: culling drops sections`, drawn <= meshed, `${drawn} of ${meshed} meshed sections drawn (${(100 * (1 - drawn / Math.max(1, meshed))).toFixed(0)}% culled); eye section ${ecx},${esy},${ecz} has ${best.open} open cells`);
  world.dispose();
}

console.log(failed ? `${failed} FAILED` : "all cull checks passed");
process.exit(failed ? 1 : 0);
