// Checks of the underground biome field (src/game/deep/biomes/field.js) with a dummy table: column spans agree with point queries, blobs stay inside their clip heights,
// doc examples hold, and the cost of a column build. Run: node tests/deep_biomes.mjs     Exit code 1 when a check fails.
import {placementGroups, blobOf, blobsNear, coreBlobs, eachSpan, spanOf, biomeColumn, spanAt, spanWeight, biomePoint, warped} from "../src/game/deep/biomes/field.js";
import {makeNoise} from "../src/game/noise.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const groups = placementGroups([{id: "small", cell: 112, none: 2}, {id: "big", cell: 512, none: 1}], [
  {code: 1, place: {group: "small", weight: 1, radius: [20, 40], half: [8, 16], y: [-30, -120], clip: [-10, -150]}},
  {code: 2, place: {group: "big", weight: 1, radius: [140, 220], half: [30, 60], y: [-200, -300], clip: [-170, -370]}},
  {code: 3, id: "deep", place: {group: "big", weight: 1, radius: [140, 220], half: [30, 60], y: [-420, -560], clip: [-390, -600], down: 0.6}},
  {code: 4, place: {core: "deep", scale: 0.4, half: [20, 20], y: [-600, -600], clip: [-560, -700]}}, // a core: lower than its parent's clip, so it reaches below it
]);
const CORE = {id: "t", cell: 400, none: 0.0001};
check("doc: spanOf middle", JSON.stringify(spanOf({x: 0, z: 0, r: 10, y: -50, half: 6, up: 1, down: 1, top: -10, bottom: -90}, 0, 0)) === JSON.stringify({lo: -56, hi: -44, rim: 10, r: 10, mid: -50}));
check("doc: spanWeight edge", spanWeight({lo: Int16Array.from([-60]), hi: Int16Array.from([-40]), rim: Float32Array.from([30])}, 0, -42, 8) === 0.25);
check("doc: coreBlobs", JSON.stringify(coreBlobs({cores: {1: [{code: 2, place: {scale: 0.5, half: [4, 4], y: [-70, -70], clip: [-20, -90]}}]}}, {code: 1, x: 10, z: 20, r: 40, h: 5}).map(c => [c.code, c.x, c.z, c.r])) === "[[2,10,20,20]]");
check("doc: eachSpan", (() => { const seen = []; eachSpan({start: Int32Array.from([0, 1, 1]), code: Uint8Array.from([4])}, 4, (k, i) => seen.push([k, i])); return JSON.stringify(seen) === "[[0,0]]"; })());
let threw = false;
try { placementGroups([{id: "g", cell: 100, none: 1}], [{code: 1, place: {group: "g", weight: 1, radius: [20, 200], half: [10, 20], y: [-50, -60], clip: [-10, -100]}}]); } catch { threw = true; }
check("doc: a radius past the 3 x 3 cells throws", threw);
for (const [what, rows] of [
  ["a core of a biome that does not exist", [{code: 2, place: {core: "nobody", scale: 0.5, half: [4, 4], y: [-60, -60], clip: [-20, -90]}}]],
  ["a core bigger than its parent", [{code: 1, id: "a", place: {group: "t", weight: 1, radius: [20, 30], half: [10, 20], y: [-50, -60], clip: [-10, -100]}}, {code: 2, place: {core: "a", scale: 1.5, half: [4, 4], y: [-60, -60], clip: [-20, -90]}}]],
  ["a row with a group that does not exist", [{code: 1, place: {group: "typo", weight: 1, radius: [20, 30], half: [10, 20], y: [-50, -60], clip: [-10, -100]}}]],
]) {
  let bad = false;
  try { placementGroups([CORE], rows); } catch { bad = true; }
  check(`placement table: ${what} throws`, bad);
}

const seed = 12345, a = makeNoise(seed, "bio_warp_a"), b = makeNoise(seed, "bio_warp_b"), warp = {a: a.n2, b: b.n2};
const SIDE = 18;
let mismatch = 0, cells = 0, inside = 0, out = 0;
const t0 = performance.now(), COLS = 400;
const cols = [];
for (let i = 0; i < COLS; i++) { const cx = (i % 20) - 10, cz = Math.floor(i / 20) - 10; cols.push([cx, cz, biomeColumn(seed, warp, groups, cx * 16 - 1, cz * 16 - 1, SIDE)]); }
const ms = (performance.now() - t0) / COLS;
for (const [cx, cz, col] of cols.slice(0, 60)) for (let k = 0; k < SIDE * SIDE; k += 7) for (let y = -10; y > -620; y -= 9) {
  const x = cx * 16 - 1 + (k % SIDE), z = cz * 16 - 1 + Math.floor(k / SIDE), i = spanAt(col, k, y), p = biomePoint(seed, warp, groups, x, y, z);
  cells++;
  if ((i < 0 ? 0 : col.code[i]) !== (p ? p.code : 0)) mismatch++;
  if (i >= 0) { inside++; const c = col.code[i]; if ((c === 1 && (y > -10 || y < -150)) || (c === 2 && (y > -170 || y < -370)) || (c === 3 && (y > -390 || y < -600)) || (c === 4 && (y > -560 || y < -700))) out++; }
}
check("column spans agree with point queries", mismatch === 0, `${mismatch} of ${cells}`);
check("spans stay inside their clip heights", out === 0, `${inside} cells inside biomes`);
check("column build cost", ms < 2, `${ms.toFixed(3)} ms per column (aim 0.2; fails at 2 on a busy machine)`);
// share of the area covered at the middle height of each biome band
// cores: at the middle of every code 3 lens, a code 4 lens of 0.4 of its radius, listed before it
let parents = 0, coresOk = 0;
for (let ix = -12; ix < 12; ix++) for (let iz = -12; iz < 12; iz++) {
  const g = groups[1], b = blobOf(seed, g, ix, iz);
  if (b?.code !== 3) continue;
  parents++;
  const [c] = coreBlobs(g, b), near = blobsNear(seed, groups, b.x, b.z, b.x, b.z), at = near.findIndex(x => x.code === 4 && x.x === b.x && x.z === b.z);
  if (c.code === 4 && c.x === b.x && c.z === b.z && Math.abs(c.r - 0.4 * b.r) < 1e-9 && at >= 0 && near[at + 1]?.code === 3 && spanOf(c, c.x, c.z)) coresOk++;
}
check("a core sits at the middle of every lens of its parent, just before it", parents > 5 && coresOk === parents, `${coresOk} of ${parents}`);
for (const [code, y] of [[1, -75], [2, -250], [3, -490]]) {
  let hit = 0, n = 0;
  for (let x = -4000; x < 4000; x += 37) for (let z = -4000; z < 4000; z += 41) { n++; if (biomePoint(seed, warp, groups, x, y, z)?.code === code) hit++; }
  console.log(`info biome ${code} covers ${(100 * hit / n).toFixed(1)}% of the area at y ${y}`);
}
process.exit(failed ? 1 : 0);
