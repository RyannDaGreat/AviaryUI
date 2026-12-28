// Mesh file formats for Penguin Sculpt: OBJ, STL (read + write) and GLB (write). Pure, no DOM; runs in Node too.
// All functions take and return MeshData: {positions: Float32Array V*3, indices: Uint32Array T*3,
// colors?: Float32Array V*3 linear 0..1, mask?: Float32Array V}.

const GENERATOR = 'Penguin Sculpt';

// sRGB transfer function constants (IEC 61966-2-1).
const SRGB_LINEAR_CUTOFF = 0.04045;      // sRGB value below which the curve is linear
const LINEAR_SRGB_CUTOFF = 0.0031308;    // linear value below which the curve is linear
const SRGB_LINEAR_SLOPE = 12.92;
const SRGB_GAMMA = 2.4;
const SRGB_OFFSET = 0.055;

// Text precision of written OBJ files.
const OBJ_POSITION_DECIMALS = 6;         // micro-units on a radius-1 model: well below visible detail
const OBJ_NORMAL_DECIMALS = 4;           // normals are unit vectors; 1e-4 is invisible in shading
const OBJ_COLOR_DECIMALS = 4;            // 1e-4 is finer than one 8-bit step (1/255)

// Binary STL layout (fixed by the format).
const STL_HEADER_BYTES = 80;
const STL_COUNT_BYTES = 4;
const STL_TRIANGLE_BYTES = 50;           // normal (12) + 3 vertices (36) + attribute byte count (2)

// glTF 2.0 binary constants (fixed by the spec).
const GLB_MAGIC = 0x46546c67;            // "glTF"
const GLB_VERSION = 2;
const GLB_HEADER_BYTES = 12;
const GLB_CHUNK_HEADER_BYTES = 8;
const GLB_CHUNK_JSON = 0x4e4f534a;       // "JSON"
const GLB_CHUNK_BIN = 0x004e4942;        // "BIN\0"
const GLB_ALIGN = 4;                     // chunks and bufferViews must start on 4-byte boundaries
const JSON_PAD_BYTE = 0x20;              // spec: pad the JSON chunk with spaces
const GL_FLOAT = 5126;
const GL_UNSIGNED_INT = 5125;
const GL_ARRAY_BUFFER = 34962;
const GL_ELEMENT_ARRAY_BUFFER = 34963;
const GL_TRIANGLES = 4;
const DEFAULT_ROUGHNESS = 0.5;           // matte-ish clay
const DEFAULT_METALNESS = 0;             // sculpt clay is not metal

/** Normal used for a vertex that touches no triangle area (a normal is undefined there; glTF needs unit length). */
const UNDEFINED_NORMAL = [0, 1, 0];

/**
 * Pure function. Converts one sRGB-encoded channel (0..1) to linear light.
 *
 * @param {number} c - sRGB value 0..1
 * @returns {number} Linear value 0..1
 *
 * @example srgbToLinear(0.5)  // 0.21404114048223255
 * @example srgbToLinear(1)    // 1
 */
export function srgbToLinear(c) {
  return c <= SRGB_LINEAR_CUTOFF ? c / SRGB_LINEAR_SLOPE : ((c + SRGB_OFFSET) / (1 + SRGB_OFFSET)) ** SRGB_GAMMA;
}

/**
 * Pure function. Converts one linear-light channel (0..1) to sRGB encoding.
 *
 * @param {number} c - Linear value 0..1
 * @returns {number} sRGB value 0..1
 *
 * @example linearToSrgb(0.21404114048223255) // ≈ 0.5
 * @example linearToSrgb(0.001)               // 0.01292
 */
export function linearToSrgb(c) {
  return c <= LINEAR_SRGB_CUTOFF ? c * SRGB_LINEAR_SLOPE : (1 + SRGB_OFFSET) * c ** (1 / SRGB_GAMMA) - SRGB_OFFSET;
}

