/**
 * The Penguin Sprite project file (.penguin-sprite.json): ProjectData (see ../composite.js) as JSON. Typed arrays are
 * stored as base64 of zlib-compressed little-endian bytes:
 *   {format: "penguin-sprite", version: 1, name, width, height, palette, layers, frames, tags,
 *    tileset: {tileWidth, tileHeight, tiles: [b64]} | null,
 *    cels: {"<layer>:<frame>": {type: "u32" | "i32", data: b64}}}
 */
import {zlibSync, unzlibSync} from "fflate";
import {gridSize} from "../composite.js";

export const PROJECT_FORMAT = "penguin-sprite";
export const PROJECT_VERSION = 1;
const BASE64_CHUNK = 0x8000; // bytes per String.fromCharCode call: spreading a whole array overflows the call stack
const LITTLE_ENDIAN = new Uint8Array(Uint32Array.of(1).buffer)[0] === 1;
const ARRAY_TYPES = {u32: Uint32Array, i32: Int32Array};
const CEL_TYPE = {pixels: "u32", tiles: "i32"};

/**
 * Pure function. Base64 of bytes, chunked so large arrays work in browsers and node.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 *
 * @example bytesToBase64(Uint8Array.of(104, 105)) // "aGk="
 */
export function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + BASE64_CHUNK));
  return btoa(binary);
}

/**
 * Pure function. Bytes from base64. Throws on invalid base64.
 *
 * @param {string} text
 * @returns {Uint8Array}
 *
 * @example base64ToBytes("aGk=") // Uint8Array [104, 105]
 */
export function base64ToBytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Pure function. The little-endian bytes of a 32-bit typed array (a view on little-endian machines, a copy otherwise).
 *
 * @param {Uint32Array|Int32Array} array
 * @returns {Uint8Array} (4*length) bytes
 *
 * @example littleEndianBytes(Uint32Array.of(0x04030201)) // Uint8Array [1, 2, 3, 4]
 */
function littleEndianBytes(array) {
  const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  if (LITTLE_ENDIAN) return bytes;
  const out = new DataView(new ArrayBuffer(array.byteLength));
  array.forEach((v, i) => out.setUint32(i * 4, v >>> 0, true));
  return new Uint8Array(out.buffer);
}

/**
 * Pure function. A 32-bit typed array from little-endian bytes. Throws when the byte count is not a multiple of 4.
 *
 * @param {Uint8Array} bytes @param {"u32"|"i32"} type
 * @returns {Uint32Array|Int32Array}
 *
 * @example arrayFromLittleEndian(Uint8Array.of(255, 255, 255, 255), "i32") // Int32Array [-1]
 */
