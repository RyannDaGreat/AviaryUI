/**
 * FLAC encoder (RFC 9639), written from the spec. Lossless: decoding gives back exactly the integer samples.
 *
 * Stream:  "fLaC", STREAMINFO (with MD5 of the samples), then one frame per block of BLOCK_SIZE samples.
 * Frame:   header (sync, block size, rate, channel assignment, bit depth, UTF-8 frame number, CRC-8),
 *          one subframe per channel, zero pad to a byte, CRC-16.
 * Subframe: the cheapest of CONSTANT, VERBATIM and FIXED order 0..4. A FIXED subframe stores `order` warm-up samples
 *          and the prediction residual, Rice coded in 2^p partitions, each with its own Rice parameter.
 * Stereo:  every frame tries left/right, left/side, right/side and mid/side and keeps the smallest
 *          (side = L - R needs one extra bit; mid = (L + R) >> 1).
 *
 * The fixed predictors (residual = order-th difference of the signal):
 *     order 0: e = x[i]
 *     order 1: e = x[i] - x[i-1]
 *     order 2: e = x[i] - 2x[i-1] + x[i-2]
 *     order 3: e = x[i] - 3x[i-1] + 3x[i-2] - x[i-3]
 *     order 4: e = x[i] - 4x[i-1] + 6x[i-2] - 4x[i-3] + x[i-4]
 *
 * Rice code of a residual e with parameter k: u = zigzag(e) = e >= 0 ? 2e : -2e - 1, then (u >> k) zero bits, a one
 * bit, and the low k bits of u. Choices (predictor, partition order, k) use the estimate
 * bits ≈ n·(k+1) + sum(u) / 2^k; the bits written are always exact, so estimates only affect size, never correctness.
 */

import {md5} from '@noble/hashes/legacy.js';
import {checkChannels, floatToInt} from './pcm.js';
import {makeYielder} from './yield.js';

const BLOCK_SIZE = 4096; // libFLAC's default; inside the streamable subset (<= 4608 samples at <= 48 kHz)
const MAX_FIXED_ORDER = 4; // FLAC defines fixed predictors of order 0..4 only
const MAX_PARTITION_ORDER = 8; // streamable subset limit for the Rice partition order
const RICE4_MAX_PARAM = 14; // method 0: 4-bit parameter, 15 is the escape code
const RICE5_MAX_PARAM = 30; // method 1: 5-bit parameter, 31 is the escape code
const MIN_BLOCK_SIZE = 16; // STREAMINFO minimum block size must be >= 16 (spec)
const MAX_SAMPLE_RATE = 2 ** 20 - 1; // STREAMINFO stores the rate in 20 bits
const MAX_CHANNELS = 8; // the frame header channel field allows 1..8 channels
const STREAMINFO_BYTES = 34;
const METADATA_HEADER_BYTES = 4;
const STREAMINFO_OFFSET = 4 + METADATA_HEADER_BYTES; // after "fLaC" and the block header
const MIN_FRAME_SIZE_OFFSET = STREAMINFO_OFFSET + 4; // after min/max block size (u16 each)
const MD5_OFFSET = STREAMINFO_OFFSET + 18; // after block sizes (4), frame sizes (6), rate/channels/bps/total (8)
const FRAME_SYNC = 0xfff8; // 14-bit sync code, reserved 0, blocking strategy 0 (fixed block size)
const CRC8_POLY = 0x07; // x^8 + x^2 + x + 1
const CRC16_POLY = 0x8005; // x^16 + x^15 + x^2 + 1

// Subframe type codes (6 bits) and channel assignment codes (4 bits), from the spec.
const SUBFRAME_CONSTANT = 0b000000;
const SUBFRAME_VERBATIM = 0b000001;
const SUBFRAME_FIXED = 0b001000; // | order
const CHANNELS_LEFT_SIDE = 8;
const CHANNELS_RIGHT_SIDE = 9;
const CHANNELS_MID_SIDE = 10;