/**
 * Pure function. Throws a clear Error if `mesh` is not valid MeshData (types, lengths, index range); returns the mesh.
 *
 * @param {object} mesh - Candidate MeshData
 * @returns {object} The same mesh
 *
 * @example validateMesh({positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2])}) // the same object
 * @example validateMesh({positions: new Float32Array(9), indices: new Uint32Array([0, 1, 3])}) // throws "index 3 out of range (3 vertices)"
 */
export function validateMesh(mesh) {
  const {positions, indices, colors, mask} = mesh ?? {};
  if (!(positions instanceof Float32Array)) throw new Error('MeshData.positions must be a Float32Array');
  if (!(indices instanceof Uint32Array)) throw new Error('MeshData.indices must be a Uint32Array');
  if (positions.length % 3) throw new Error(`MeshData.positions length ${positions.length} is not a multiple of 3`);
  if (indices.length % 3) throw new Error(`MeshData.indices length ${indices.length} is not a multiple of 3`);
  const vertexCount = positions.length / 3;
  if (colors !== undefined && !(colors instanceof Float32Array && colors.length === positions.length)) {
    throw new Error(`MeshData.colors must be a Float32Array of length ${positions.length}`);
  }
  if (mask !== undefined && !(mask instanceof Float32Array && mask.length === vertexCount)) {
    throw new Error(`MeshData.mask must be a Float32Array of length ${vertexCount}`);
  }
  for (let i = 0; i < indices.length; i++) {
    if (indices[i] >= vertexCount) throw new Error(`MeshData index ${indices[i]} out of range (${vertexCount} vertices)`);
  }
  return mesh;
}

/**
 * Pure function. Area-weighted per-vertex normals (sum of unnormalised face cross products, then normalised).
 * A vertex that touches no triangle area gets UNDEFINED_NORMAL (+Y).
 *
 * @param {Float32Array} positions - V*3 xyz
 * @param {Uint32Array} indices - T*3, counter-clockwise front faces
 * @returns {Float32Array} V*3 unit normals
 *
 * @example computeVertexNormals(new Float32Array([0,0,0, 1,0,0, 0,1,0]), new Uint32Array([0,1,2])) // Float32Array [0,0,1, 0,0,1, 0,0,1]
 */
export function computeVertexNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    normals[a] += nx; normals[a + 1] += ny; normals[a + 2] += nz;
    normals[b] += nx; normals[b + 1] += ny; normals[b + 2] += nz;
    normals[c] += nx; normals[c + 1] += ny; normals[c + 2] += nz;
  }
  for (let v = 0; v < normals.length; v += 3) {
    const length = Math.hypot(normals[v], normals[v + 1], normals[v + 2]);
    if (length > 0) { normals[v] /= length; normals[v + 1] /= length; normals[v + 2] /= length; }
    else normals.set(UNDEFINED_NORMAL, v);
  }
  return normals;
}

/**
 * Pure function. Axis-aligned bounding box of a position array.
 *
 * @param {Float32Array} positions - V*3 xyz, V >= 1
 * @returns {{min: number[], max: number[]}}
 *
 * @example meshBounds(new Float32Array([0,0,0, 2,-1,4])) // {min: [0,-1,0], max: [2,0,4]}
 */
export function meshBounds(positions) {
  if (positions.length < 3) throw new Error('meshBounds: mesh has no vertices');
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const value = positions[i + k];
      if (value < min[k]) min[k] = value;
      if (value > max[k]) max[k] = value;
    }
  }
  return {min, max};
}

/**
 * Pure function. Copy of `mesh` centred on its bounding-box centre and uniformly scaled so the farthest vertex is at
 * distance 1 (bounding sphere about that centre has radius 1). Colours and mask are copied unchanged.
 *
 * @param {object} mesh - MeshData
 * @returns {object} New MeshData (all arrays are fresh copies)
 *
 * @example normalizeMesh({positions: new Float32Array([0,0,0, 4,0,0, 0,4,0]), indices: new Uint32Array([0,1,2])}).positions
 *   // Float32Array [-0.707, -0.707, 0,  0.707, -0.707, 0,  -0.707, 0.707, 0] (centre [2,2,0], radius √8)
 */
