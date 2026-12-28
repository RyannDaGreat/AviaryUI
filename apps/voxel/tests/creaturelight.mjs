// Creature and figure lighting (node, no browser): the pure parts (light easing, blob size, strength, slide and ground), the examples in their doc comments,
// the smoothing of a creature material's cell light, the blob set's buffers, and that a lit figure carries no baked face shade (the shader shades it).
// Run: node tests/creaturelight.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {easeToward, easeAll, blobRadius, blobAlpha, blobSlide, directLight, groundBelow, BLOB_MAX_ALPHA, BLOB_NEAR, BLOB_FAR, BLOB_FADE_HEIGHT, BLOB_AMBIENT_SHARE, LIGHT_EASE_RATE} from "../src/game/shaders/creaturelight.js";
import {installMobShading, mobMaterial, cellLight, cellLightAt, stepCellLights, figureMaterial, copyCellLight, lightFigure, levelMaterial} from "../src/game/shaders/mob.js";
import {BlobShadows, solidTopOf} from "../src/game/shaders/blob.js";
import {buildFigure, gnomeParts} from "../src/game/finds/figures.js";
import {ID} from "../src/game/blocks.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test("easeToward: the doc examples", () => {
  assert.equal(easeToward(0, 1, 0), 0);
  assert.ok(near(easeToward(0, 1, 1 / 6), 1 - Math.exp(-1)));
  assert.ok(near(easeToward(easeToward(0, 1, 0.05), 1, 0.05), easeToward(0, 1, 0.1), 1e-12));
  assert.ok(near(easeToward(0.8, 0.2, 100), 0.2));
  assert.ok(near(easeToward(0.3, 0.9, -1), 0.3), "a negative step changes nothing (no time runs backward)");
});

test("easeToward: never overshoots, monotone, 95 percent in half a second at the default rate", () => {
  let v = 0;
  for (let i = 0; i < 30; i++) { const next = easeToward(v, 1, 1 / 60); assert.ok(next >= v && next <= 1); v = next; }
  assert.ok(near(v, 1 - Math.exp(-LIGHT_EASE_RATE * 0.5), 1e-9));
  assert.ok(v > 0.94, "half a second covers 95 percent of the gap: " + v);
});

test("easeAll: eases each number to its own target, in place", () => {
  const cur = [0, 1, 0.5], out = easeAll(cur, [1, 1, 0], 1 / 6);
  assert.equal(out, cur);
  assert.ok(near(cur[0], 1 - Math.exp(-1)) && cur[1] === 1 && near(cur[2], 0.5 * Math.exp(-1)));
});

test("blobRadius: the doc examples; a wider creature casts a wider blob", () => {
  assert.ok(near(blobRadius(0.6, 1.25), 0.46));
  assert.ok(blobRadius(1.4, 1.2) > blobRadius(0.6, 1.25));
});

test("blobAlpha: the doc examples", () => {
  assert.ok(near(blobAlpha({height: 0, distance: 5, direct: 1}), BLOB_MAX_ALPHA));
  assert.ok(near(blobAlpha({height: 0, distance: 5, direct: 0}), BLOB_MAX_ALPHA * BLOB_AMBIENT_SHARE));
  assert.ok(near(blobAlpha({height: BLOB_FADE_HEIGHT / 2, distance: 5, direct: 1}), BLOB_MAX_ALPHA / 2));
  assert.equal(blobAlpha({height: 0, distance: BLOB_FAR, direct: 1}), 0);
  assert.equal(blobAlpha({height: BLOB_FADE_HEIGHT + 1, distance: 5, direct: 1}), 0);
});

test("blobAlpha: fades with distance, height and light, never leaves 0..BLOB_MAX_ALPHA", () => {
  let last = Infinity;
  for (let d = 0; d <= BLOB_FAR + 10; d += 2) { const a = blobAlpha({height: 0, distance: d, direct: 1}); assert.ok(a <= last && a >= 0 && a <= BLOB_MAX_ALPHA); last = a; }
  assert.equal(blobAlpha({height: 0, distance: BLOB_NEAR, direct: 1}), BLOB_MAX_ALPHA, "full strength out to BLOB_NEAR");
  last = Infinity;
  for (let h = 0; h <= 6; h += 0.5) { const a = blobAlpha({height: h, distance: 3, direct: 1}); assert.ok(a <= last); last = a; }
  last = -Infinity;
  for (let k = 0; k <= 1; k += 0.1) { const a = blobAlpha({height: 0, distance: 3, direct: k}); assert.ok(a >= last); last = a; }
  assert.ok(blobAlpha({height: 0, distance: 3, direct: 5}) <= BLOB_MAX_ALPHA && blobAlpha({height: 0, distance: 3, direct: -5}) > 0, "light outside 0..1 is clamped");
});