const BLOCK_SIZE_CODES = {192: 1, 576: 2, 1152: 3, 2304: 4, 4608: 5, 256: 8, 512: 9, 1024: 10, 2048: 11, 4096: 12, 8192: 13, 16384: 14, 32768: 15};
const SAMPLE_RATE_CODES = {88200: 1, 176400: 2, 192000: 3, 8000: 4, 16000: 5, 22050: 6, 24000: 7, 32000: 8, 44100: 9, 48000: 10, 96000: 11};
const BIT_DEPTH_CODES = {8: 1, 12: 2, 16: 4, 20: 5, 24: 6, 32: 7};

/**
 * Pure function. Builds a 256-entry table for an MSB-first CRC of the given width and polynomial (no reflection,
 * initial value 0), the kind FLAC uses for its frame header (CRC-8) and frame (CRC-16).
 *
 * @param {number} width  8 or 16
 * @param {number} poly
 * @returns {Uint16Array}
 *
 * @example
 * makeCrcTable(8, 0x07)[1]     // 7
 * makeCrcTable(16, 0x8005)[1]  // 32773 (0x8005)
 */
export function makeCrcTable(width, poly) {
  const top = 1 << (width - 1);
  const mask = (1 << width) - 1;
  const table = new Uint16Array(256);
  for (let n = 0; n < 256; n++) {
    let crc = n << (width - 8);
    for (let b = 0; b < 8; b++) crc = crc & top ? ((crc << 1) ^ poly) & mask : (crc << 1) & mask;
    table[n] = crc;
  }
  return table;
}

const CRC8_TABLE = makeCrcTable(8, CRC8_POLY);
const CRC16_TABLE = makeCrcTable(16, CRC16_POLY);

/**
 * Pure function. FLAC CRC-8 (poly 0x07, init 0) of bytes.
 *
 * @param {Uint8Array} bytes
 * @returns {number}
 *
 * @example
 * crc8(new TextEncoder().encode('123456789')) // 244 (0xF4, the standard CRC-8 check value)
 */
export function crc8(bytes) {
  let crc = 0;
  for (const b of bytes) crc = CRC8_TABLE[crc ^ b];
  return crc;
}

/**
 * Pure function. FLAC CRC-16 (poly 0x8005, init 0, MSB first; "CRC-16/UMTS") of bytes.
 *
 * @param {Uint8Array} bytes
 * @returns {number}
 *
 * @example
 * crc16(new TextEncoder().encode('123456789')) // 65256 (0xFEE8, the CRC-16/UMTS check value)
 */
export function crc16(bytes) {
  let crc = 0;
  for (const b of bytes) crc = ((crc << 8) & 0xffff) ^ CRC16_TABLE[(crc >> 8) ^ b];
  return crc;
}

/** MSB-first bit writer into a growing byte buffer. Holds fewer than 8 pending bits between calls. */
class BitWriter {
  constructor(initialBytes) {
    this.bytes = new Uint8Array(initialBytes);
    this.pos = 0; // whole bytes written
    this.acc = 0; // pending bits (right-aligned)
    this.count = 0; // number of pending bits, < 8 between calls
  }

  /** Command. Appends the low n bits of the unsigned value (0 <= value < 2^n, n <= 32). */
  bits(value, n) {
    if (n > 16) {
      this.bits(Math.floor(value / 65536), n - 16);
      this.bits(value % 65536, 16);
      return;
    }
    if (this.pos + 4 > this.bytes.length) this.grow();
    this.acc = (this.acc << n) | value; // < 8 + 16 bits: no int32 overflow
    this.count += n;
    while (this.count >= 8) {
      this.count -= 8;
      this.bytes[this.pos++] = (this.acc >>> this.count) & 0xff;
    }
    this.acc &= (1 << this.count) - 1;
  }

  /** Command. Appends a signed value as n-bit two's complement. */
  signed(value, n) {
    this.bits(value < 0 ? value + 2 ** n : value, n);
  }

  /** Command. Appends q zero bits then a one bit. */
  unary(q) {
    while (q >= 16) {
      this.bits(0, 16);
      q -= 16;
    }
    this.bits(1, q + 1);
  }

