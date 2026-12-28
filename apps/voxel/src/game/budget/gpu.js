/**
 * How many bytes the GPU holds for a render target or a texture, from its size and format: WebGL says nothing about its own memory, so the ledger (ledger.js) counts it from what
 * was asked for. The numbers are what a driver allocates at least; a driver may pad.
 */

/** three.js constants used by the game's targets (three.js: UnsignedByteType 1009, FloatType 1015, HalfFloatType 1016; RedFormat 1028, RGBAFormat 1023). */
const TYPE_BYTES = {1009: 1, 1015: 4, 1016: 2, 1014: 4};
const FORMAT_CHANNELS = {1028: 1, 1023: 4};
/** Bytes of a depth attachment per pixel (24 or 32 bit depth). */
const DEPTH_BYTES = 4;
/** A full mip chain adds a third. */
const MIP_FACTOR = 4 / 3;

/**
 * Pure function. Bytes of a flat image of `width` x `height` pixels.
 *
 * @param {number} width
 * @param {number} height
 * @param {number} bytesPerPixel
 * @param {boolean} [mips] - a full mip chain
 * @returns {number}
 *
 * @example imageBytes(1179, 2556, 8) // 24108192 (a half-float RGBA target at a phone's native size, 23 MiB)
 * @example imageBytes(16, 16, 4, true) // 1365
 */
export const imageBytes = (width, height, bytesPerPixel, mips = false) => Math.round(width * height * bytesPerPixel * (mips ? MIP_FACTOR : 1));

/**
 * Pure function. Bytes of a three.js WebGLRenderTarget (or null): its colour texture(s) by format and type, plus a depth attachment or depth texture.
 *
 * @param {{width: number, height: number, texture?: {format: number, type: number, generateMipmaps?: boolean}, depthBuffer?: boolean, depthTexture?: object|null}|null} target
 * @returns {number}
 *
 * @example rtBytes({width: 100, height: 100, texture: {format: 1023, type: 1016}, depthBuffer: false, depthTexture: null}) // 80000 (RGBA half float)
 * @example rtBytes({width: 100, height: 100, texture: {format: 1028, type: 1009}, depthBuffer: true, depthTexture: {}}) // 50000 (red byte + depth)
 * @example rtBytes(null) // 0
 */
export function rtBytes(target) {
  if (!target) return 0;
  const {width, height, texture, depthBuffer, depthTexture} = target;
  const colour = imageBytes(width, height, (FORMAT_CHANNELS[texture.format] ?? 4) * (TYPE_BYTES[texture.type] ?? 1), !!texture.generateMipmaps);
  return colour + (depthBuffer || depthTexture ? imageBytes(width, height, DEPTH_BYTES) : 0);
}

/**
 * Pure function. Bytes of a layered texture of `layers` square RGBA8 layers (the tile arrays): with a full mip chain.
 *
 * @param {number} size - side of a layer in texels
 * @param {number} layers
 * @returns {number}
 *
 * @example arrayTextureBytes(16, 2048) // 2796202 (2.7 MiB: the whole tile set of 2048 layers is small)
 */
export const arrayTextureBytes = (size, layers) => imageBytes(size, size, 4, true) * layers;