export function normalizeMesh(mesh) {
  const {min, max} = meshBounds(mesh.positions);
  const centre = [0, 1, 2].map(k => (min[k] + max[k]) / 2);
  let radius = 0;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    radius = Math.max(radius, Math.hypot(mesh.positions[i] - centre[0], mesh.positions[i + 1] - centre[1], mesh.positions[i + 2] - centre[2]));
  }
  if (!(radius > 0) || !Number.isFinite(radius)) throw new Error(`normalizeMesh: cannot scale a mesh of radius ${radius}`);
  const positions = new Float32Array(mesh.positions.length);
  for (let i = 0; i < positions.length; i++) positions[i] = (mesh.positions[i] - centre[i % 3]) / radius;
  return withOptional({positions, indices: mesh.indices.slice()}, mesh.colors?.slice(), mesh.mask?.slice());
}

/**
 * Pure function. Adds the optional colors / mask fields to a MeshData only when they are defined.
 *
 * @example withOptional({positions, indices}, undefined, mask) // {positions, indices, mask}
 */
function withOptional(mesh, colors, mask) {
  if (colors) mesh.colors = colors;
  if (mask) mesh.mask = mask;
  return mesh;
}

/**
 * Pure function. Removes triangles with a repeated corner (zero area, no meaning, they break 2-manifold neighbour
 * searches) and vertices no triangle uses; renumbers indices. Vertex order is preserved.
 *
 * @param {object} mesh - MeshData
 * @returns {object} New MeshData
 *
 * @example compactMesh({positions: new Float32Array([0,0,0, 9,9,9, 1,0,0, 0,1,0]), indices: new Uint32Array([0,2,3, 0,0,2])})
 *   // {positions: [0,0,0, 1,0,0, 0,1,0], indices: [0,1,2]}
 */
export function compactMesh(mesh) {
  const {positions, indices, colors, mask} = mesh;
  const vertexCount = positions.length / 3;
  const kept = new Uint32Array(indices.length);
  let keptLength = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    if (a === b || b === c || a === c) continue;
    kept[keptLength++] = a; kept[keptLength++] = b; kept[keptLength++] = c;
  }
  const remap = new Int32Array(vertexCount).fill(-1);
  for (let i = 0; i < keptLength; i++) remap[kept[i]] = 0;
  let next = 0;
  for (let v = 0; v < vertexCount; v++) if (remap[v] === 0) remap[v] = next++;
  const out = {positions: new Float32Array(next * 3), indices: new Uint32Array(keptLength)};
  const outColors = colors && new Float32Array(next * 3), outMask = mask && new Float32Array(next);
  for (let v = 0; v < vertexCount; v++) {
    const n = remap[v];
    if (n < 0) continue;
    out.positions.set(positions.subarray(v * 3, v * 3 + 3), n * 3);
    if (outColors) outColors.set(colors.subarray(v * 3, v * 3 + 3), n * 3);
    if (outMask) outMask[n] = mask[v];
  }
  for (let i = 0; i < keptLength; i++) out.indices[i] = remap[kept[i]];
  return withOptional(out, outColors, outMask);
}

/**
 * Pure function. Parses a Wavefront OBJ file. Faces of any size are fan-triangulated; `v/vt/vn`, `v//vn` and negative
 * (relative) indices work; `v x y z r g b` vertex colours are read as sRGB and stored linear; all objects and groups are
 * merged. Vertices are welded by their `v` index. Unused vertices and zero-area (repeated-corner) triangles are dropped.
 *
 * @param {string} text - OBJ file contents
 * @returns {object} MeshData (colors only if the file has vertex colours)
 *
 * @example parseOBJ('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4').indices // Uint32Array [0,1,2, 0,2,3]
 * @example parseOBJ('v 0 0 0 1 0 0\nv 1 0 0 1 0 0\nv 0 1 0 1 0 0\nf -3 -2 -1').colors // Float32Array [1,0,0, 1,0,0, 1,0,0]
 */