  /** Command. Pads with zero bits to a byte boundary. */
  align() {
    if (this.count) this.bits(0, 8 - this.count);
  }

  /** Command. Doubles the buffer. */
  grow() {
    const bigger = new Uint8Array(this.bytes.length * 2);
    bigger.set(this.bytes);
    this.bytes = bigger;
  }

  /** Query. The whole bytes written so far (a view; copy before more writes if you keep it). */
  view(from = 0) {
    return this.bytes.subarray(from, this.pos);
  }
}

/**
 * Pure function. Fixed-predictor residual of the given order: the order-th difference of x (see the file header).
 * Entries before `order` are left 0 (they are the warm-up samples, stored verbatim).
 *
 * @param {Int32Array} x      [N] samples
 * @param {number} order      0..4
 * @param {Int32Array} out    [N] scratch to fill
 * @returns {Int32Array} out
 *
 * @example
 * fixedResidual(Int32Array.of(1, 3, 5, 7, 9), 1, new Int32Array(5)) // Int32Array [0, 2, 2, 2, 2]
 * fixedResidual(Int32Array.of(1, 3, 5, 7, 9), 2, new Int32Array(5)) // Int32Array [0, 0, 0, 0, 0]
 */
export function fixedResidual(x, order, out) {
  const n = x.length;
  out.fill(0, 0, Math.min(order, n));
  if (order === 0) for (let i = 0; i < n; i++) out[i] = x[i];
  else if (order === 1) for (let i = 1; i < n; i++) out[i] = x[i] - x[i - 1];
  else if (order === 2) for (let i = 2; i < n; i++) out[i] = x[i] - 2 * x[i - 1] + x[i - 2];
  else if (order === 3) for (let i = 3; i < n; i++) out[i] = x[i] - 3 * x[i - 1] + 3 * x[i - 2] - x[i - 3];
  else for (let i = 4; i < n; i++) out[i] = x[i] - 4 * x[i - 1] + 6 * x[i - 2] - 4 * x[i - 3] + x[i - 4];
  return out;
}

/**
 * Pure function. Best Rice parameter k for a partition and its estimated cost in bits (excluding the parameter field),
 * using bits(k) ≈ count·(k+1) + sum / 2^k around k = floor(log2(mean)).
 *
 * @param {number} sum    Sum of zigzagged residuals in the partition
 * @param {number} count  Residuals in the partition
 * @returns {{k: number, bits: number}}
 *
 * @example
 * riceEstimate(0, 100)    // {k: 0, bits: 100}
 * riceEstimate(1600, 100) // {k: 3, bits: 600} (mean 16; k = 3 and 4 tie, the smaller wins)
 */
export function riceEstimate(sum, count) {
  if (count === 0 || sum === 0) return {k: 0, bits: count};
  const guess = Math.max(0, Math.floor(Math.log2(sum / count)));
  let best = null;
  for (let k = Math.max(0, guess - 1); k <= Math.min(RICE5_MAX_PARAM, guess + 1); k++) {
    const bits = count * (k + 1) + Math.floor(sum / 2 ** k);
    if (!best || bits < best.bits) best = {k, bits};
  }
  return best;
}

/**
 * Pure function. Picks the Rice partition order and per-partition parameters for a residual.
 *
 * @param {Int32Array} residual  [N]; entries before `order` are warm-up and skipped
 * @param {number} order         Predictor order (partition 0 holds N/2^p - order residuals)
 * @returns {{bits: number, partitionOrder: number, params: number[], wide: boolean}}
 *   bits: estimated residual section size; wide: needs the 5-bit parameter method
 *
 * @example
 * planRice(new Int32Array(4096), 0) // {bits: 4106, partitionOrder: 0, params: [0], wide: false}
 */
