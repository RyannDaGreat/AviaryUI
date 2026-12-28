/**
 * The .pfluid scene file: gzip of [magic "PFLD1\n"][u32 header length][header JSON][half-float field data].
 * The header holds the parameters, brush, emitters and the demo id (so a saved demo keeps its animation), plus the
 * size and byte offset of each field.
 */
import {Float16Array} from "@petamoriken/float16";

const MAGIC = "PFLD1\n";
const FIELDS = [["velocity", 2], ["dyeA", 4], ["dyeB", 4], ["dyeC", 4], ["obstacle", 1]];  // name, channels kept on disk

/**
 * Command (reads GPU state through the caller's fields). Pack a scene into a gzip blob.
 *
 * @param {Object} meta - {params, brush, emitters, demo}
 * @param {Object} fields - Fluid.exportFields(): name -> {width, height, data: Float32Array RGBA}
 * @returns {Promise<Blob>}
 */
export async function encodeScene(meta, fields) {
  const layout = [];
  const chunks = [];
  let offset = 0;
  for (const [name, channels] of FIELDS) {
    const {width, height, data} = fields[name];
    const half = new Float16Array(width * height * channels);
    for (let i = 0, n = width * height; i < n; i++) for (let c = 0; c < channels; c++) half[i * channels + c] = data[i * 4 + c];
    layout.push({name, width, height, channels, offset, bytes: half.byteLength});
    chunks.push(new Uint8Array(half.buffer));
    offset += half.byteLength;
  }
  const header = new TextEncoder().encode(JSON.stringify({...meta, fields: layout}));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, header.byteLength, true);
  const raw = new Blob([MAGIC, length, header, ...chunks]);
  return new Response(raw.stream().pipeThrough(new CompressionStream("gzip"))).blob();
}

/**
 * Query. Unpack a .pfluid file.
 *
 * @param {Blob} file
 * @returns {Promise<{meta: Object, fields: Object}>} fields as for Fluid.importFields
 * @throws {Error} When the file is not a Penguin Fluid scene.
 */
export async function decodeScene(file) {
  let buffer;
  try {
    buffer = await new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  } catch (error) {
    throw new Error(`${file.name ?? "This file"} is not a Penguin Fluid scene (.pfluid): it is not a gzip file (${error.message}).`);
  }
  const bytes = new Uint8Array(buffer);
  if (new TextDecoder().decode(bytes.subarray(0, MAGIC.length)) !== MAGIC) throw new Error("This file is not a Penguin Fluid scene (.pfluid).");
  const headerLength = new DataView(buffer, MAGIC.length, 4).getUint32(0, true);
  const start = MAGIC.length + 4;
  const meta = JSON.parse(new TextDecoder().decode(bytes.subarray(start, start + headerLength)));
  const base = start + headerLength;
  const fields = {};
  for (const f of meta.fields) {
    const half = new Float16Array(buffer.slice(base + f.offset, base + f.offset + f.bytes));
    const data = new Float32Array(f.width * f.height * 4);
    for (let i = 0, n = f.width * f.height; i < n; i++) for (let c = 0; c < f.channels; c++) data[i * 4 + c] = half[i * f.channels + c];
    fields[f.name] = {width: f.width, height: f.height, data};
  }
  delete meta.fields;
  return {meta, fields};
}