export function parseOBJ(text) {
  const positions = [], colors = [], faces = [];
  let hasColors = false;
  const lines = text.replace(/\\\r?\n/g, ' ').split(/\r?\n/);
  const number = (token, lineNumber) => {
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error(`OBJ line ${lineNumber}: "${token}" is not a number`);
    return value;
  };
  for (let l = 0; l < lines.length; l++) {
    const line = lines[l].trim();
    if (line[0] !== 'v' && line[0] !== 'f') continue;
    const tokens = line.split(/\s+/);
    if (tokens[0] === 'v') {
      if (tokens.length < 4) throw new Error(`OBJ line ${l + 1}: vertex needs x y z`);
      positions.push(number(tokens[1], l + 1), number(tokens[2], l + 1), number(tokens[3], l + 1));
      const coloured = tokens.length >= 7; // `v x y z r g b`; a lone 4th number is the homogeneous w, ignored
      if (coloured) hasColors = true;
      colors.push(...(coloured ? [4, 5, 6].map(k => srgbToLinear(number(tokens[k], l + 1))) : [1, 1, 1]));
    } else if (tokens[0] === 'f') {
      if (tokens.length < 4) throw new Error(`OBJ line ${l + 1}: face needs at least 3 vertices`);
      const vertexCount = positions.length / 3;
      const corners = tokens.slice(1).map(token => {
        const index = parseInt(token, 10); // parseInt stops at the first "/", so v/vt/vn gives v
        if (!Number.isInteger(index) || index === 0) throw new Error(`OBJ line ${l + 1}: bad face index "${token}"`);
        return index < 0 ? vertexCount + index : index - 1;
      });
      for (let k = 1; k + 1 < corners.length; k++) faces.push(corners[0], corners[k], corners[k + 1]);
    }
  }
  if (faces.length === 0) throw new Error('OBJ file has no faces (point clouds and line drawings cannot be sculpted)');
  const vertexCount = positions.length / 3;
  for (const index of faces) {
    if (index < 0 || index >= vertexCount) throw new Error(`OBJ face index ${index + 1} out of range (${vertexCount} vertices)`);
  }
  const mesh = {positions: new Float32Array(positions), indices: new Uint32Array(faces)};
  if (hasColors) mesh.colors = new Float32Array(colors);
  return compactMesh(mesh);
}

/**
 * Pure function. Welds a triangle soup by exact float32 position (bit-identical xyz; -0 equals +0) using an
 * open-addressing hash table. Triangles that collapse (repeated corner) are dropped.
 *
 * @param {Float32Array} soup - T*9: three xyz corners per triangle
 * @returns {object} MeshData {positions, indices}
 *
 * @example weldSoup(new Float32Array([0,0,0, 1,0,0, 0,1,0,  1,0,0, 1,1,0, 0,1,0])).indices // Uint32Array [0,1,2, 1,3,2]
 */
export function weldSoup(soup) {
  const cornerCount = soup.length / 3;
  const bits = new Uint32Array(soup.buffer, soup.byteOffset, soup.length);
  let tableSize = 1;
  while (tableSize < cornerCount * 2) tableSize *= 2; // load factor <= 0.5 keeps probe chains short
  const table = new Int32Array(tableSize).fill(-1);
  const welded = new Uint32Array(soup.length); // float bits of welded positions
  const indices = new Uint32Array(cornerCount);
  const NEGATIVE_ZERO_BITS = 0x80000000;
  const HASH_PRIMES = [73856093, 19349663, 83492791]; // classic spatial-hash primes (Teschner et al. 2003)
  let vertexCount = 0;
  for (let c = 0; c < cornerCount; c++) {
    let x = bits[c * 3], y = bits[c * 3 + 1], z = bits[c * 3 + 2];
    if (x === NEGATIVE_ZERO_BITS) x = 0;
    if (y === NEGATIVE_ZERO_BITS) y = 0;
    if (z === NEGATIVE_ZERO_BITS) z = 0;
    let slot = (Math.imul(x, HASH_PRIMES[0]) ^ Math.imul(y, HASH_PRIMES[1]) ^ Math.imul(z, HASH_PRIMES[2])) & (tableSize - 1);
    for (;;) {
      const v = table[slot];
      if (v < 0) {
        table[slot] = vertexCount;
        welded[vertexCount * 3] = x; welded[vertexCount * 3 + 1] = y; welded[vertexCount * 3 + 2] = z;
        indices[c] = vertexCount++;
        break;
      }
      if (welded[v * 3] === x && welded[v * 3 + 1] === y && welded[v * 3 + 2] === z) { indices[c] = v; break; }
      slot = (slot + 1) & (tableSize - 1);
    }
  }
  const positions = new Float32Array(welded.buffer.slice(0, vertexCount * 12));
  return compactMesh({positions, indices});
}