export function planRice(residual, order) {
  const n = residual.length;
  let maxOrder = 0;
  while (maxOrder < MAX_PARTITION_ORDER && n % (2 << maxOrder) === 0 && n >> (maxOrder + 1) > order) maxOrder++;
  // sums of zigzag(e) at the finest partition order, then merged pairwise for coarser orders
  let sums = new Float64Array(1 << maxOrder);
  const partLen = n >> maxOrder;
  for (let j = 0; j < sums.length; j++) {
    let s = 0;
    for (let i = j === 0 ? order : j * partLen, end = (j + 1) * partLen; i < end; i++) {
      const e = residual[i];
      s += e >= 0 ? 2 * e : -2 * e - 1;
    }
    sums[j] = s;
  }
  let best = null;
  for (let p = maxOrder; p >= 0; p--) {
    const len = n >> p;
    const params = [];
    let bits = 0;
    for (let j = 0; j < sums.length; j++) {
      const est = riceEstimate(sums[j], j === 0 ? len - order : len);
      params.push(est.k);
      bits += est.bits;
    }
    const wide = params.some((k) => k > RICE4_MAX_PARAM);
    bits += (wide ? 5 : 4) * params.length + 2 + 4; // parameter fields + coding method + partition order
    if (!best || bits < best.bits) best = {bits, partitionOrder: p, params, wide};
    if (p > 0) sums = Float64Array.from({length: sums.length / 2}, (_, j) => sums[2 * j] + sums[2 * j + 1]);
  }
  return best;
}

/**
 * Pure function. Chooses the cheapest subframe for one channel of a block. Returns only the choice; writeSubframe
 * recomputes the (cheap) residual, so plans of several channels never share scratch data.
 *
 * @param {Int32Array} x       [N] samples
 * @param {number} bps         Bits per sample of this subframe (bit depth, +1 for a side channel)
 * @param {Int32Array} scratch [>= N] work buffer
 * @returns {{type: 'constant'|'verbatim'|'fixed', bits: number, order?: number, rice?: object}}  bits: estimated size
 *
 * @example
 * planSubframe(new Int32Array(4096).fill(7), 16, scratch)                 // {type: 'constant', bits: 24}
 * planSubframe(Int32Array.from({length: 4096}, (_, i) => i), 16, scratch) // {type: 'fixed', order: 2, ...} (a ramp)
 */
export function planSubframe(x, bps, scratch) {
  const n = x.length;
  const header = 8; // zero pad bit + 6-bit type + wasted-bits flag
  if (x.every((v) => v === x[0])) return {type: 'constant', bits: header + bps};
  let best = {type: 'verbatim', bits: header + n * bps};
  for (let order = 0; order <= Math.min(MAX_FIXED_ORDER, n - 1); order++) {
    const rice = planRice(fixedResidual(x, order, scratch.subarray(0, n)), order);
    const bits = header + order * bps + rice.bits;
    if (bits < best.bits) best = {type: 'fixed', bits, order, rice};
  }
  return best;
}

/**
 * Command. Writes a planned subframe.
 *
 * @param {BitWriter} w
 * @param {object} plan   From planSubframe
 * @param {Int32Array} x  [N] samples
 * @param {number} bps
 * @param {Int32Array} scratch [>= N] work buffer
 */
function writeSubframe(w, plan, x, bps, scratch) {
  if (plan.type === 'constant') {
    w.bits(SUBFRAME_CONSTANT << 1, 8);
    w.signed(x[0], bps);
    return;
  }
  if (plan.type === 'verbatim') {
    w.bits(SUBFRAME_VERBATIM << 1, 8);
    for (let i = 0; i < x.length; i++) w.signed(x[i], bps);
    return;
  }
  const {order, rice} = plan;
  const residual = fixedResidual(x, order, scratch.subarray(0, x.length));
  w.bits((SUBFRAME_FIXED | order) << 1, 8);
  for (let i = 0; i < order; i++) w.signed(x[i], bps);
  const paramBits = rice.wide ? 5 : 4;
  w.bits(rice.wide ? 1 : 0, 2);
  w.bits(rice.partitionOrder, 4);
  const len = x.length >> rice.partitionOrder;
  for (let j = 0; j < rice.params.length; j++) {
    const k = rice.params[j];
    w.bits(k, paramBits);
    const low = 2 ** k;
    for (let i = j === 0 ? order : j * len, end = (j + 1) * len; i < end; i++) {
      const e = residual[i];
      const u = e >= 0 ? 2 * e : -2 * e - 1;
      const q = Math.floor(u / low);
      if (q + 1 + k <= 32) w.bits(low + (u % low), q + 1 + k); // q zeros, a one, k low bits in one write
      else {
        w.unary(q);
        w.bits(u % low, k);
      }
    }
  }
}

