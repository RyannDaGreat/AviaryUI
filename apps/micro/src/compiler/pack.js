/**
 * The toolchain pack: many small files (headers, objects, archives) in one blob.
 * Layout: magic "PKTC", u32 LE index length, UTF-8 JSON index {path: [offset, length]}, then the file bytes
 * (offsets are relative to the start of the data area). The blob is shipped gzipped.
 */

const MAGIC = 'PKTC';
const U32_BYTES = 4;
const HEADER_BYTES = MAGIC.length + U32_BYTES;
const GZIP_MAGIC = [0x1f, 0x8b];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Pure function. Serialises files into the (uncompressed) pack format.
 *
 * @param {{path:string, data:Uint8Array}[]} entries - virtual absolute paths, e.g. '/arduino/core/Arduino.h'
 * @returns {Uint8Array}
 *
 * @example openPack(packFiles([{path: '/a.txt', data: new TextEncoder().encode('hi')}])).text('/a.txt') // 'hi'
 */
export function packFiles(entries) {
  const index = {};
  let offset = 0;
  for (const { path, data } of entries) {
    if (path in index) throw new Error(`Duplicate pack path ${path}`);
    index[path] = [offset, data.length];
    offset += data.length;
  }
  const indexBytes = encoder.encode(JSON.stringify(index));
  const out = new Uint8Array(HEADER_BYTES + indexBytes.length + offset);
  out.set(encoder.encode(MAGIC), 0);
  new DataView(out.buffer).setUint32(MAGIC.length, indexBytes.length, true);
  out.set(indexBytes, HEADER_BYTES);
  let at = HEADER_BYTES + indexBytes.length;
  for (const { data } of entries) {
    out.set(data, at);
    at += data.length;
  }
  return out;
}

/**
 * Pure function. Opens a pack for random access; file views share the pack's memory (no copies).
 *
 * @param {Uint8Array} bytes - uncompressed pack
 * @returns {{has:(path:string)=>boolean, get:(path:string)=>Uint8Array, text:(path:string)=>string, list:(prefix:string)=>string[]}}
 *
 * @example openPack(bytes).list('/arduino/core/') // ['/arduino/core/Arduino.h', ...]
 */
export function openPack(bytes) {
  if (decoder.decode(bytes.subarray(0, MAGIC.length)) !== MAGIC) throw new Error('Not a toolchain pack (bad magic)');
  const indexLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(MAGIC.length, true);
  const index = JSON.parse(decoder.decode(bytes.subarray(HEADER_BYTES, HEADER_BYTES + indexLength)));
  const dataStart = HEADER_BYTES + indexLength;
  const get = (path) => {
    if (!(path in index)) throw new Error(`Toolchain pack has no file ${path}`);
    const [offset, length] = index[path];
    return bytes.subarray(dataStart + offset, dataStart + offset + length);
  };
  return {
    has: (path) => path in index,
    get,
    text: (path) => decoder.decode(get(path)),
    list: (prefix) => Object.keys(index).filter((path) => path.startsWith(prefix)),
  };
}

/**
 * Query (reads a global stream class). Decompresses gzip data; returns other data unchanged. Sniffs the gzip magic so
 * a server that already removed the gzip layer (Content-Encoding) does not break loading.
 *
 * @param {Uint8Array} bytes
 * @returns {Promise<Uint8Array>}
 *
 * @example await gunzipIfNeeded(gzippedBytes) // the original bytes
 */
export async function gunzipIfNeeded(bytes) {
  if (!GZIP_MAGIC.every((b, i) => bytes[i] === b)) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