/**
 * Pure function. Returns the bytes of an ArrayBuffer or typed-array view as a Uint8Array (no copy).
 *
 * @example asBytes(new ArrayBuffer(4)).length // 4
 */
function asBytes(data) {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  throw new Error('Expected an ArrayBuffer or typed array');
}

/**
 * Pure function. Parses a binary or ASCII STL file and welds its triangle soup into a connected mesh.
 * Binary is detected by its exact size (84 + 50·n bytes); ASCII must start with "solid" and contain "facet".
 * Winding is trusted; stored facet normals are ignored.
 *
 * @param {ArrayBuffer|Uint8Array} data - File bytes
 * @returns {object} MeshData {positions, indices}
 *
 * @example parseSTL(writeSTL(cubeMesh)).indices.length // 36 (12 triangles, 8 welded vertices)
 * @example parseSTL(new TextEncoder().encode('solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid')).positions.length // 9
 */
export function parseSTL(data) {
  const bytes = asBytes(data);
  const headerBytes = STL_HEADER_BYTES + STL_COUNT_BYTES;
  if (bytes.length >= headerBytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const triangleCount = view.getUint32(STL_HEADER_BYTES, true);
    if (bytes.length === headerBytes + STL_TRIANGLE_BYTES * triangleCount) return parseBinarySTL(view, triangleCount);
  }
  const text = new TextDecoder().decode(bytes);
  if (/^\s*solid/.test(text) && text.includes('facet')) return parseAsciiSTL(text);
  throw new Error(`Not an STL file: ${bytes.length} bytes is not 84 + 50·n (binary) and the text does not start with "solid" and contain "facet" (ASCII)`);
}

/**
 * Pure function. Binary STL body → welded MeshData.
 *
 * @example parseBinarySTL(new DataView(writeSTL(mesh)), 12) // MeshData
 */
function parseBinarySTL(view, triangleCount) {
  if (triangleCount === 0) throw new Error('STL file has no faces');
  const NORMAL_BYTES = 12;
  const soup = new Float32Array(triangleCount * 9);
  for (let t = 0; t < triangleCount; t++) {
    const base = STL_HEADER_BYTES + STL_COUNT_BYTES + t * STL_TRIANGLE_BYTES + NORMAL_BYTES;
    for (let k = 0; k < 9; k++) soup[t * 9 + k] = view.getFloat32(base + k * 4, true);
  }
  return checkedWeld(soup);
}

/**
 * Pure function. ASCII STL text → welded MeshData. Only the `vertex x y z` lines matter.
 *
 * @example parseAsciiSTL('solid\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet').indices // [0,1,2]
 */
function parseAsciiSTL(text) {
  const coordinates = [];
  for (const match of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) {
    for (let k = 1; k <= 3; k++) {
      const value = Number(match[k]);
      if (!Number.isFinite(value)) throw new Error(`ASCII STL: "${match[k]}" is not a number`);
      coordinates.push(value);
    }
  }
  if (coordinates.length === 0) throw new Error('STL file has no faces');
  if (coordinates.length % 9) throw new Error(`ASCII STL: ${coordinates.length / 3} vertices is not a multiple of 3`);
  return checkedWeld(new Float32Array(coordinates));
}

/**
 * Pure function. weldSoup that throws on non-finite coordinates or when every triangle collapses.
 *
 * @example checkedWeld(new Float32Array([0,0,0, 1,0,0, 0,1,0])).indices // [0,1,2]
 */
