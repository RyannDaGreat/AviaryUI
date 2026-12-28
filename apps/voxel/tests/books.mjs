// Linking book art and model (src/game/ages/bookart.js, bookmodel.js). Run: node tests/books.mjs
import assert from "node:assert/strict";
import {PARTS, faceCorners, partQuads, closedQuads, bookPose, turnOf, SIZE, PANEL_RECT} from "../src/game/ages/bookmodel.js";
import {paintBookAtlas, REGIONS, ATLAS_SIZE, emblemOf, EMBLEMS, panelPixels, makeNoise, FRAME_W, FRAME_H} from "../src/game/ages/bookart.js";

const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

// every face of every part winds counter-clockwise seen from outside, and its four corners lie in the face's plane
for (const part of PARTS) for (const q of partQuads(part)) {
  const n = cross(sub(q.corners[1], q.corners[0]), sub(q.corners[2], q.corners[1]));
  assert.ok(dot(n, NORMALS[q.face]) > 0, `${part.name} face ${q.face} winds the wrong way`);
  const axis = NORMALS[q.face].findIndex(v => v !== 0);
  assert.equal(new Set(q.corners.map(c => c[axis])).size, 1, `${part.name} face ${q.face} is not flat`);
}
assert.equal(closedQuads().length, PARTS.length * 6);

// the texture coordinates of every face stay inside their atlas region
for (const part of PARTS) partQuads(part).forEach((q, face) => {
  const [rx, ry, rw, rh] = REGIONS[part.skin[face]];
  for (const [u, v] of q.uv) {
    assert.ok(u * ATLAS_SIZE >= rx && u * ATLAS_SIZE <= rx + rw && v * ATLAS_SIZE >= ry && v * ATLAS_SIZE <= ry + rh, `${part.name} face ${face} uv outside ${part.skin[face]}`);
  }
});

// regions do not overlap and fit in the atlas
const names = Object.keys(REGIONS);
for (const a of names) {
  const [x, y, w, h] = REGIONS[a];
  assert.ok(x + w <= ATLAS_SIZE && y + h <= ATLAS_SIZE, `${a} leaves the atlas`);
  for (const b of names) if (a < b) {
    const [x2, y2, w2, h2] = REGIONS[b];
    assert.ok(x + w <= x2 || x2 + w2 <= x || y + h <= y2 || y2 + h2 <= y, `${a} overlaps ${b}`);
  }
}

// the atlas: every region is opaque, books of different Ages differ, one book paints the same twice
const kettle = paintBookAtlas({id: "kettle", cover: "#2f8a86", trim: "#d29a46"}), again = paintBookAtlas({id: "kettle", cover: "#2f8a86", trim: "#d29a46"});
const bough = paintBookAtlas({id: "bough", cover: "#6a8a3a", trim: "#e8b94a"});
for (const [name, [x, y, w, h]] of Object.entries(REGIONS)) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) assert.equal(kettle[((y + j) * ATLAS_SIZE + x + i) * 4 + 3], 255, `${name} has a clear texel`);
assert.deepEqual(kettle, again);
assert.notDeepEqual(kettle, bough);

// emblems: seven rows of seven, every one has some metal, the spares too
for (const [id, rows] of Object.entries({...EMBLEMS, spare: emblemOf("zzz"), spare2: emblemOf("a")})) {
  assert.equal(rows.length, 7, id); assert.ok(rows.every(r => r.length === 7), id); assert.ok(rows.join("").includes("#"), id);
}

