// Draw order of see-through faces (node, no browser). The real mesher builds scenes with two different blend tiles; the sorter must put the
// triangles far to near for an eye on either side, and the mesher's own order (which depends on face direction, not on the eye) must be the thing that was wrong.
// Run: node tests/blendsort.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {Renderer} from "../src/game/render.js";
import {ID, TILES} from "../src/game/blocks.js";
import {meshColumn} from "../src/game/mesher.js";
import {RW} from "../src/game/light.js";
import {CS, LEGACY_H as H} from "../src/game/constants.js";
import {BlendSorter, BLEND_ORDER, addTiles, boundsOf, hasManyTiles, renderOrders, triangleCentres, farToNear, permuteTriangles} from "../src/game/blendsort.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const span = yMax => ({y0: 0, syLo: 0, syHi: Math.min(H / CS - 1, Math.floor((yMax + 1) / CS)), floorY: 0});

test("pure helpers: centres, tiles, far to near, permute", () => {
  assert.deepEqual(Array.from(triangleCentres(new Float32Array([0, 0, 0, 3, 0, 0, 0, 3, 0]), new Uint32Array([0, 1, 2]))), [1, 1, 0]);
  assert.equal(hasManyTiles(new Float32Array([0, 0, 5, 1, 0, 5, 0, 1, 5])), false);
  assert.equal(hasManyTiles(new Float32Array([0, 0, 5, 1, 0, 5, 0, 1, 9])), true);
  const set = new Set(); addTiles(new Float32Array([0, 0, 5, 1, 0, 9]), set); assert.deepEqual([...set], [5, 9]);
  const keys = new Float64Array(2), order = new Uint32Array(2);
  farToNear(new Float32Array([1, 0, 0, 5, 0, 0]), [0, 0, 0], keys, order);
  assert.deepEqual(Array.from(order), [1, 0]);
  const dst = new Uint32Array(6); permuteTriangles(new Uint32Array([0, 1, 2, 3, 4, 5]), new Uint32Array([1, 0]), dst);
  assert.deepEqual(Array.from(dst), [3, 4, 5, 0, 1, 2]);
});

test("far to near: many random items come out sorted by distance, ties and a zero distance are fine", () => {
  const n = 5000, centres = new Float32Array(n * 3).map(() => Math.random() * 40 - 20), keys = new Float64Array(n), order = new Uint32Array(n), eye = [1, 2, 3];
  farToNear(centres, eye, keys, order);
  const d = t => Math.hypot(centres[t * 3] - eye[0], centres[t * 3 + 1] - eye[1], centres[t * 3 + 2] - eye[2]);
  assert.equal(new Set(order).size, n, "every item exactly once");
  const tolerance = 1e-3; // distances are cut to 31 bits of the farthest: a difference this small may swap
  for (let k = 1; k < n; k++) assert.ok(d(order[k - 1]) >= d(order[k]) - tolerance, "item " + k);
  farToNear(new Float32Array([1, 2, 3, 1, 2, 3, 1, 2, 3]), eye, keys, order); // all at the eye: nothing to order, nothing breaks
  assert.deepEqual(Array.from(order.subarray(0, 3)).sort(), [0, 1, 2]);
});

test("pure helpers: bounds and render orders", () => {
  const b = boundsOf(new Float32Array([0, 0, 0, 2, 4, 0]));
  assert.deepEqual(b.centre, [1, 2, 0]); assert.equal(b.radius, Math.hypot(1, 2, 0));
  assert.deepEqual(renderOrders([5, 20, 1]), [1.5, 1.25, 1.75]);
  const many = renderOrders(Array.from({length: 1000}, (_, i) => (i * 7919) % 1000));
  assert.ok(many.every(o => o > BLEND_ORDER && o < BLEND_ORDER + 1) && new Set(many).size === 1000, "1000 meshes get 1000 different orders between BLEND_ORDER and BLEND_ORDER + 1");
  assert.deepEqual(renderOrders([]), []);
});

/** Query. The blend layer of the one section that holds the cells {x, y, z, id} (x, z around the middle of the region, y above a bedrock floor), with the tile name of every triangle. */
function blendSection(cells) {
  const region = new Uint16Array(RW * RW * H), sky = new Uint8Array(RW * RW * H).fill(15), blk = new Uint8Array(RW * RW * H), mid = 16 + 6;
  const at = (x, y, z) => ((y * RW) + (mid + z)) * RW + mid + x;
  for (let x = -6; x <= 9; x++) for (let z = -6; z <= 6; z++) region[at(x, 0, z)] = ID.bedrock;
  for (const c of cells) region[at(c.x, 1 + c.y, c.z)] = c.id;
  const sections = meshColumn(region, sky, blk, span(4)).filter(s => s.bl);
  assert.equal(sections.length, 1, "the test scene is one section");
  const bl = sections[0].bl;
  return {bl, mid, tileOf: tri => TILES[Math.round(bl.uvw[bl.idx[tri * 3] * 3 + 2])]};
}