function checkedWeld(soup) {
  for (let i = 0; i < soup.length; i++) {
    if (!Number.isFinite(soup[i])) throw new Error(`STL coordinate ${i} is ${soup[i]}`);
  }
  const mesh = weldSoup(soup);
  if (mesh.indices.length === 0) throw new Error('STL file has only zero-area triangles');
  return mesh;
}

/**
 * Pure function. Writes a Wavefront OBJ: header comment, `v x y z [r g b]` (sRGB colours when the mesh has them),
 * area-weighted `vn` per vertex, and faces `f a//a b//b c//c`.
 *
 * @param {object} mesh - MeshData
 * @param {{name?: string}} [options] - Object name for the `o` line
 * @returns {string}
 *
 * @example writeOBJ({positions: new Float32Array([0,0,0, 1,0,0, 0,1,0]), indices: new Uint32Array([0,1,2])}, {name: 'tri'})
 *   // "# Penguin Sculpt\no tri\nv 0.000000 0.000000 0.000000\n...vn 0.0000 0.0000 1.0000\n...f 1//1 2//2 3//3\n"
 */
export function writeOBJ(mesh, {name = 'sculpt'} = {}) {
  const {positions, indices, colors} = validateMesh(mesh);
  const normals = computeVertexNormals(positions, indices);
  const lines = [`# ${GENERATOR}`, `o ${name}`];
  for (let i = 0; i < positions.length; i += 3) {
    let line = `v ${positions[i].toFixed(OBJ_POSITION_DECIMALS)} ${positions[i + 1].toFixed(OBJ_POSITION_DECIMALS)} ${positions[i + 2].toFixed(OBJ_POSITION_DECIMALS)}`;
    if (colors) line += ` ${linearToSrgb(colors[i]).toFixed(OBJ_COLOR_DECIMALS)} ${linearToSrgb(colors[i + 1]).toFixed(OBJ_COLOR_DECIMALS)} ${linearToSrgb(colors[i + 2]).toFixed(OBJ_COLOR_DECIMALS)}`;
    lines.push(line);
  }
  for (let i = 0; i < normals.length; i += 3) {
    lines.push(`vn ${normals[i].toFixed(OBJ_NORMAL_DECIMALS)} ${normals[i + 1].toFixed(OBJ_NORMAL_DECIMALS)} ${normals[i + 2].toFixed(OBJ_NORMAL_DECIMALS)}`);
  }
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] + 1, b = indices[t + 1] + 1, c = indices[t + 2] + 1;
    lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
  }
  return lines.join('\n') + '\n';
}

/**
 * Pure function. Writes a binary STL with unit face normals (zero normal for zero-area faces, as the format allows).
 *
 * @param {object} mesh - MeshData
 * @returns {ArrayBuffer} 84 + 50·T bytes
 *
 * @example writeSTL({positions: new Float32Array([0,0,0, 1,0,0, 0,1,0]), indices: new Uint32Array([0,1,2])}).byteLength // 134
 */
export function writeSTL(mesh) {
  const {positions, indices} = validateMesh(mesh);
  const triangleCount = indices.length / 3;
  const buffer = new ArrayBuffer(STL_HEADER_BYTES + STL_COUNT_BYTES + STL_TRIANGLE_BYTES * triangleCount);
  const view = new DataView(buffer);
  new Uint8Array(buffer).set(new TextEncoder().encode(`${GENERATOR} binary STL`.slice(0, STL_HEADER_BYTES)));
  view.setUint32(STL_HEADER_BYTES, triangleCount, true);
  for (let t = 0; t < triangleCount; t++) {
    const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    const values = [nx / length, ny / length, nz / length,
      positions[a], positions[a + 1], positions[a + 2], positions[b], positions[b + 1], positions[b + 2], positions[c], positions[c + 1], positions[c + 2]];
    const base = STL_HEADER_BYTES + STL_COUNT_BYTES + t * STL_TRIANGLE_BYTES;
    for (let k = 0; k < values.length; k++) view.setFloat32(base + k * 4, values[k], true);
  }
  return buffer;
}

/**
 * Pure function. Rounds n up to a multiple of GLB_ALIGN.
 *
 * @example align4(13) // 16
 */
function align4(n) {
  return Math.ceil(n / GLB_ALIGN) * GLB_ALIGN;
}