// opening: the cover first, the panel last, closed and open at the ends, every share non-decreasing
assert.deepEqual(bookPose(0), {cover: 0, leaf2: 0, leaf1: 0, panel: 0});
assert.deepEqual(bookPose(1), {cover: 1, leaf2: 1, leaf1: 1, panel: 1});
let last = bookPose(0);
for (let t = 0; t <= 1.0001; t += 0.01) {
  const p = bookPose(t);
  for (const k of Object.keys(p)) assert.ok(p[k] >= last[k] - 1e-12, `${k} goes back at ${t}`);
  assert.ok(p.cover >= p.leaf2 && p.leaf2 >= p.leaf1 && p.leaf1 >= p.panel, `order at ${t}`);
  last = p;
}
// every turning part lands flat on the left: closed at its own height, open at the height of its stack slot
const turning = PARTS.filter(p => p.pivot);
for (const part of turning) {
  assert.deepEqual(turnOf(part, 0), {angle: 0, y: part.pivot[1]});
  const end = turnOf(part, 1);
  assert.ok(Math.abs(end.angle - Math.PI) < 1e-12 && end.y >= 0 && end.y < SIZE.h, `${part.name} lands at ${end.y}`);
}
// the left stack (cover, upper leaf, lower leaf) rises from the table in order
const land = name => turnOf(PARTS.find(p => p.name === name), 1).y;
assert.ok(land("cover") < land("leaf2") && land("leaf2") < land("leaf1"), "stack order");
// the picture is opaque
assert.ok(panelPixels({cover: "#2f8a86", trim: "#d29a46"}, 24, 15).every((v, i) => i % 4 !== 3 || v === 255));
assert.equal(makeNoise("a")(), makeNoise("a")());
// the picture sits in the middle of the right page's frame: the frame is one texel (one unit) wider than the picture on every side, on the page that is 8 by 12
{
  const [x0, z0, x1, z1] = PANEL_RECT, page = {x: 2, z: 1};  // the right page's corner in book units (bookmodel.js basePages)
  assert.deepEqual([x0 - page.x - 1, z0 - page.z - 1, x1 - page.x + 1, z1 - page.z + 1], [0, 0, FRAME_W, FRAME_H], "the frame hugs the picture");
  assert.ok(FRAME_W <= REGIONS.page_right[2] && FRAME_H < REGIONS.page_right[3], "the frame fits the page with room for the name bar under it");
  assert.ok((x1 - x0) * (z1 - z0) > 6 * 3.75 * 1.5, "the picture fills most of the right page, not a thumbnail at its head");
  const right = paintBookAtlas({id: "moon", cover: "#5a5a66", trim: "#e8e8f0"}), [rx, ry] = REGIONS.page_right;
  const px = (x, y) => right.slice(((ry + y) * ATLAS_SIZE + rx + x) * 4, ((ry + y) * ATLAS_SIZE + rx + x) * 4 + 3).join();
  assert.notEqual(px(0, 0), px(3, 3), "the frame edge differs from the picture area under it");
  const left = paintBookAtlas({id: "moon", cover: "#5a5a66", trim: "#e8e8f0"}), [lx, ly] = REGIONS.page_left;
  assert.ok([...Array(7).keys()].some(i => [...Array(7).keys()].some(j => EMBLEMS.moon[j][i] !== "." && left[((ly + 1 + j) * ATLAS_SIZE + lx + 1 + i) * 4] !== 236)), "the left page carries the Age's emblem");
}
// the picture is a landscape of its Age: a dark sky has stars and a bright disc, a lit sky has none of the stars
{
  const moonLook = {cover: "#5a5a66", trim: "#e8e8f0", look: {zenith: [0, 0, 0], horizon: [0.04, 0.04, 0.06]}}, day = {cover: "#2f8a86", trim: "#d29a46", look: {zenith: [0.3, 0.5, 0.9], horizon: [0.9, 0.9, 0.9]}};
  const stars = px => { let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] === 235 && px[i + 1] === 235 && px[i + 2] === 245) n++; return n; };
  assert.ok(stars(panelPixels(moonLook, 24, 28)) >= 3 && stars(panelPixels(day, 24, 28)) === 0, "the dark sky has white stars, the lit sky none");
  assert.notDeepEqual(panelPixels(moonLook, 24, 28), panelPixels(day, 24, 28), "every Age has its own picture");
}
console.log("books: ok");