/**
 * Pure function. The triangles a GPU would draw for an eye (front faces only: the material culls back faces), in draw order, as {tile, d} (distance of the triangle's centre to the eye).
 * `sorted`: the order the BlendSorter gives; otherwise the order the mesher made.
 */
function drawn({bl, tileOf}, eye, sorted) {
  const n = bl.idx.length / 3, centres = triangleCentres(bl.pos, bl.idx), keys = new Float64Array(n), order = new Uint32Array(n);
  if (sorted) farToNear(centres, eye, keys, order); else for (let t = 0; t < n; t++) order[t] = t;
  const out = [];
  for (const t of order) {
    const [a, b, c] = [0, 1, 2].map(k => bl.idx[t * 3 + k] * 3), P = o => [bl.pos[o], bl.pos[o + 1], bl.pos[o + 2]];
    const [pa, pb, pc] = [P(a), P(b), P(c)], e1 = pb.map((v, i) => v - pa[i]), e2 = pc.map((v, i) => v - pa[i]);
    const normal = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const toEye = pa.map((v, i) => eye[i] - v);
    if (normal[0] * toEye[0] + normal[1] * toEye[1] + normal[2] * toEye[2] <= 0) continue; // a back face
    const d = Math.hypot(centres[t * 3] - eye[0], centres[t * 3 + 1] - eye[1], centres[t * 3 + 2] - eye[2]);
    out.push({tile: tileOf(t), d});
  }
  return out;
}

/** Pure function. Pairs of drawn triangles of different tiles where the nearer one is drawn first (it then gets covered by the blend of the farther one). */
const inversions = list => { let n = 0; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[i].tile !== list[j].tile && list[i].d < list[j].d) n++; return n; };

const PANES = [{x: 0, y: 0, z: 0, id: ID.glass_red}, {x: 3, y: 0, z: 0, id: ID.glass_blue}];
const EYES = {red_side: [-8, 2, 0.5], blue_side: [12, 2, 0.5], above: [1.5, 9, 0.5]};

test("mesher order does not follow the eye: from at least one side a near face is drawn before a far one", () => {
  const scene = blendSection(PANES);
  const bad = Object.entries(EYES).filter(([, eye]) => inversions(drawn(scene, eye, false)) > 0);
  assert.ok(bad.length >= 1, "the unsorted order was right from every side (the scene proves nothing)");
  console.log("   unsorted inversions:", Object.entries(EYES).map(([k, e]) => k + " " + inversions(drawn(scene, e, false))).join(", "));
});

test("sorted: no near face of one tile is drawn before a far face of another, from any side", () => {
  const scene = blendSection(PANES);
  for (const [name, eye] of Object.entries(EYES)) assert.equal(inversions(drawn(scene, eye, true)), 0, name);
});

test("sorted: the red pane is drawn last from the red side, the blue pane last from the blue side", () => {
  const scene = blendSection(PANES);
  assert.equal(drawn(scene, EYES.red_side, true).at(-1).tile, "glass_red");
  assert.equal(drawn(scene, EYES.blue_side, true).at(-1).tile, "glass_blue");
});

test("sorted: water behind glass, and glass behind water", () => {
  const scene = blendSection([{x: 0, y: 0, z: 0, id: ID.glass_green}, {x: 0, y: 0, z: -3, id: ID.water_8}]);
  assert.equal(drawn(scene, [0.5, 1, 8], true).at(-1).tile, "glass_green", "eye on the glass side: glass (near) last");
  assert.equal(drawn(scene, [0.5, 1, -10], true).at(-1).tile, "water", "eye on the water side: water (near) last");
});