function arrayFromLittleEndian(bytes, type) {
  if (bytes.length % 4) throw new Error(`Project file: ${bytes.length} bytes is not a whole number of 32-bit values`);
  const Type = ARRAY_TYPES[type];
  if (LITTLE_ENDIAN) return new Type(bytes.slice().buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Type.from({length: bytes.length / 4}, (_, i) => (type === "u32" ? view.getUint32(i * 4, true) : view.getInt32(i * 4, true)));
}

/**
 * Pure function. A typed array as base64 of its compressed little-endian bytes.
 *
 * @param {Uint32Array|Int32Array} array
 * @returns {string}
 *
 * @example decodeArray(encodeArray(Uint32Array.of(1, 2)), "u32") // Uint32Array [1, 2]
 */
export function encodeArray(array) {
  return bytesToBase64(zlibSync(littleEndianBytes(array)));
}

/**
 * Pure function. Inverse of encodeArray. Throws on corrupt data.
 *
 * @param {string} text @param {"u32"|"i32"} type
 * @returns {Uint32Array|Int32Array}
 *
 * @example decodeArray(encodeArray(Int32Array.of(-1, 7)), "i32") // Int32Array [-1, 7]
 */
export function decodeArray(text, type) {
  return arrayFromLittleEndian(unzlibSync(base64ToBytes(text)), type);
}

/**
 * Pure function. Check that a ProjectData is consistent; throws a clear Error on the first problem.
 * Checks sizes (pixels cels width*height, tiles cels cols*rows, tiles tileWidth*tileHeight), layer kinds, cel array
 * types and that every cel key names an existing layer and frame.
 *
 * @param {object} project - ProjectData
 * @returns {object} the same project
 *
 * @example validateProject({name: "a", width: 1, height: 1, palette: [], layers: [], frames: [{duration: 100}], tags: [], cels: {}, tileset: null}) // the same object
 * @example validateProject({name: "a", width: 2, height: 1, palette: [], layers: [{name: "a", kind: "pixels"}], frames: [{duration: 100}], tags: [], cels: {"0:0": new Uint32Array(1)}, tileset: null})
 * // throws Error('Cel "0:0" has 1 values, expected 2 (2x1 pixels)')
 */
export function validateProject(project) {
  const {width, height, layers, frames, tileset, cels} = project;
  const isSize = n => Number.isInteger(n) && n > 0;
  if (typeof project.name !== "string") throw new Error(`Project "name" must be a string, got ${project.name}`);
  if (!isSize(width) || !isSize(height)) throw new Error(`Project size must be positive integers, got ${width}x${height}`);
  for (const key of ["palette", "layers", "frames", "tags"]) if (!Array.isArray(project[key])) throw new Error(`Project "${key}" must be an array`);
  if (!cels || typeof cels !== "object") throw new Error(`Project "cels" must be an object`);
  if (tileset) {
    if (!isSize(tileset.tileWidth) || !isSize(tileset.tileHeight)) throw new Error(`Tile size must be positive integers, got ${tileset.tileWidth}x${tileset.tileHeight}`);
    tileset.tiles.forEach((tile, i) => {
      if (!(tile instanceof Uint32Array)) throw new Error(`Tile ${i + 1} must be a Uint32Array`);
      if (tile.length !== tileset.tileWidth * tileset.tileHeight) throw new Error(`Tile ${i + 1} has ${tile.length} pixels, expected ${tileset.tileWidth * tileset.tileHeight}`);
    });
  }
  layers.forEach((layer, i) => {
    if (!(layer.kind in CEL_TYPE)) throw new Error(`Layer ${i} ("${layer.name}") has unknown kind "${layer.kind}"`);
    if (layer.kind === "tiles" && !tileset) throw new Error(`Layer ${i} ("${layer.name}") is a tiles layer but the project has no tileset`);
  });
  for (const [key, cel] of Object.entries(cels)) {
    const match = key.match(/^(\d+):(\d+)$/);
    if (!match) throw new Error(`Cel key "${key}" is not "<layer>:<frame>"`);
    const [layer, frame] = [Number(match[1]), Number(match[2])];
    if (layer >= layers.length) throw new Error(`Cel "${key}" names layer ${layer}, but there are ${layers.length} layers`);
    if (frame >= frames.length) throw new Error(`Cel "${key}" names frame ${frame}, but there are ${frames.length} frames`);
    const kind = layers[layer].kind;
    if (!(cel instanceof ARRAY_TYPES[CEL_TYPE[kind]])) throw new Error(`Cel "${key}" of a ${kind} layer must be a ${ARRAY_TYPES[CEL_TYPE[kind]].name}`);
    const {cols, rows} = kind === "tiles" ? gridSize(width, height, tileset) : {cols: width, rows: height};
    if (cel.length !== cols * rows) throw new Error(`Cel "${key}" has ${cel.length} values, expected ${cols * rows} (${cols}x${rows} ${kind})`);
  }
  return project;
}

/**
 * Pure function. A project as project-file JSON text. Validates first, so a broken project fails at save time.
 *
 * @param {object} project - ProjectData
 * @returns {string}
 *
 * @example
 * serializeProject({name: "dot", width: 1, height: 1, palette: ["#ff0000"], layers: [{name: "L1", kind: "pixels", visible: true, opacity: 1}],
 *   frames: [{duration: 100}], tags: [], cels: {"0:0": Uint32Array.of(0xff0000ff)}, tileset: null})
 * // '{"format":"penguin-sprite","version":1,"name":"dot",...,"cels":{"0:0":{"type":"u32","data":"eJz7..."}}}'
 */
export function serializeProject(project) {
  const {name, width, height, palette, layers, frames, tags, tileset, cels} = validateProject(project);
  return JSON.stringify({
    format: PROJECT_FORMAT, version: PROJECT_VERSION, name, width, height, palette, layers, frames, tags,
    tileset: tileset ? {tileWidth: tileset.tileWidth, tileHeight: tileset.tileHeight, tiles: tileset.tiles.map(encodeArray)} : null,
    cels: Object.fromEntries(Object.entries(cels).map(([key, cel]) => [key, {type: CEL_TYPE[layers[Number(key.split(":")[0])].kind], data: encodeArray(cel)}])),
  });
}

/**
 * Pure function. ProjectData from project-file JSON text. Throws a clear Error on a wrong format, a newer version or
 * inconsistent data (see validateProject).
 *
 * @param {string} text
 * @returns {object} ProjectData
 *
 * @example parseProject(serializeProject(project)) // a deep copy of project (typed arrays equal element by element)
 * @example parseProject('{"format": "other"}') // throws Error('Not a Penguin Sprite project (format "other")')
 */
export function parseProject(text) {
  const data = JSON.parse(text);
  if (data?.format !== PROJECT_FORMAT) throw new Error(`Not a Penguin Sprite project (format "${data?.format}")`);
  if (data.version !== PROJECT_VERSION) throw new Error(`Project file version ${data.version} is not supported (this app reads version ${PROJECT_VERSION})`);
  const {name, width, height, palette, layers, frames, tags, tileset} = data;
  if (!data.cels || typeof data.cels !== "object") throw new Error(`Project "cels" must be an object`);
  const cels = Object.fromEntries(Object.entries(data.cels).map(([key, cel]) => {
    if (!(cel?.type in ARRAY_TYPES)) throw new Error(`Cel "${key}" has unknown type "${cel?.type}"`);
    return [key, decodeArray(cel.data, cel.type)];
  }));
  if (tileset && !Array.isArray(tileset.tiles)) throw new Error(`Tileset "tiles" must be an array`);
  return validateProject({
    name, width, height, palette, layers, frames, tags, cels,
    tileset: tileset ? {tileWidth: tileset.tileWidth, tileHeight: tileset.tileHeight, tiles: tileset.tiles.map(t => decodeArray(t, "u32"))} : null,
  });
}
