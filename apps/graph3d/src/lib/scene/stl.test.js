import {test} from "node:test";
import assert from "node:assert/strict";
import {forEachTriangle, triangleNormal, meshesToBinarySTL, meshesToAsciiSTL} from "./stl.js";

const tri = {positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])};
const quad = {positions: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2, 0, 2, 3])};

test("forEachTriangle counts indexed and non-indexed", () => {
  assert.equal(forEachTriangle([tri], () => {}), 1);
  assert.equal(forEachTriangle([tri, quad], () => {}), 3);
});

test("triangleNormal", () => {
  assert.deepEqual(triangleNormal(0, 0, 0, 1, 0, 0, 0, 1, 0), [0, 0, 1]);
  assert.deepEqual(triangleNormal(0, 0, 0, 1, 0, 0, 2, 0, 0), [0, 0, 0]);
});

test("binary STL layout", () => {
  const buf = meshesToBinarySTL([quad]);
  assert.equal(buf.byteLength, 84 + 100);
  const v = new DataView(buf);
  assert.equal(v.getUint32(80, true), 2);
  assert.equal(v.getFloat32(84 + 8, true), 1); // first normal z
  assert.equal(v.getFloat32(84 + 12 + 12, true), 1); // second vertex x
});

test("ascii STL", () => {
  const lines = meshesToAsciiSTL([tri]).split("\n");
  assert.equal(lines[1], "facet normal 0 0 1");
  assert.equal(lines.at(-1), "endsolid graph");
});
