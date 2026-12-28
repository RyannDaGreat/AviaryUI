// PNG carts: a picture of the cartridge (its label is a screenshot of the game) that carries the whole cart text,
// deflated, in a private ancillary PNG chunk "flOe" (ancillary, private, safe to copy: image tools keep it). No DOM.
import {encode} from "fast-png";
import {deflateSync, inflateSync, strToU8, strFromU8} from "fflate";
import {SCREEN_W, SCREEN_H, PALETTE, MACHINE_NAME} from "./spec.js";
import {drawText, textWidth} from "./font.js";
import {serializeCart, parseCart} from "./cart.js";

const CHUNK_TYPE = "flOe";
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const PIXEL_SCALE = 2;  // the picture is drawn at 2x so the label reads well as a file thumbnail
const MARGIN = 10;  // cartridge body around the label (1x pixels)
const GRIP = 12;  // ridged strip at the top of the cartridge
const TITLE_BAND = 18;  // strip under the label for the title
const CART_W = SCREEN_W + 2 * MARGIN;
const CART_H = GRIP + SCREEN_H + TITLE_BAND + MARGIN;
const COLOUR = {body: 5, shade: 1, light: 6, labelEdge: 0, title: 7, mark: 10, ridge: 1};  // palette indices
const RIDGE_EVERY = 4;  // pixels between ridges on the grip
const CORNER_CUT = 6;  // size of the cut top-right corner
const CRC_TABLE = Array.from({length: 256}, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/**
 * Pure function. CRC-32 as PNG uses it.
 *
 * @param {Uint8Array} bytes
 * @returns {number} unsigned 32-bit
 *
 * @example crc32(new TextEncoder().encode("IEND")) // 2923585666
 */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Pure function. Splits PNG bytes into chunks [{type, data, offset}]. Throws on a non-PNG. @example pngChunks(validPng)[0].type // "IHDR" */
export function pngChunks(bytes) {
  if (!PNG_SIGNATURE.every((value, i) => bytes[i] === value)) throw new Error("Not a PNG image");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks = [];
  for (let offset = PNG_SIGNATURE.length; offset < bytes.length;) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    chunks.push({type, data: bytes.subarray(offset + 8, offset + 8 + length), offset});
    offset += 12 + length;  // length, type, data, CRC
  }
  return chunks;
}

/** Pure function. One PNG chunk's bytes (length, type, data, CRC). @example makeChunk("flOe", new Uint8Array(0)).length // 12 */
export function makeChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(strToU8(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/**
 * Pure function. The cartridge picture as RGBA at 1x: grip, label (the screenshot), title and the machine mark.
 *
 * @param {Uint8Array|Uint8ClampedArray} screenshot - SCREEN_W x SCREEN_H x 4 RGBA
 * @param {string} title
 * @returns {{width: number, height: number, data: Uint8Array}}
 *
 * @example cartPicture(new Uint8Array(160 * 120 * 4), "Starfall").width // 180
 */
export function cartPicture(screenshot, title) {
  const data = new Uint8Array(CART_W * CART_H * 4);
  const set = (x, y, c) => {
    if (x < 0 || y < 0 || x >= CART_W || y >= CART_H) return;
    const [r, g, b] = PALETTE[c].rgb;
    data.set([r, g, b, 255], (y * CART_W + x) * 4);
  };
  const fill = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, c); };
  fill(0, 0, CART_W, CART_H, COLOUR.body);
  fill(0, 0, CART_W, 1, COLOUR.light); fill(0, 0, 1, CART_H, COLOUR.light);  // bevel: lit top-left, shaded bottom-right
  fill(0, CART_H - 1, CART_W, 1, COLOUR.shade); fill(CART_W - 1, 0, 1, CART_H, COLOUR.shade);
  for (let x = MARGIN; x < CART_W - MARGIN; x += RIDGE_EVERY) fill(x, 3, 2, GRIP - 6, COLOUR.ridge);  // the grip ridges
  for (let j = 0; j < CORNER_CUT; j++) {  // cut the top-right corner (transparent), like a cartridge, with a shaded edge
    for (let i = 0; i < CORNER_CUT - j; i++) data.fill(0, (j * CART_W + CART_W - 1 - i) * 4, (j * CART_W + CART_W - i) * 4);
    set(CART_W - 1 - (CORNER_CUT - j), j, COLOUR.shade);
  }
  fill(MARGIN - 1, GRIP - 1, SCREEN_W + 2, SCREEN_H + 2, COLOUR.labelEdge);
  for (let y = 0; y < SCREEN_H; y++) data.set(screenshot.subarray(y * SCREEN_W * 4, (y + 1) * SCREEN_W * 4), ((GRIP + y) * CART_W + MARGIN) * 4);
  const shown = title.length > 30 ? title.slice(0, 29) + "…" : title;  // the band fits about 30 characters at 4 px each
  drawText(set, shown, MARGIN, GRIP + SCREEN_H + 6, COLOUR.title);
  drawText(set, MACHINE_NAME, CART_W - MARGIN - textWidth(MACHINE_NAME), GRIP + SCREEN_H + 6, COLOUR.mark);
  return {width: CART_W, height: CART_H, data};
}

/**
 * Pure function. Encodes a cart as PNG bytes: the cartridge picture at 2x, with the cart text in the "flOe" chunk.
 *
 * @param {object} cart
 * @param {Uint8Array|Uint8ClampedArray} screenshot - SCREEN_W x SCREEN_H x 4 RGBA label
 * @returns {Uint8Array}
 *
 * @example decodePngCart(encodePngCart(newCart(), shot)).meta.title // "untitled"
 */
export function encodePngCart(cart, screenshot) {
  const picture = cartPicture(screenshot, cart.meta.title || "untitled");
  const width = picture.width * PIXEL_SCALE, height = picture.height * PIXEL_SCALE;
  const big = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const from = (Math.floor(y / PIXEL_SCALE) * picture.width + Math.floor(x / PIXEL_SCALE)) * 4;
    big.set(picture.data.subarray(from, from + 4), (y * width + x) * 4);
  }
  const png = encode({width, height, data: big, channels: 4});
  const chunk = makeChunk(CHUNK_TYPE, deflateSync(strToU8(serializeCart(cart))));
  const iend = pngChunks(png).find(entry => entry.type === "IEND").offset;
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, iend)); out.set(chunk, iend); out.set(png.subarray(iend), iend + chunk.length);
  return out;
}

/**
 * Pure function. Reads the cart out of PNG cart bytes. Throws when the image carries no cart.
 *
 * @param {Uint8Array} bytes
 * @returns {object} cart
 */
export function decodePngCart(bytes) {
  const chunk = pngChunks(bytes).find(entry => entry.type === CHUNK_TYPE);
  if (!chunk) throw new Error(`This PNG has no ${MACHINE_NAME} cart inside (no "${CHUNK_TYPE}" chunk)`);
  return parseCart(strFromU8(inflateSync(chunk.data)));
}
