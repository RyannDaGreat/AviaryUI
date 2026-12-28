/**
 * WAV (RIFF WAVE) encoder and decoder.
 *
 * Layout written: "RIFF" size "WAVE", "fmt " chunk, ("fact" chunk for float), "data" chunk with interleaved
 * little-endian samples. The reader walks any chunk list (LIST, bext, cue, junk, odd sizes with their pad byte).
 */

import {checkChannels, floatToInt} from './pcm.js';

const RIFF_HEADER_BYTES = 12; // "RIFF" + u32 size + "WAVE"
const CHUNK_HEADER_BYTES = 8; // 4-char id + u32 size
const FMT_PCM_BYTES = 16; // WAVEFORMAT with wBitsPerSample
const FMT_FLOAT_BYTES = 18; // WAVEFORMATEX: non-PCM formats carry cbSize (0)
const FACT_BYTES = 4; // u32 frame count; required by the spec for non-PCM formats
const MAX_RIFF_BYTES = 2 ** 32 - 1; // RIFF sizes are u32: a WAV file cannot be bigger than 4 GiB
const UNKNOWN_DATA_SIZE = 0xffffffff; // streaming writers that never patched the size write this (or 0)
const EXTENSIBLE_MIN_FMT_BYTES = 40; // WAVEFORMATEXTENSIBLE: 18 + cbSize 22
const EXTENSIBLE_SUBFORMAT_OFFSET = 24; // the SubFormat GUID starts with the real format tag (u16)

export const WAVE_FORMAT_PCM = 1;
export const WAVE_FORMAT_IEEE_FLOAT = 3;
export const WAVE_FORMAT_EXTENSIBLE = 0xfffe;

/** @type {Record<string, {tag: number, bits: number}>} */
const WAV_FORMATS = {
  pcm16: {tag: WAVE_FORMAT_PCM, bits: 16},
  pcm24: {tag: WAVE_FORMAT_PCM, bits: 24},
  float32: {tag: WAVE_FORMAT_IEEE_FLOAT, bits: 32},
};

/**
 * Pure function without dither; near-pure with dither (reads Math.random). Encodes audio as a WAV file.
 *
 * @param {Float32Array[]} channels [C][N] floats -1..1 (C = 1 or 2 here, any C works)
 * @param {number} sampleRate  Hz
 * @param {'pcm16'|'pcm24'|'float32'} format
 * @param {{dither?: boolean}} [options]  dither: TPDF dither for pcm16 / pcm24 (ignored for float32)
 * @returns {Uint8Array} The whole file
 *
 * @example
 * const bytes = encodeWav([new Float32Array([0, 0.5])], 48000, 'pcm16');
 * bytes.length                          // 48 (44-byte header + 2 samples * 2 bytes)
 * new TextDecoder().decode(bytes.subarray(0, 4)) // 'RIFF'
 * decodeWav(bytes).channels[0]          // Float32Array [0, 0.5]
 */
export function encodeWav(channels, sampleRate, format, {dither = false} = {}) {
  const frames = checkChannels(channels, 'encodeWav');
  const spec = WAV_FORMATS[format];
  if (!spec) throw new Error(`encodeWav: unknown format "${format}" (use ${Object.keys(WAV_FORMATS).join(', ')})`);
  const isFloat = spec.tag === WAVE_FORMAT_IEEE_FLOAT;
  const numChannels = channels.length;
  const bytesPerSample = spec.bits / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataBytes = frames * blockAlign;
  const fmtBytes = isFloat ? FMT_FLOAT_BYTES : FMT_PCM_BYTES;
  const factChunkBytes = isFloat ? CHUNK_HEADER_BYTES + FACT_BYTES : 0;
  const headerBytes = RIFF_HEADER_BYTES + CHUNK_HEADER_BYTES + fmtBytes + factChunkBytes + CHUNK_HEADER_BYTES;
  const padByte = dataBytes & 1;
  const total = headerBytes + dataBytes + padByte;
  if (total > MAX_RIFF_BYTES) throw new Error(`encodeWav: ${total} bytes is over the 4 GiB WAV limit; export a shorter range or use FLAC`);

  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);
  let p = 0;
  const id = (s) => {
    for (let i = 0; i < 4; i++) bytes[p++] = s.charCodeAt(i);
  };
  const u32 = (v) => (view.setUint32(p, v, true), (p += 4));
  const u16 = (v) => (view.setUint16(p, v, true), (p += 2));

  id('RIFF'); u32(total - CHUNK_HEADER_BYTES); id('WAVE');
  id('fmt '); u32(fmtBytes);
  u16(spec.tag); u16(numChannels); u32(sampleRate); u32(sampleRate * blockAlign); u16(blockAlign); u16(spec.bits);
  if (isFloat) {
    u16(0); // cbSize
    id('fact'); u32(FACT_BYTES); u32(frames);
  }
  id('data'); u32(dataBytes);

  if (isFloat) {
    for (let i = 0; i < frames; i++) for (let c = 0; c < numChannels; c++) (view.setFloat32(p, channels[c][i], true), (p += 4));
    return bytes;
  }
  const ints = floatToInt(channels, spec.bits, dither);
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const v = ints[c][i];
      for (let b = 0; b < bytesPerSample; b++) bytes[p++] = (v >> (8 * b)) & 0xff;
    }
  }
  return bytes;
}