/** Query. A renderer with just what setColumnMeshes, removeColumn and the sorter use (no GL: the meshes are built and ordered, not drawn). */
function fakeRenderer() {
  return Object.assign(Object.create(Renderer.prototype), {opaqueMaterial: {name: "op"}, blendMaterial: {name: "bl"}, blendMeshes: new Set(), blendSorter: new BlendSorter(), chunkGroup: new THREE.Group(), shadows: {markDirty() {}}});
}
/** Query. The worker result of a column: every section's layers from the real mesher, for the cells {x, y, z, id} (y counts from the floor; two sections high). */
function column(cells) {
  const region = new Uint16Array(RW * RW * H), sky = new Uint8Array(RW * RW * H).fill(15), blk = new Uint8Array(RW * RW * H), mid = 16 + 6;
  const at = (x, y, z) => ((y * RW) + (mid + z)) * RW + mid + x;
  for (let x = -6; x <= 9; x++) for (let z = -6; z <= 6; z++) region[at(x, 0, z)] = ID.bedrock;
  for (const c of cells) region[at(c.x, 1 + c.y, c.z)] = c.id;
  return {sections: meshColumn(region, sky, blk, span(CS + 4))};
}
const blendMeshesOf = group => group.children.filter(m => m.material[0].name === "bl");

test("column meshes: one blend tile stays one mesh; two tiles give a mesh per section, the mixed ones under the sorter", () => {
  const r = fakeRenderer();
  const single = {cx: 0, cz: 0, meshes: null};
  r.setColumnMeshes(single, column([{x: 0, y: 0, z: 0, id: ID.glass}, {x: 2, y: 0, z: 0, id: ID.glass}, {x: 0, y: 20, z: 0, id: ID.glass}]));
  assert.equal(blendMeshesOf(single.meshes).length, 1, "glass only: the sections are joined");
  assert.equal(r.blendSorter.meshes.size, 0, "and nothing needs sorting");
  const mixed = {cx: 1, cz: 0, meshes: null};
  r.setColumnMeshes(mixed, column([{x: 0, y: 0, z: 0, id: ID.glass_red}, {x: 3, y: 0, z: 0, id: ID.glass_blue}, {x: 0, y: 20, z: 0, id: ID.water_8}]));
  const blended = blendMeshesOf(mixed.meshes);
  assert.equal(blended.length, 2, "section 0 (red and blue) and section 1 (water)");
  assert.deepEqual(blended.map(m => m.userData.ranges.map(x => x.sy)), [[0], [1]]);
  assert.equal(r.blendSorter.meshes.size, 1, "only the red-and-blue section holds two tiles");
  assert.ok(blended[0].userData.sort && !blended[1].userData.sort);
  assert.equal(r.blendMeshes.size, 3);
  r.removeColumn(mixed); r.removeColumn(single);
  assert.equal(r.blendMeshes.size, 0); assert.equal(r.blendSorter.meshes.size, 0);
});

test("column meshes: the meshes get their own far-to-near render orders, and the sorted one re-orders its triangles when the eye moves", () => {
  const r = fakeRenderer(), col = {cx: 0, cz: 0, meshes: null};
  r.setColumnMeshes(col, column([{x: 0, y: 0, z: 0, id: ID.glass_red}, {x: 3, y: 0, z: 0, id: ID.glass_blue}, {x: 0, y: 20, z: 0, id: ID.water_8}]));
  col.meshes.updateMatrixWorld(true);
  const [mixed, water] = blendMeshesOf(col.meshes), tileAt = (mesh, k) => TILES[Math.round(mesh.geometry.attributes.uvw.array[mesh.geometry.index.array[k * 3] * 3 + 2])];
  const near = new THREE.Vector3(8, 40, 8), far = new THREE.Vector3(200, 1, 200); // r.orderMeshes reads the world matrix: the column is at 0, 0
  r.blendSorter.orderMeshes(near, r.blendMeshes);
  assert.ok(mixed.renderOrder > BLEND_ORDER && mixed.renderOrder < BLEND_ORDER + 1 && water.renderOrder > BLEND_ORDER && water.renderOrder < BLEND_ORDER + 1);
  assert.ok(water.renderOrder > mixed.renderOrder, "from above the water mesh (high up) is nearer than the glass at the bottom: drawn later");
  r.blendSorter.orderMeshes(new THREE.Vector3(8, -30, 8), r.blendMeshes);
  assert.ok(water.renderOrder < mixed.renderOrder, "from below it is the other way round");
  const n = mixed.geometry.index.array.length / 3, drawnLast = eye => { r.blendSorter.sort(mixed, eye); return tileAt(mixed, n - 1); };
  assert.equal(drawnLast(new THREE.Vector3(-8, 2, 0.5)), "glass_red", "eye beside the red pane: red (near) last");
  assert.equal(drawnLast(new THREE.Vector3(12, 2, 0.5)), "glass_blue", "eye beside the blue pane: blue (near) last");
  assert.equal(r.blendSorter.update(far), undefined);
});

console.log(`${passed} passed`);
