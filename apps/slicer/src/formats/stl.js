/**
 * STL reader and writers (binary and ASCII). Pure JS, no DOM, no Node APIs.
 * Binary layout: 80 byte header, uint32 triangle count, then per triangle 12 float32 (normal, 3 vertices) + uint16 attribute = 50 bytes.
 */
import {assertSoup, FLOATS_PER_TRIANGLE} from "./mesh.js";

const BINARY_HEADER_BYTES = 80;
const BINARY_COUNT_BYTES = 4;
const BINARY_TRIANGLE_BYTES = 50; // 12 float32 + uint16 attribute (fixed by the STL format)
const BINARY_NORMAL_BYTES = 12;
const WRITER_HEADER = "Penguin Slicer STL";
const ASCII_VERTEX = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;

/**
 * Pure function. Decides binary vs ASCII by the file size (a binary file is exactly 84 + 50 * count bytes), never by the word "solid"
 * (many binary exporters start their header with "solid").
 * @param {ArrayBuffer} buffer
 * @returns {boolean} true if the size matches the binary layout
 * @example isBinaryStl(writeStl(new Float32Array(9))) // true
 */
export function isBinaryStl(buffer) {
  if (buffer.byteLength < BINARY_HEADER_BYTES + BINARY_COUNT_BYTES) return false;
  const count = new DataView(buffer).getUint32(BINARY_HEADER_BYTES, true);
  return BINARY_HEADER_BYTES + BINARY_COUNT_BYTES + count * BINARY_TRIANGLE_BYTES === buffer.byteLength;
}

/**
 * Pure function. Parses a binary or ASCII STL. Throws on malformed or empty files.
 * @param {ArrayBuffer} buffer
 * @returns {Float32Array} (9n) triangle soup
 * @example parseStl(writeStl(new Float32Array([0,0,0, 1,0,0, 0,1,0]))).length // 9
 */
export function parseStl(buffer) {
  const tri = isBinaryStl(buffer) ? parseBinaryStl(buffer) : parseAsciiStl(new TextDecoder().decode(buffer));
  if (tri.length === 0) throw new Error("STL contains no triangles");
  return assertSoup(tri);
}

/**
 * Pure function. Reads the binary layout (the declared count has been validated against the size).
 * @param {ArrayBuffer} buffer
 * @returns {Float32Array} (9n)
 * @example parseBinaryStl(writeStl(tri)) // tri
 */
export function parseBinaryStl(buffer) {
  const view = new DataView(buffer);
  const count = view.getUint32(BINARY_HEADER_BYTES, true);
  const tri = new Float32Array(count * FLOATS_PER_TRIANGLE);
  let offset = BINARY_HEADER_BYTES + BINARY_COUNT_BYTES;
  for (let t = 0; t < count; t++) {
    const base = offset + BINARY_NORMAL_BYTES;
    for (let k = 0; k < FLOATS_PER_TRIANGLE; k++) tri[t * FLOATS_PER_TRIANGLE + k] = view.getFloat32(base + k * 4, true);
    offset += BINARY_TRIANGLE_BYTES;
  }
  return tri;
}

/**
 * Pure function. Reads an ASCII STL (every "vertex x y z" line; normals are ignored; several solids are concatenated).
 * @param {string} text
 * @returns {Float32Array} (9n)
 * @example parseAsciiStl("solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid a").length // 9
 */
export function parseAsciiStl(text) {
  if (!/^\s*solid/i.test(text)) throw new Error("not an STL file: neither binary size nor an ASCII 'solid' header");
  const values = [];
  for (const m of text.matchAll(ASCII_VERTEX)) {
    for (let k = 1; k <= 3; k++) {
      const v = Number(m[k]);
      if (!Number.isFinite(v)) throw new Error(`bad STL vertex coordinate "${m[k]}"`);
      values.push(v);
    }
  }
  if (values.length % FLOATS_PER_TRIANGLE !== 0) throw new Error(`ASCII STL has ${values.length / 3} vertices, not a multiple of 3`);
  return Float32Array.from(values);
}

/**
 * Pure function. Unit normal of triangle starting at float offset `i`, as 3 numbers (0,0,0 if degenerate).
 * @param {Float32Array} tri
 * @param {number} i float offset of the triangle
 * @returns {number[]} [nx, ny, nz]
 * @example triangleNormalAt(new Float32Array([0,0,0, 1,0,0, 0,1,0]), 0) // [0, 0, 1]
 */
function triangleNormalAt(tri, i) {
  const [ux, uy, uz] = [tri[i + 3] - tri[i], tri[i + 4] - tri[i + 1], tri[i + 5] - tri[i + 2]];
  const [vx, vy, vz] = [tri[i + 6] - tri[i], tri[i + 7] - tri[i + 1], tri[i + 8] - tri[i + 2]];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const len = Math.hypot(...n);
  return len === 0 ? [0, 0, 0] : n.map(v => v / len);
}

/**
 * Pure function. Serialises a soup as binary STL.
 * @param {Float32Array} triangles (9n)
 * @returns {ArrayBuffer} 84 + 50 n bytes
 * @example writeStl(new Float32Array(18)).byteLength // 184
 */
export function writeStl(triangles) {
  assertSoup(triangles);
  const count = triangles.length / FLOATS_PER_TRIANGLE;
  const buffer = new ArrayBuffer(BINARY_HEADER_BYTES + BINARY_COUNT_BYTES + count * BINARY_TRIANGLE_BYTES);
  const view = new DataView(buffer);
  new Uint8Array(buffer).set(new TextEncoder().encode(WRITER_HEADER));
  view.setUint32(BINARY_HEADER_BYTES, count, true);
  let offset = BINARY_HEADER_BYTES + BINARY_COUNT_BYTES;
  for (let t = 0; t < count; t++) {
    const i = t * FLOATS_PER_TRIANGLE;
    const normal = triangleNormalAt(triangles, i);
    for (let k = 0; k < 3; k++) view.setFloat32(offset + k * 4, normal[k], true);
    for (let k = 0; k < FLOATS_PER_TRIANGLE; k++) view.setFloat32(offset + BINARY_NORMAL_BYTES + k * 4, triangles[i + k], true);
    offset += BINARY_TRIANGLE_BYTES;
  }
  return buffer;
}

/**
 * Pure function. Serialises a soup as ASCII STL (round-trips float32 exactly: 9 significant digits).
 * @param {Float32Array} triangles (9n)
 * @param {string} [name] solid name
 * @returns {string}
 * @example writeStlAscii(new Float32Array([0,0,0, 1,0,0, 0,1,0]), "tri").startsWith("solid tri") // true
 */
export function writeStlAscii(triangles, name = "model") {
  assertSoup(triangles);
  const lines = [`solid ${name}`];
  for (let i = 0; i < triangles.length; i += FLOATS_PER_TRIANGLE) {
    lines.push(`facet normal ${triangleNormalAt(triangles, i).join(" ")}`, "outer loop");
    for (let v = 0; v < 3; v++) lines.push(`vertex ${triangles[i + v * 3]} ${triangles[i + v * 3 + 1]} ${triangles[i + v * 3 + 2]}`);
    lines.push("endloop", "endfacet");
  }
  lines.push(`endsolid ${name}`);
  return lines.join("\n") + "\n";
}
