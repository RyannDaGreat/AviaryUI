// The Penguin Sculpt save file (.psculpt): mesh + app state, gzip-compressed, lossless.
//
// Layout:  "PSCULPT1" (8 ASCII bytes)  then  gzip( inner )
// inner:   uint32 LE JSON length | JSON header | zero padding to 4 bytes |
//          positions Float32 V*3 | indices Uint32 T*3 | colors Float32 V*3 (if hasColors) | mask Float32 V (if hasMask)
// JSON header: {version: 1, vertexCount, triangleCount, hasColors, hasMask, state}
// Arrays are little-endian (typed arrays are written raw; checked below).

import {validateMesh} from './mesh-formats.js';

export const SESSION_EXTENSION = '.psculpt';
const MAGIC = 'PSCULPT1';
const VERSION = 1;
const LENGTH_PREFIX_BYTES = 4;
const ALIGN = 4;                       // Float32/Uint32 views need 4-byte aligned offsets
const IS_LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

/**
 * Query. Throws if this platform stores typed arrays big-endian (the format writes them raw, little-endian).
 *
 * @example requireLittleEndian() // undefined on x86 / ARM
 */
function requireLittleEndian() {
  if (!IS_LITTLE_ENDIAN) throw new Error('.psculpt needs a little-endian platform');
}

/**
 * Pure function. Rounds n up to a multiple of ALIGN.
 *
 * @example align4(13) // 16
 */
function align4(n) {
  return Math.ceil(n / ALIGN) * ALIGN;
}

/**
 * Near-pure function (runs the platform's async gzip stream; output is deterministic). Pipes bytes through a
 * CompressionStream or DecompressionStream and collects the result.
 *
 * @param {Uint8Array} bytes - Input
 * @param {CompressionStream|DecompressionStream} transform - e.g. new CompressionStream('gzip')
 * @returns {Promise<Uint8Array>}
 *
 * @example await pipeBytes(new TextEncoder().encode('hi'), new CompressionStream('gzip')) // Uint8Array(22) [31, 139, ...]
 */
async function pipeBytes(bytes, transform) {
  const stream = new Blob([bytes]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Near-pure function (async gzip stream). Encodes a mesh and the app's JSON-serialisable state as .psculpt bytes.
 *
 * @param {{mesh: object, state: unknown}} session - MeshData and app state (camera, material, brush settings…)
 * @returns {Promise<Uint8Array>}
 *
 * @example await encodeSession({mesh: cube, state: {camera: {fov: 50}}}) // Uint8Array starting with "PSCULPT1"
 */
export async function encodeSession({mesh, state}) {
  requireLittleEndian();
  const {positions, indices, colors, mask} = validateMesh(mesh);
  if (state === undefined) throw new Error('encodeSession: state is undefined (pass null or an object)');
  const header = {version: VERSION, vertexCount: positions.length / 3, triangleCount: indices.length / 3,
    hasColors: Boolean(colors), hasMask: Boolean(mask), state};
  const json = new TextEncoder().encode(JSON.stringify(header));
  const arrays = [positions, indices, ...(colors ? [colors] : []), ...(mask ? [mask] : [])];
  const dataStart = align4(LENGTH_PREFIX_BYTES + json.length);
  const inner = new Uint8Array(dataStart + arrays.reduce((sum, array) => sum + array.byteLength, 0));
  new DataView(inner.buffer).setUint32(0, json.length, true);
  inner.set(json, LENGTH_PREFIX_BYTES);
  let offset = dataStart;
  for (const array of arrays) {
    inner.set(new Uint8Array(array.buffer, array.byteOffset, array.byteLength), offset);
    offset += array.byteLength;
  }
  const compressed = await pipeBytes(inner, new CompressionStream('gzip'));
  const out = new Uint8Array(MAGIC.length + compressed.length);
  out.set(new TextEncoder().encode(MAGIC));
  out.set(compressed, MAGIC.length);
  return out;
}

/**
 * Near-pure function (async gzip stream). Decodes .psculpt bytes. Verifies magic, version and every length, and
 * throws a clear Error on any mismatch. Arrays come back bit-identical to what was encoded.
 *
 * @param {Uint8Array|ArrayBuffer} bytes - File contents
 * @returns {Promise<{mesh: object, state: unknown}>}
 *
 * @example (await decodeSession(await encodeSession({mesh: cube, state: {a: 1}}))).state // {a: 1}
 */
export async function decodeSession(bytes) {
  requireLittleEndian();
  const data = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  if (!(data instanceof Uint8Array)) throw new Error('decodeSession: expected a Uint8Array or ArrayBuffer');
  if (data.length < MAGIC.length || new TextDecoder().decode(data.subarray(0, MAGIC.length)) !== MAGIC) {
    throw new Error(`Not a Penguin Sculpt session: missing "${MAGIC}" magic bytes`);
  }
  const inner = await pipeBytes(data.subarray(MAGIC.length), new DecompressionStream('gzip'));
  if (inner.length < LENGTH_PREFIX_BYTES) throw new Error('Session is truncated: no header');
  const jsonLength = new DataView(inner.buffer, inner.byteOffset).getUint32(0, true);
  if (LENGTH_PREFIX_BYTES + jsonLength > inner.length) throw new Error(`Session is truncated: header claims ${jsonLength} JSON bytes`);
  const header = JSON.parse(new TextDecoder().decode(inner.subarray(LENGTH_PREFIX_BYTES, LENGTH_PREFIX_BYTES + jsonLength)));
  if (header.version !== VERSION) throw new Error(`Unsupported session version ${header.version} (this app reads version ${VERSION})`);
  const {vertexCount, triangleCount, hasColors, hasMask, state} = header;
  for (const [key, value] of Object.entries({vertexCount, triangleCount})) {
    if (!Number.isInteger(value) || value < 0) throw new Error(`Session header ${key} is ${value}, expected a non-negative integer`);
  }
  const sizes = [vertexCount * 3, triangleCount * 3, hasColors ? vertexCount * 3 : 0, hasMask ? vertexCount : 0];
  const dataStart = align4(LENGTH_PREFIX_BYTES + jsonLength);
  const expectedLength = dataStart + sizes.reduce((sum, n) => sum + n * 4, 0);
  if (inner.length !== expectedLength) throw new Error(`Session size mismatch: ${inner.length} bytes, header implies ${expectedLength}`);
  let offset = inner.byteOffset + dataStart;
  const take = (Type, n) => { const array = new Type(inner.buffer, offset, n).slice(); offset += n * 4; return array; };
  const mesh = {positions: take(Float32Array, sizes[0]), indices: take(Uint32Array, sizes[1])};
  if (hasColors) mesh.colors = take(Float32Array, sizes[2]);
  if (hasMask) mesh.mask = take(Float32Array, sizes[3]);
  return {mesh: validateMesh(mesh), state};
}
