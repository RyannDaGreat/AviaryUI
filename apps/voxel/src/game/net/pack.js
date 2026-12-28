/**
 * Packing JSON for a message: gzip then base64, so a world of edited chunks travels as a short string. Uses the browser's
 * CompressionStream (also in Node 18+). Without it (very old browsers) multiplayer cannot send a world, so it throws.
 */

/** Bytes turned into text per call: `String.fromCharCode(...bytes)` fails above about 100 000 arguments. */
const CHARS_PER_CALL = 0x8000;

/**
 * Query. The bytes of a stream, gathered.
 *
 * @param {ReadableStream} stream
 * @returns {Promise<Uint8Array>}
 */
async function collect(stream) {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Pure function. Bytes as base64 text.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 *
 * @example bytesToBase64(new Uint8Array([104, 105])) // "aGk="
 */
export function bytesToBase64(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += CHARS_PER_CALL) text += String.fromCharCode(...bytes.subarray(i, i + CHARS_PER_CALL));
  return btoa(text);
}

/**
 * Pure function. Inverse of bytesToBase64.
 *
 * @example [...base64ToBytes("aGk=")] // [104, 105]
 */
export const base64ToBytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

/**
 * Query. A value as compressed base64 text.
 *
 * @param {*} value - anything JSON can hold
 * @returns {Promise<string>}
 */
export async function packJson(value) {
  if (typeof CompressionStream === "undefined") throw new Error("this browser has no CompressionStream; multiplayer cannot send a world");
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream("gzip"));
  return bytesToBase64(await collect(stream));
}

/**
 * Query. Inverse of packJson.
 *
 * @param {string} text
 * @returns {Promise<*>}
 */
export async function unpackJson(text) {
  if (typeof DecompressionStream === "undefined") throw new Error("this browser has no DecompressionStream; multiplayer cannot read a world");
  const stream = new Blob([base64ToBytes(text)]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(new TextDecoder().decode(await collect(stream)));
}
