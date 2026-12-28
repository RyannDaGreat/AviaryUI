/**
 * The targets of the hang fuzz test (tests/hangfuzz.mjs): functions with a loop whose exit depends on a number. Each target says how to call it with a list of numbers
 * (`pools`: the values to try per argument, `call`: builds the real arguments and calls). Imports are lazy so a worker loads only the module it fuzzes.
 */

/** Values every loop must survive (it may throw a clear error: it must not run on). */
export const DEGENERATE = [0, -1, 1, 0.5, -0.5, NaN, Infinity, -Infinity];
/** Absurdly large but finite values: a loop that counts to them is slow, not endless, so these are reported and never fail the test. */
export const HUGE = [1e9, 2 ** 31, -1e9, 1e-12];
/** Whole numbers and a few degenerate ones for arguments that are counts. */
const COUNT = [0, 1, 2, 5, -1, NaN, Infinity, 0.5];

const air = () => 0;
const solid = new Uint8Array(256).fill(1).fill(0, 0, 1); // every id but 0 stops a ray
const body = () => ({x: 0, y: 64, z: 0, w: 0.6, h: 1.8, vx: 0, vy: 0, vz: 0, onGround: false});
/** A world of air with a stone floor at y = 60 and walls at |x| or |z| above 50 (the edge of the loaded world reads as -1 like unloaded columns). */
const world = {getBlock: (x, y, z) => (Math.abs(x) > 50 || Math.abs(z) > 50 ? -1 : y < 60 ? 1 : 0), movers: null, streamAt: null};

export const TARGETS = [
  {id: "castRay", file: "sound/rays.js", pools: Array(7).fill(DEGENERATE).concat([[1, -1, 0, NaN]]),
   async call(m, [ox, oy, oz, dx, dy, dz, maxDist]) { return m.castRay(air, solid, null, ox, oy, oz, dx, dy, dz, maxDist, {id: 0, axis: 0}); }},
  {id: "segmentLoss", file: "sound/rays.js", pools: Array(6).fill(DEGENERATE),
   async call(m, [ax, ay, az, bx, by, bz]) { return m.segmentLoss(air, solid, new Float32Array(256), new Float32Array(256), ax, ay, az, bx, by, bz, {loss: 0, muffle: 0, blocks: 0, mid: [0, 0, 0]}); }},
  {id: "straightCells", file: "structures/villages/lanes.js", pools: Array(4).fill(DEGENERATE),
   async call(m, [ax, az, bx, bz]) { return m.straightCells([ax, az], [bx, bz]); }},
  {id: "routeCells", file: "structures/villages/lanes.js", pools: Array(4).fill([0, 1, 5, 0.5, NaN, Infinity, -1]),
   async call(m, [ax, az, bx, bz]) { return m.routeCells({h: () => 0}, 1, [ax, az], [bx, bz]); }},
  {id: "manhattanPath", file: "rails/route.js", pools: Array(4).fill(DEGENERATE),
   async call(m, [ax, az, bx, bz]) { return m.manhattanPath([[ax, az], [bx, bz]]); }},
  {id: "planPush", file: "signals/logic.js", pools: Array(6).fill([0, 1, -1, 0.5, NaN, Infinity]),
   async call(m, [x, y, z, dx, dy, dz]) { return m.planPush((cx, cy, cz) => (Math.abs(cx) > 50 || Math.abs(cy) > 50 || Math.abs(cz) > 50 ? "fixed" : "movable"), [x, y, z], [dx, dy, dz]); }},
  {id: "packFor", file: "shops/value.js", pools: [DEGENERATE, [1, 5, 0, -1, NaN, Infinity], DEGENERATE],
   async call(m, [value, coins, mood]) { return m.packFor(value, coins, mood); }},
  {id: "walk", file: "space/cube.js", pools: [["a", "b"], DEGENERATE, [8, 0, -1, NaN, Infinity, 0.5]],
   async call(m, [axis, d, N]) { return m.walk({n: [0, 1, 0], A: [1, 0, 0], B: [0, 0, 1], a: 0, b: 0}, axis, d, N); }},
  {id: "foldPitch", file: "music/arranger.js", pools: [DEGENERATE, [28, 0, NaN, 60], [100, 30, NaN, Infinity, 20]],
   async call(m, [midi, lo, hi]) { return m.foldPitch(midi, lo, hi); }},
  {id: "maskSize", file: "worlds/lowtide/surface.js", pools: [DEGENERATE],
   async call(m, [v]) { return m.maskSize(v); }},
  {id: "resample", file: "coasters/sky.js", pools: [[0, 1, 2, 50, NaN], [0, 1, 50, NaN], [4, 0, -1, NaN, Infinity]],
   async call(m, [x1, z1, ds]) { return m.resample([[0, 0], [x1, z1]], ds); }},
  {id: "rayDistance", file: "startcheck.js", pools: [DEGENERATE, DEGENERATE, DEGENERATE, [1, 0, -1, NaN], [0, 1, -1, NaN], [10, 0, NaN, Infinity]],
   async call(m, [ox, oy, oz, dx, dy, range]) { return m.rayDistance(() => false, [ox, oy, oz], [dx, dy, 0], range); }},
  {id: "rotate", file: "deep/folk/talk.js", pools: [COUNT, [0, 1, 7]],
   async call(m, [n, turn]) { return m.rotate(n, "folk:0,0,0", turn); }},
  {id: "fitText", file: "signs/layout.js", pools: [DEGENERATE, DEGENERATE],
   async call(m, [w, h]) { return m.fitText("FURNITURE AND DECOR", w, h, (l, s) => l.length * s * 0.5); }},
  {id: "judge", file: "signs/layout.js", pools: [DEGENERATE, DEGENERATE, [true, false]],
   async call(m, [w, h, icon]) { return m.judge({text: "FURNITURE AND DECOR", w, h, icon: icon ? "chair_oak" : undefined}); }},
  {id: "growthFor", file: "signs/layout.js", pools: [DEGENERATE, DEGENERATE, [true, false]],
   async call(m, [w, h, icon]) { return m.growthFor({text: "FURNITURE AND DECOR", w, h, icon: icon ? "chair_oak" : undefined}); }},
  {id: "textBox", file: "signs/layout.js", pools: [DEGENERATE, DEGENERATE, [true, false]],
   async call(m, [w, h, icon]) { return m.textBox(w, h, icon); }},
  {id: "wrapText", file: "signs/layout.js", pools: [COUNT],
   async call(m, [columns]) { return m.wrapText("STAY INSIDE AFTER DARK\nTWO LINES", columns); }},
  {id: "moveBody", file: "physics.js", pools: [DEGENERATE, DEGENERATE, DEGENERATE, [64, 59.5, 0, NaN], [0, 49.9, NaN]],
   async call(m, [dx, dy, dz, y, x]) { const b = body(); b.y = y; b.x = x; return m.moveBody(world, b, dx, dy, dz); }},
  {id: "newSearch+stepSearch", file: "occupations/find.js", pools: [DEGENERATE, DEGENERATE, DEGENERATE],
   async call(m, [x, y, z]) { const s = m.newSearch(x, y, z); for (let i = 0; i < 4; i++) if (m.stepSearch(s, air)) break; return s.found.length; }},
  {id: "playShot", file: "leisure/pool.js", pools: [DEGENERATE, DEGENERATE],
   async call(m, [vx, vz]) { return m.playShot(m.rackBalls?.() ?? Array.from({length: 16}, (_, i) => (i === 0 ? [0, 0] : null)), vx, vz); }},
];