/**
 * Pure function. True when the bytes start like a RIFF WAVE file.
 *
 * @param {Uint8Array} bytes
 * @returns {boolean}
 *
 * @example
 * isWav(encodeWav([new Float32Array(1)], 8000, 'pcm16')) // true
 * isWav(new Uint8Array(12))                              // false
 */
export function isWav(bytes) {
  const tag = (offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  return bytes.length >= RIFF_HEADER_BYTES && tag(0) === 'RIFF' && tag(8) === 'WAVE';
}

/**
 * Pure function. Returns a function that reads sample i (absolute byte offset) as a float -1..1 for the given
 * format tag and container size; throws for formats this reader does not support.
 *
 * @param {DataView} view
 * @param {number} tag   WAVE_FORMAT_PCM or WAVE_FORMAT_IEEE_FLOAT (after EXTENSIBLE is resolved)
 * @param {number} bytesPerSample  Container size (blockAlign / channels)
 * @returns {(offset: number) => number}
 *
 * @example
 * const view = new DataView(Int16Array.of(16384).buffer);
 * sampleReader(view, WAVE_FORMAT_PCM, 2)(0) // 0.5
 */
export function sampleReader(view, tag, bytesPerSample) {
  if (tag === WAVE_FORMAT_PCM) {
    // 8-bit WAV is unsigned with 128 as zero; wider sizes are signed. Samples narrower than the container
    // (e.g. 20 valid bits in 24, or 24 in 32) are left-justified, so dividing by the container range is right.
    if (bytesPerSample === 1) return (o) => (view.getUint8(o) - 128) / 128;
    if (bytesPerSample === 2) return (o) => view.getInt16(o, true) / 32768;
    if (bytesPerSample === 3) return (o) => ((view.getUint8(o) | (view.getUint8(o + 1) << 8) | (view.getInt8(o + 2) << 16)) / 8388608);
    if (bytesPerSample === 4) return (o) => view.getInt32(o, true) / 2147483648;
  }
  if (tag === WAVE_FORMAT_IEEE_FLOAT) {
    if (bytesPerSample === 4) return (o) => view.getFloat32(o, true);
    if (bytesPerSample === 8) return (o) => view.getFloat64(o, true);
  }
  throw new Error(`unsupported WAV sample format (format tag 0x${tag.toString(16).padStart(4, '0')}, ${bytesPerSample * 8}-bit); supported: PCM 8/16/24/32-bit, float 32/64-bit`);
}

/**
 * Pure function (except a console.warn for a truncated data chunk). Decodes a WAV file to float channels.
 *
 * Supports PCM 8/16/24/32-bit, IEEE float 32/64-bit, WAVE_FORMAT_EXTENSIBLE, any extra chunks (LIST, bext, ...) and
 * odd chunk sizes. A data chunk whose size is unknown (0 or 0xFFFFFFFF from streaming writers) or longer than the
 * file (truncated download) is read up to the last whole frame in the file, with a console warning.
 *
 * @param {Uint8Array} bytes  The whole file
 * @returns {{sampleRate: number, channels: Float32Array[]}}  channels [C][N]
 *
 * @example
 * const wav = decodeWav(encodeWav([Float32Array.of(0.25), Float32Array.of(-0.5)], 44100, 'pcm24'));
 * wav.sampleRate  // 44100
 * wav.channels    // [Float32Array [0.25], Float32Array [-0.5]]
 */
export function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag4 = (offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (bytes.length < RIFF_HEADER_BYTES) throw new Error('not a WAV file (too short)');
  const riff = tag4(0);
  if (riff === 'RF64' || riff === 'BW64') throw new Error('RF64 / BW64 (over 4 GiB) WAV files are not supported');
  if (riff === 'RIFX') throw new Error('big-endian (RIFX) WAV files are not supported');
  if (!isWav(bytes)) throw new Error('not a WAV file (no RIFF/WAVE header)');

  let fmt = null;
  let data = null;
  for (let p = RIFF_HEADER_BYTES; p + CHUNK_HEADER_BYTES <= bytes.length; ) {
    const id = tag4(p);
    const size = view.getUint32(p + 4, true);
    const body = p + CHUNK_HEADER_BYTES;
    if (id === 'fmt ') fmt = readFmt(view, body, size);
    if (id === 'data') {
      data = {offset: body, size};
      break; // data is the last chunk that matters; anything after it may be garbage in truncated files
    }
    p = body + size + (size & 1); // chunks are padded to even sizes
  }
  if (!fmt) throw new Error('WAV file has no "fmt " chunk');
  if (!data) throw new Error('WAV file has no "data" chunk');

  const {tag, numChannels, sampleRate, blockAlign} = fmt;
  if (numChannels < 1 || blockAlign < numChannels || blockAlign % numChannels) throw new Error(`WAV file has a bad fmt chunk (${numChannels} channels, block align ${blockAlign})`);
  const available = bytes.length - data.offset;
  let dataSize = data.size;
  if ((dataSize === 0 && available > 0) || dataSize === UNKNOWN_DATA_SIZE || dataSize > available) {
    console.warn(`decodeWav: data chunk says ${dataSize} bytes but ${available} are in the file; reading what is there`);
    dataSize = available;
  }
  const frames = Math.floor(dataSize / blockAlign);
  const bytesPerSample = blockAlign / numChannels;
  const read = sampleReader(view, tag, bytesPerSample);
  const channels = Array.from({length: numChannels}, () => new Float32Array(frames));
  for (let i = 0, o = data.offset; i < frames; i++) {
    for (let c = 0; c < numChannels; c++, o += bytesPerSample) channels[c][i] = read(o);
  }
  return {sampleRate, channels};
}

/**
 * Pure function. Parses a fmt chunk body; resolves WAVE_FORMAT_EXTENSIBLE to its real format tag.
 *
 * @param {DataView} view
 * @param {number} offset  Start of the chunk body
 * @param {number} size    Body size
 * @returns {{tag: number, numChannels: number, sampleRate: number, blockAlign: number, bits: number}}
 *
 * @example
 * // a 16-byte PCM fmt body for stereo 48 kHz 16-bit:
 * readFmt(view, 20, 16) // {tag: 1, numChannels: 2, sampleRate: 48000, blockAlign: 4, bits: 16}
 */
function readFmt(view, offset, size) {
  if (size < FMT_PCM_BYTES) throw new Error(`WAV fmt chunk is too short (${size} bytes)`);
  let tag = view.getUint16(offset, true);
  if (tag === WAVE_FORMAT_EXTENSIBLE) {
    if (size < EXTENSIBLE_MIN_FMT_BYTES) throw new Error(`WAVE_FORMAT_EXTENSIBLE fmt chunk is too short (${size} bytes)`);
    tag = view.getUint16(offset + EXTENSIBLE_SUBFORMAT_OFFSET, true);
  }
  return {
    tag,
    numChannels: view.getUint16(offset + 2, true),
    sampleRate: view.getUint32(offset + 4, true),
    blockAlign: view.getUint16(offset + 12, true),
    bits: view.getUint16(offset + 14, true),
  };
}