test("directLight: the doc examples; night and caves give less than noon", () => {
  assert.equal(directLight(1, 1), 1);
  assert.equal(directLight(1, 0), 0);
  assert.ok(near(directLight(0.2, 1), 0.2));
  assert.ok(near(directLight(1, 0.375), 0.5));
  const noon = blobAlpha({height: 0, distance: 4, direct: directLight(1, 1)}), night = blobAlpha({height: 0, distance: 4, direct: directLight(0.2, 1)}), cave = blobAlpha({height: 0, distance: 4, direct: directLight(1, 0)});
  assert.ok(noon > night && night > cave, `noon ${noon} night ${night} cave ${cave}`);
});

test("blobSlide: away from the light, none when the sun is overhead or absent", () => {
  assert.deepEqual(blobSlide([0, 1, 0], 1, 1), [0, 0]);
  const [dx, dz] = blobSlide([0.6, 0.8, 0], 1, 1);
  assert.ok(near(dx, -0.15) && dz === 0);
  assert.deepEqual(blobSlide([0.6, 0.8, 0], 1, 0), [0, 0]);
  const [ex, ez] = blobSlide([0, 0.8, -0.6], 2, 1);
  assert.ok(near(ex, 0) && near(ez, 0.3));
});

test("groundBelow: first solid cell down, its surface height, nothing beyond reach", () => {
  assert.equal(groundBelow((x, y) => y <= 10 ? 1 : -1, 3.5, 12.4, 3.5, 4), 11);
  assert.ok(Number.isNaN(groundBelow(() => -1, 0, 5, 0, 4)));
  assert.ok(Number.isNaN(groundBelow((x, y) => y <= 0 ? 1 : -1, 0, 8, 0, 4)), "solid ground 8 cells down is out of reach 4");
  assert.equal(groundBelow((x, y) => y === 5 ? 0.5 : -1, 0, 6.2, 0, 4), 5.5, "a slab's surface is half way up its cell");
  assert.equal(groundBelow((x, y) => y <= 5 ? 1 : -1, 0, 6, 0, 4), 6, "standing exactly on a full block");
  assert.ok(Number.isNaN(groundBelow((x, y) => y === 7 ? 1 : -1, 0, 6.5, 0, 4)), "a block above the feet is not ground");
});

test("solidTopOf: air, water and plants none; a full block 1; a slab its height", () => {
  const cells = new Map([["0,5,0", ID.stone], ["0,6,0", ID.stone_slab], ["0,7,0", 0]]);
  const top = solidTopOf({getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0});
  assert.equal(top(0, 5, 0), 1);
  assert.ok(top(0, 6, 0) > 0 && top(0, 6, 0) <= 1, "slab " + top(0, 6, 0));
  assert.equal(top(0, 7, 0), -1);
});

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // what the renderer does; no drawing here

test("cell light: the first reading is taken as it is, later ones ease toward the target", () => {
  const m = mobMaterial(), u = m.uniforms;
  cellLight(m, {sky: 0, block: 15, r: 15, g: 12, b: 7}, 0);
  assert.equal(u.uCell.value.x, 0); assert.equal(u.uCell.value.y, 1);
  cellLight(m, {sky: 15, block: 0, r: 0, g: 0, b: 0}, 0); // moved from a torch to the open
  assert.equal(u.uCell.value.x, 0, "not changed until the renderer steps");
  stepCellLights(1 / 6);
  assert.ok(near(u.uCell.value.x, 1 - Math.exp(-1), 1e-6) && near(u.uCell.value.y, Math.exp(-1), 1e-6), `${u.uCell.value.x} ${u.uCell.value.y}`);
  assert.ok(u.uCellBlock.value.x > 0 && u.uCellBlock.value.x < 1, "the colour eases too");
  for (let i = 0; i < 120; i++) stepCellLights(1 / 60);
  assert.ok(near(u.uCell.value.x, 1, 1e-4) && near(u.uCell.value.y, 0, 1e-4), "settles on the target");
  m.dispose();
});

test("cell light: no flicker, a reading that jumps cell to cell and back never moves the light by more than the step allows", () => {
  const m = mobMaterial(), u = m.uniforms;
  cellLight(m, {sky: 15, block: 0, r: 0, g: 0, b: 0}, 0);
  let prev = u.uCell.value.x, worst = 0;
  for (let i = 0; i < 240; i++) {
    cellLight(m, {sky: i % 2 ? 15 : 12, block: 0, r: 0, g: 0, b: 0}, 0); // a creature on a cell border, reading 12 then 15 each frame
    stepCellLights(1 / 60);
    worst = Math.max(worst, Math.abs(u.uCell.value.x - prev)); prev = u.uCell.value.x;
  }
  assert.ok(worst < (3 / 15) * 0.1, "per frame change " + worst + " is a tenth of the jump or less");
  m.dispose();
});