/**
 * Pure function. Writes a glTF 2.0 binary (.glb) by hand: one mesh with one triangle primitive (POSITION with min/max,
 * area-weighted NORMAL, COLOR_0 float vec3 when the mesh has colours, UNSIGNED_INT indices), one metallic-roughness
 * material, one node, one scene. Colours stay linear, as glTF requires.
 *
 * @param {object} mesh - MeshData
 * @param {{name?: string, baseColor?: number[], roughness?: number, metalness?: number}} [options] - baseColor is linear rgb
 * @returns {ArrayBuffer}
 *
 * @example new DataView(writeGLB(cubeMesh, {name: 'cube'})).getUint32(0, true) === 0x46546c67 // true ("glTF")
 */
export function writeGLB(mesh, {name = 'sculpt', baseColor = [1, 1, 1], roughness = DEFAULT_ROUGHNESS, metalness = DEFAULT_METALNESS} = {}) {
  const {positions, indices, colors} = validateMesh(mesh);
  if (indices.length === 0) throw new Error('writeGLB: mesh has no triangles');
  const {min, max} = meshBounds(positions);
  const vertexCount = positions.length / 3;
  const arrays = [positions, computeVertexNormals(positions, indices), ...(colors ? [colors] : []), indices];
  const bufferViews = [], accessors = [];
  let byteOffset = 0;
  arrays.forEach((array, i) => {
    const isIndices = i === arrays.length - 1;
    bufferViews.push({buffer: 0, byteOffset, byteLength: array.byteLength, target: isIndices ? GL_ELEMENT_ARRAY_BUFFER : GL_ARRAY_BUFFER});
    accessors.push(isIndices
      ? {bufferView: i, componentType: GL_UNSIGNED_INT, count: array.length, type: 'SCALAR'}
      : {bufferView: i, componentType: GL_FLOAT, count: vertexCount, type: 'VEC3'});
    byteOffset = align4(byteOffset + array.byteLength);
  });
  Object.assign(accessors[0], {min, max});
  const attributes = {POSITION: 0, NORMAL: 1, ...(colors ? {COLOR_0: 2} : {})};
  const gltf = {
    asset: {version: '2.0', generator: GENERATOR},
    scene: 0,
    scenes: [{nodes: [0]}],
    nodes: [{mesh: 0, name}],
    meshes: [{name, primitives: [{attributes, indices: accessors.length - 1, material: 0, mode: GL_TRIANGLES}]}],
    materials: [{name: `${name} material`, pbrMetallicRoughness: {baseColorFactor: [...baseColor, 1], metallicFactor: metalness, roughnessFactor: roughness}}],
    buffers: [{byteLength: byteOffset}],
    bufferViews,
    accessors,
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonChunkLength = align4(jsonBytes.length);
  const totalLength = GLB_HEADER_BYTES + GLB_CHUNK_HEADER_BYTES + jsonChunkLength + GLB_CHUNK_HEADER_BYTES + byteOffset;
  const out = new ArrayBuffer(totalLength);
  const view = new DataView(out), bytes = new Uint8Array(out);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, GLB_VERSION, true);
  view.setUint32(8, totalLength, true);
  view.setUint32(GLB_HEADER_BYTES, jsonChunkLength, true);
  view.setUint32(GLB_HEADER_BYTES + 4, GLB_CHUNK_JSON, true);
  const jsonStart = GLB_HEADER_BYTES + GLB_CHUNK_HEADER_BYTES;
  bytes.set(jsonBytes, jsonStart);
  bytes.fill(JSON_PAD_BYTE, jsonStart + jsonBytes.length, jsonStart + jsonChunkLength);
  const binHeader = jsonStart + jsonChunkLength;
  view.setUint32(binHeader, byteOffset, true);
  view.setUint32(binHeader + 4, GLB_CHUNK_BIN, true);
  arrays.forEach((array, i) => bytes.set(new Uint8Array(array.buffer, array.byteOffset, array.byteLength), binHeader + GLB_CHUNK_HEADER_BYTES + bufferViews[i].byteOffset));
  return out;
}