/**
 * Pure function. FLAC's UTF-8-like coding of a frame number (up to 31 bits, 1..6 bytes).
 *
 * @param {number} n
 * @returns {number[]} bytes
 *
 * @example
 * utf8Number(5)      // [5]
 * utf8Number(200)    // [195, 136]       (0xC3 0x88)
 * utf8Number(0x800)  // [224, 160, 128]  (0xE0 0xA0 0x80)
 */
export function utf8Number(n) {
  if (n < 0x80) return [n];
  const bytes = [];
  let limit = 0x40; // the first byte's payload shrinks by one bit per continuation byte
  while (n >= limit) {
    bytes.unshift(0x80 | (n & 0x3f));
    n = Math.floor(n / 64);
    limit >>= 1;
  }
  const lead = (0xff << (7 - bytes.length)) & 0xff;
  return [lead | n, ...bytes];
}

/**
 * Pure function. Picks the channel coding of a block: independent, or for stereo (when decorrelate) the cheapest of
 * left/right, left/side, right/side, mid/side.
 *
 * @param {Int32Array[]} block  [C][n]
 * @param {number} bitDepth
 * @param {boolean} decorrelate
 * @param {Int32Array} scratch
 * @returns {{assignment: number, subframes: {x: Int32Array, bps: number, plan: object}[]}}
 *
 * @example
 * const l = Int32Array.from({length: 4096}, (_, i) => Math.round(1000 * Math.sin(i / 9)));
 * chooseChannels([l, l], 16, true, scratch).assignment // 8, 9 or 10: the side channel is all zero (constant)
 */
