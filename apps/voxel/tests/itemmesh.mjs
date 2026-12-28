// Item model unit test (node, no browser): the icon extrusion of itemmesh.js. Greedy front and back rectangles, side faces only on
// exposed edges (no internal faces), outward winding, a closed surface of the right volume, side colours from the edge pixels, and
// the face counts of every real item icon.
// Usage: node apps/voxel/tests/itemmesh.mjs   (from the dump root)
import {iconMask, greedyRects, edgeRuns, extrudeQuads, quadArrays, boxAtlasQuads, boxQuads, boxesOf, ICON_CELLS, FACE_SHADE} from "../src/game/itemmesh.js";
import {iconPixels} from "../src/game/icons.js";
import {items} from "../src/game/items.js";

const EPS = 1e-9;
let failures = 0;
const ok = (name, cond, detail = "") => { console.log(cond ? "ok  " : "FAIL", name, detail); if (!cond) { failures++; process.exitCode = 1; } };

/** Pure function. Outward normal axis and sign of each face index (+x -x +y -y +z -z). @example FACE_NORMAL[2] // [0, 1, 0] */
const FACE_NORMAL = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Pure function. Every rule a correct extrusion keeps, checked on one mask. Returns a list of broken rules (empty when all hold).
 *
 * @param {Uint8Array} mask
 * @param {number} w
 * @param {number} h
 * @param {number} depth
 * @returns {string[]}
 */
function extrusionErrors(mask, w, h, depth) {
  const quads = extrudeQuads(mask, w, h, depth), errors = [], set = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  const cell = 1 / w, half = depth * cell / 2, toX = X => Math.round((X + 0.5) * w), toY = Y => Math.round((0.5 - Y) * h);
  const front = new Uint8Array(w * h), back = new Uint8Array(w * h);
  let edgeCover = 0, exposedEdges = 0;
  const areaNormal = [0, 0, 0];
  let volume = 0;
  for (const q of quads) {
    const [a, b, c, d] = q.corners, n = cross(sub(b, a), sub(c, a));
    if (dot(n, FACE_NORMAL[q.face]) <= 0) errors.push(`face ${q.face} winds inward`);
    if (Math.abs(dot(cross(sub(c, a), sub(d, a)), FACE_NORMAL[q.face]) - dot(n, FACE_NORMAL[q.face])) > EPS) errors.push(`face ${q.face} is not a parallelogram`);
    // area-weighted normal and signed volume of the two triangles (divergence theorem: a closed surface sums to zero normal)
    for (const [p, r, s] of [[a, b, c], [a, c, d]]) {
      const tn = cross(sub(r, p), sub(s, p));
      for (let k = 0; k < 3; k++) areaNormal[k] += tn[k] / 2;
      volume += dot(p, cross(r, s)) / 6;
    }
    const xs = q.corners.map(p => toX(p[0])), ys = q.corners.map(p => toY(p[1]));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (q.face >= 4) {
      const z = q.face === 4 ? half : -half;
      if (q.corners.some(p => Math.abs(p[2] - z) > EPS)) errors.push(`face ${q.face} off its plane`);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        if (!set(x, y)) errors.push(`face ${q.face} covers empty cell ${x},${y}`);
        else (q.face === 4 ? front : back)[y * w + x]++;
      }
    } else if (q.face >= 2) { // along x on the line y0 (= y1)
      const inside = q.face === 2 ? y0 : y0 - 1, outside = q.face === 2 ? y0 - 1 : y0;
      for (let x = x0; x < x1; x++) {
        if (!set(x, inside) || set(x, outside)) errors.push(`internal face ${q.face} at ${x},${y0}`);
        edgeCover++;
      }
      if (q.uv.some(([u, v]) => Math.floor(v * h) !== inside)) errors.push(`face ${q.face} at row ${inside} samples another row`);
    } else { // along y on the line x0 (= x1)
      const inside = q.face === 0 ? x0 - 1 : x0, outside = q.face === 0 ? x0 : x0 - 1;
      for (let y = y0; y < y1; y++) {
        if (!set(inside, y) || set(outside, y)) errors.push(`internal face ${q.face} at ${x0},${y}`);
        edgeCover++;
      }
      if (q.uv.some(([u]) => Math.floor(u * w) !== inside)) errors.push(`face ${q.face} at column ${inside} samples another column`);
    }
  }
  let solid = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!set(x, y)) continue;
    solid++;
    if (front[y * w + x] !== 1 || back[y * w + x] !== 1) errors.push(`cell ${x},${y} covered ${front[y * w + x]} times in front, ${back[y * w + x]} behind`);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!set(x + dx, y + dy)) exposedEdges++;
  }
  if (edgeCover !== exposedEdges) errors.push(`side faces cover ${edgeCover} cell edges, ${exposedEdges} are exposed`);
  if (areaNormal.some(v => Math.abs(v) > 1e-7)) errors.push(`surface not closed: area normal ${areaNormal.map(v => v.toExponential(2))}`);
  const want = solid * (1 / w) * (1 / h) * depth * cell;
  if (Math.abs(volume - want) > 1e-9) errors.push(`volume ${volume} instead of ${want}`);
  return [...new Set(errors)];
}

/** Pure function. A w x h mask from rows of "#" and ".". @example maskOf(["#.", "##"]) // {mask: [1, 0, 1, 1], w: 2, h: 2} */
const maskOf = rows => ({mask: Uint8Array.from(rows.join("").split(""), c => c === "#" ? 1 : 0), w: rows[0].length, h: rows.length});