test("cell light: level-mode materials are left alone; copyCellLight and lightFigure", () => {
  const level = levelMaterial(), a = figureMaterial(), b = figureMaterial();
  cellLight(a, {sky: 7, block: 3, r: 3, g: 2, b: 1}, 0);
  stepCellLights(1);
  assert.equal(level.uniforms.uCell.value.x, -1, "level mode keeps its marker");
  copyCellLight(b, a);
  assert.ok(near(b.uniforms.uCell.value.x, 7 / 15, 1e-6) && near(b.uniforms.uCellBlock.value.x, 3 / 15, 1e-6));
  const world = {getLight: () => ({sky: 15, block: 0, r: 0, g: 0, b: 0})};
  lightFigure(a, world, 0, 0, 0, 0.3);
  assert.ok(near(a.uniforms.uCell.value.x, 7 / 15, 1e-6), "a creature material takes the cell light (eased: not there yet)");
  lightFigure(level, world, 0, 0, 0, 0.3);
  assert.ok(near(level.color.r, 0.3, 1e-6), "a level material takes the scalar");
  const basic = new THREE.MeshBasicMaterial();
  lightFigure(basic, world, 0, 0, 0, 0.4);
  assert.ok(near(basic.color.r, 0.4, 1e-6), "an unlit material takes the scalar");
  cellLightAt(b, {getLight: (x, y, z) => ({sky: x, block: y, r: z, g: 0, b: 0})}, 15.9, 0.2, 3.5);
  stepCellLights(10);
  assert.ok(near(b.uniforms.uCell.value.x, 1, 1e-3) && near(b.uniforms.uCellBlock.value.x, 3 / 15, 1e-3), "cellLightAt reads the cell of the point");
  for (const m of [level, a, b]) m.dispose();
});

test("a lit figure carries no baked face shade; a shaded one does", () => {
  const faceColours = geometry => { const c = geometry.getAttribute("skin"), out = new Set(); for (let face = 0; face < 6; face++) out.add(c.getW(face * 4).toFixed(3)); return out; }; // skin.w: the face shade
  const lit = buildFigure(gnomeParts({})), baked = buildFigure(gnomeParts({}), {shaded: true});
  const body = f => f.parts.body.children[0].geometry;
  assert.equal(faceColours(body(lit)).size, 1, "every face has shade 1: the shader does the shading");
  assert.ok(faceColours(body(baked)).size > 1, "the unlit figure has the face shade baked in");
  assert.ok(lit.lit.uniforms?.uCell, "the lit figure uses the creature material");
  assert.equal(baked.lit.isMeshBasicMaterial, true);
  lit.lit.dispose(); baked.lit.dispose();
});

test("BlobShadows: one entry per owner, fades by distance, drops dropped owners, grows without limit", () => {
  const scene = new THREE.Scene(), blobs = new BlobShadows(scene), a = {}, b = {}, c = {};
  assert.equal(scene.children.length, 1);
  blobs.put(a, {x: 1, y: 2, z: 3, radius: 0.5, height: 0, sky: 1});
  blobs.put(b, {x: 100, y: 2, z: 3, radius: 0.5, height: 0, sky: 1});
  blobs.put(c, {x: 2, y: 2, z: 3, radius: 0.5, height: 0, sky: 1});
  blobs.flush([0, 2, 3], [0, 1, 0], 1);
  assert.equal(blobs.mesh.count, 2, "the far one has no strength and is not drawn");
  const m = new THREE.Matrix4().fromArray(blobs.mesh.instanceMatrix.array, 0), p = new THREE.Vector3().setFromMatrixPosition(m);
  assert.ok(near(p.x, 1, 1e-6) && near(p.y, 2.03, 1e-6) && near(p.z, 3, 1e-6), p.toArray().join());
  assert.ok(blobs.alphas.array[0] > 0.5, "noon, near: strong");
  blobs.flush([0, 2, 3], [0, 1, 0], 0); // the light goes out
  assert.ok(blobs.alphas.array[0] < 0.25 && blobs.alphas.array[0] > 0, "no direct light: only the contact part " + blobs.alphas.array[0]);
  blobs.drop(a);
  blobs.flush([0, 2, 3], [0, 1, 0], 1);
  assert.equal(blobs.mesh.count, 1);
  blobs.clear(); // leaving a world
  assert.equal(blobs.mesh.count, 0); assert.equal(blobs.entries.size, 0);
  const many = Array.from({length: 1000}, () => ({}));
  many.forEach((o, i) => blobs.put(o, {x: i * 0.01, y: 0, z: 0, radius: 0.3, height: 0, sky: 1}));
  blobs.flush([0, 0, 0], [0, 1, 0], 1);
  assert.equal(blobs.mesh.count, 1000, "more than the first capacity: the buffers grew");
  assert.equal(scene.children.length, 1, "one mesh in the scene after growing");
  assert.equal(blobs.mesh.userData.keepAcrossWorlds, true, "the world scope must not sweep the regrown mesh");
  blobs.dispose();
});

console.log(`${passed} tests passed`);