export function chooseChannels(block, bitDepth, decorrelate, scratch) {
  const sub = (x, bps) => ({x, bps, plan: planSubframe(x, bps, scratch)});
  const independent = block.map((x) => sub(x, bitDepth));
  if (!decorrelate || block.length !== 2) return {assignment: block.length - 1, subframes: independent};
  const [left, right] = block;
  const side = sub(Int32Array.from(left, (l, i) => l - right[i]), bitDepth + 1);
  const mid = sub(Int32Array.from(left, (l, i) => (l + right[i]) >> 1), bitDepth);
  const options = [
    {assignment: 1, subframes: independent},
    {assignment: CHANNELS_LEFT_SIDE, subframes: [independent[0], side]},
    {assignment: CHANNELS_RIGHT_SIDE, subframes: [side, independent[1]]},
    {assignment: CHANNELS_MID_SIDE, subframes: [mid, side]},
  ];
  const cost = (o) => o.subframes[0].plan.bits + o.subframes[1].plan.bits;
  return options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

/**
 * Command. Writes one frame (header, subframes, padding, CRC-16).
 *
 * @param {BitWriter} w
 * @param {Int32Array[]} block  [C][n] samples of this block
 * @param {number} bitDepth
 * @param {number} sampleRate
 * @param {number} frameNumber
 * @param {boolean} decorrelate  Try left/side, right/side, mid/side for stereo
 * @param {Int32Array} scratch
 */
function writeFrame(w, block, bitDepth, sampleRate, frameNumber, decorrelate, scratch) {
  const n = block[0].length;
  const {assignment, subframes} = chooseChannels(block, bitDepth, decorrelate, scratch);
  const start = w.pos;
  const blockCode = BLOCK_SIZE_CODES[n] ?? (n <= 256 ? 6 : 7);
  const rateCode = sampleRateCode(sampleRate);
  w.bits(FRAME_SYNC, 16);
  w.bits((blockCode << 4) | rateCode, 8);
  w.bits((assignment << 4) | (BIT_DEPTH_CODES[bitDepth] << 1), 8);
  for (const b of utf8Number(frameNumber)) w.bits(b, 8);
  if (blockCode === 6) w.bits(n - 1, 8);
  if (blockCode === 7) w.bits(n - 1, 16);
  if (rateCode === 12) w.bits(sampleRate / 1000, 8);
  if (rateCode === 13) w.bits(sampleRate, 16);
  if (rateCode === 14) w.bits(sampleRate / 10, 16);
  w.bits(crc8(w.view(start)), 8);
  for (const {x, bps, plan} of subframes) writeSubframe(w, plan, x, bps, scratch);
  w.align();
  w.bits(crc16(w.view(start)), 16);
}

/**
 * Pure function. Frame-header sample rate code: a table entry, else an end-of-header kHz / Hz / 10 Hz field, else 0
 * (take it from STREAMINFO).
 *
 * @param {number} rate  Hz
 * @returns {number} 0..14
 *
 * @example
 * sampleRateCode(48000) // 10
 * sampleRateCode(11000) // 12 (11 kHz stored in 8 bits after the header)
 * sampleRateCode(37800) // 13 (Hz stored in 16 bits)
 */
export function sampleRateCode(rate) {
  if (SAMPLE_RATE_CODES[rate]) return SAMPLE_RATE_CODES[rate];
  if (rate % 1000 === 0 && rate / 1000 <= 0xff) return 12;
  if (rate <= 0xffff) return 13;
  if (rate % 10 === 0 && rate / 10 <= 0xffff) return 14;
  return 0;
}

/**
 * Pure function. Signed little-endian sample bytes of one block, interleaved, as FLAC's MD5 is defined over.
 *
 * @param {Int32Array[]} block  [C][n]
 * @param {number} bytesPerSample
 * @returns {Uint8Array} [n * C * bytesPerSample]
 *
 * @example
 * md5Bytes([Int32Array.of(1, -1)], 2) // Uint8Array [1, 0, 255, 255]
 */
export function md5Bytes(block, bytesPerSample) {
  const n = block[0].length;
  const out = new Uint8Array(n * block.length * bytesPerSample);
  let p = 0;
  for (let i = 0; i < n; i++) {
    for (const ch of block) for (let b = 0; b < bytesPerSample; b++) out[p++] = (ch[i] >> (8 * b)) & 0xff;
  }
  return out;
}

/**
 * Pure function (near-pure with dither: reads Math.random). The FLAC encoder as a generator: yields the fraction
 * done after each frame and returns the finished file. encodeFlac and encodeFlacAsync drive it.
 *
 * @param {Float32Array[]} channels [C][N]
 * @param {number} sampleRate
 * @param {16|24} bitsPerSample
 * @param {{dither?: boolean, stereo?: boolean, md5?: boolean}} options
 * @returns {Generator<number, Uint8Array>}
 */
function* flacGenerator(channels, sampleRate, bitsPerSample, {dither = false, stereo = true, md5: withMd5 = true} = {}) {
  const total = checkChannels(channels, 'encodeFlac');
  if (bitsPerSample !== 16 && bitsPerSample !== 24) throw new Error(`encodeFlac: bitsPerSample must be 16 or 24, got ${bitsPerSample}`);
  if (!(Number.isInteger(sampleRate) && sampleRate > 0 && sampleRate <= MAX_SAMPLE_RATE)) throw new Error(`encodeFlac: sample rate must be an integer 1..${MAX_SAMPLE_RATE} Hz, got ${sampleRate}`);
  if (channels.length > MAX_CHANNELS) throw new Error(`encodeFlac: FLAC holds at most ${MAX_CHANNELS} channels, got ${channels.length}`);
  const ints = floatToInt(channels, bitsPerSample, dither);
  const numChannels = ints.length;
  const bytesPerSample = bitsPerSample / 8;
  const w = new BitWriter(1024 + total * numChannels * bytesPerSample); // rarely grows: FLAC output < raw PCM
  const hasher = withMd5 ? md5.create() : null;
  const scratch = new Int32Array(BLOCK_SIZE);
  const blockSize = Math.max(MIN_BLOCK_SIZE, Math.min(BLOCK_SIZE, total));

  for (const ch of 'fLaC') w.bits(ch.charCodeAt(0), 8);
  w.bits(0x80, 8); // last-metadata-block flag + type 0 (STREAMINFO)
  w.bits(STREAMINFO_BYTES, 24);
  w.bits(blockSize, 16); // min block size
  w.bits(blockSize, 16); // max block size
  w.bits(0, 24); // min frame size, patched below
  w.bits(0, 24); // max frame size, patched below
  w.bits(sampleRate, 20);
  w.bits(numChannels - 1, 3);
  w.bits(bitsPerSample - 1, 5);
  w.bits(total, 36);
  for (let i = 0; i < 16; i++) w.bits(0, 8); // MD5, patched below

  let minFrame = Infinity;
  let maxFrame = 0;
  for (let start = 0, frame = 0; start < total; start += BLOCK_SIZE, frame++) {
    const block = ints.map((ch) => ch.subarray(start, Math.min(total, start + BLOCK_SIZE)));
    const before = w.pos;
    writeFrame(w, block, bitsPerSample, sampleRate, frame, stereo, scratch);
    minFrame = Math.min(minFrame, w.pos - before);
    maxFrame = Math.max(maxFrame, w.pos - before);
    if (hasher) hasher.update(md5Bytes(block, bytesPerSample));
    yield Math.min(1, (start + BLOCK_SIZE) / total);
  }

  const out = w.view().slice();
  const putU24 = (offset, v) => out.set([(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff], offset);
  putU24(MIN_FRAME_SIZE_OFFSET, maxFrame ? minFrame : 0);
  putU24(MIN_FRAME_SIZE_OFFSET + 3, maxFrame);
  if (hasher) out.set(hasher.digest(), MD5_OFFSET);
  return out;
}

/**
 * Pure function without dither (near-pure with dither: reads Math.random). Encodes audio as a FLAC file, blocking
 * until done. For long audio in the UI prefer encodeFlacAsync.
 *
 * @param {Float32Array[]} channels [C][N] floats -1..1, C = 1..8
 * @param {number} sampleRate  Hz (integer)
 * @param {16|24} bitsPerSample
 * @param {{dither?: boolean, stereo?: boolean, md5?: boolean}} [options]
 *   dither: TPDF dither before quantizing (default false); stereo: try mid/side etc. (default true);
 *   md5: store the MD5 of the samples in STREAMINFO (default true)
 * @returns {Uint8Array} The whole .flac file
 *
 * @example
 * const flac = encodeFlac([new Float32Array(48000)], 48000, 16); // one second of mono silence
 * new TextDecoder().decode(flac.subarray(0, 4)) // 'fLaC'
 * flac.length // 176 (42 bytes of header + 12 frames of 11-13 bytes, each a constant subframe)
 */
export function encodeFlac(channels, sampleRate, bitsPerSample, options = {}) {
  const gen = flacGenerator(channels, sampleRate, bitsPerSample, options);
  for (;;) {
    const step = gen.next();
    if (step.done) return step.value;
  }
}

/**
 * Command (yields to the event loop and calls onProgress). Same output as encodeFlac, but keeps the UI responsive.
 *
 * @param {Float32Array[]} channels [C][N]
 * @param {number} sampleRate
 * @param {16|24} bitsPerSample
 * @param {{dither?: boolean, stereo?: boolean, md5?: boolean}} [options]
 * @param {(fraction: number) => void} [onProgress]  0..1
 * @returns {Promise<Uint8Array>}
 */
export async function encodeFlacAsync(channels, sampleRate, bitsPerSample, options = {}, onProgress) {
  const gen = flacGenerator(channels, sampleRate, bitsPerSample, options);
  const maybeYield = makeYielder();
  for (;;) {
    const step = gen.next();
    if (step.done) return step.value;
    onProgress?.(step.value);
    await maybeYield();
  }
}