// 1. small shapes with known face counts
const SHAPES = {
  "single voxel": {rows: ["#"], faces: 6},
  "full 16 x 16": {rows: Array(16).fill("#".repeat(16)), faces: 6},
  "bar of 3": {rows: ["###"], faces: 6},
  "U of 5": {rows: ["#.#", "###"], faces: 14},
  "ring with a hole": {rows: ["###", "#.#", "###"], faces: 4 * 2 + 4 + 4},
  "diagonal pair": {rows: ["#.", ".#"], faces: 12},
  "plus": {rows: [".#.", "###", ".#."], faces: 3 * 2 + 12},
};
for (const [name, {rows, faces}] of Object.entries(SHAPES)) {
  const {mask, w, h} = maskOf(rows), quads = extrudeQuads(mask, w, h, 1), errors = extrusionErrors(mask, w, h, 1);
  ok(`${name}: ${faces} faces`, quads.length === faces, `${quads.length}`);
  ok(`${name}: no internal faces, closed, outward`, errors.length === 0, errors.slice(0, 4).join("; "));
}
ok("thicker extrusion (5 pixels) is still closed", extrusionErrors(maskOf(["#.#", "###"]).mask, 3, 2, 5).length === 0);
ok("greedyRects of a U", JSON.stringify(greedyRects(maskOf(["#.#", "###"]).mask, 3, 2)) === "[[0,0,1,2],[2,0,3,2],[1,1,2,2]]");
ok("edgeRuns of one cell: one per side", edgeRuns(new Uint8Array([1]), 1, 1).length === 4);
ok("iconMask drops the outline and clear pixels", iconMask(new Uint8Array([255, 0, 0, 255, 24, 20, 34, 215, 0, 0, 0, 0, 0, 0, 0, 0]), 2).join() === "1,0,0,0");
const voxel = extrudeQuads(new Uint8Array([1]), 1, 1), arrays = quadArrays(voxel);
ok("quadArrays: 24 corners, 36 indices, shade per face", arrays.position.length === 72 && arrays.index.length === 36 && voxel.every((q, i) => Math.abs(arrays.color[i * 12] - FACE_SHADE[q.face]) < 1e-6), `${arrays.position.length} ${arrays.index.length}`);

// 2. a random mask, many times: the rules hold for any shape
let seed = 7;
const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
let randomErrors = 0;
for (let k = 0; k < 200; k++) {
  const mask = Uint8Array.from({length: 256}, () => rand() < 0.55 ? 1 : 0);
  randomErrors += extrusionErrors(mask, 16, 16, 1).length;
}
ok("200 random 16 x 16 masks: no broken rule", randomErrors === 0, `${randomErrors}`);

// 3. every real item icon that is extruded (blocks with boxes are mini blocks, not extruded)
let iconItems = 0, iconFaces = 0, naiveFaces = 0, worst = {key: "", faces: 0};
const bad = [];
for (let id = 1; id < items.length; id++) {
  const it = items[id];
  if (boxesOf(it)) continue;
  let px;
  try { px = iconPixels(it, ICON_CELLS); } catch (e) { bad.push(`${it.key}: its icon cannot be painted (${e.message})`); continue; } // reported as a failure below
  const mask = iconMask(px, ICON_CELLS), quads = extrudeQuads(mask, ICON_CELLS, ICON_CELLS, 1);
  const solid = mask.reduce((a, b) => a + b, 0), errors = extrusionErrors(mask, ICON_CELLS, ICON_CELLS, 1);
  if (!solid) bad.push(`${it.key}: no opaque pixel`);
  if (errors.length) bad.push(`${it.key}: ${errors[0]}`);
  iconItems++; iconFaces += quads.length; naiveFaces += solid * 6;
  if (quads.length > worst.faces) worst = {key: it.key, faces: quads.length};
}
ok(`${iconItems} item icons extrude cleanly`, bad.length === 0, bad.slice(0, 5).join("; "));
console.log(`     faces: ${iconFaces} in all, ${(iconFaces / iconItems).toFixed(1)} per item (one cube per pixel would be ${naiveFaces}, ${(naiveFaces / iconItems).toFixed(1)}); most: ${worst.key} ${worst.faces}`);
ok("greedy merge beats one cube per pixel by 3x or more", naiveFaces >= 3 * iconFaces, `${naiveFaces} / ${iconFaces}`);

// 4. block models: six faces per box, uv inside the face's own tile slot of the atlas
const {quads: cube, layers} = boxAtlasQuads([[0, 0, 0, 16, 16, 16]], [3, 3, 1, 2, 3, 3]);
ok("cube: 6 faces, 3 distinct tiles", cube.length === 6 && layers.join() === "3,1,2", `${cube.length} ${layers}`);
ok("cube: each face samples only its tile", cube.every(q => q.uv.every(([u]) => Math.floor(u * 3) === layers.indexOf(q.layer))));
ok("boxQuads wind outward", boxQuads([0, 0, 0, 16, 8, 16], 1).every(q => dot(cross(sub(q.corners[1], q.corners[0]), sub(q.corners[2], q.corners[0])), FACE_NORMAL[q.face]) > 0));

console.log(failures ? `${failures} FAILED` : "all passed");
