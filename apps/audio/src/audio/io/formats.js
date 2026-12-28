/**
 * Export formats for the export dialog, and one encode() entry point that dispatches to the encoders.
 *
 * The heavy encoders (lamejs ~160 kB, Vorbis wasm ~600 kB base64, webm-muxer) are imported lazily on first use, so
 * they stay out of the app's startup bundle.
 *
 * Option descriptors use the same shape as EffectParam in ../types.js ({key, label, type, min, max, step, unit,
 * default, options}), so the dialog can render them with the effect-panel controls. Select values are strings.
 */

import {encodeWav} from './wav.js';

const option = {
  dither: (on) => ({key: 'dither', label: 'Dither', type: 'bool', default: on}),
  kbps: (values, def) => ({key: 'kbps', label: 'Bitrate', type: 'select', default: String(def), options: values.map((v) => ({value: String(v), label: `${v} kbps`}))}),
  quality: {key: 'quality', label: 'Quality', type: 'number', min: 0, max: 10, step: 1, default: 5},
};

/**
 * Formats offered by the export dialog. lossless: the export keeps every sample (at its bit depth).
 * @type {{id: string, label: string, ext: string, mime: string, lossless: boolean, options: object[]}[]}
 */
export const EXPORT_FORMATS = [
  {id: 'wav16', label: 'WAV 16-bit', ext: 'wav', mime: 'audio/wav', lossless: true, options: [option.dither(true)]},
  {id: 'wav24', label: 'WAV 24-bit', ext: 'wav', mime: 'audio/wav', lossless: true, options: [option.dither(false)]},
  {id: 'wav32f', label: 'WAV 32-bit float', ext: 'wav', mime: 'audio/wav', lossless: true, options: []},
  {id: 'flac16', label: 'FLAC 16-bit', ext: 'flac', mime: 'audio/flac', lossless: true, options: [option.dither(true)]},
  {id: 'flac24', label: 'FLAC 24-bit', ext: 'flac', mime: 'audio/flac', lossless: true, options: [option.dither(false)]},
  {id: 'mp3', label: 'MP3', ext: 'mp3', mime: 'audio/mpeg', lossless: false, options: [option.kbps([128, 192, 256, 320], 192)]},
  {id: 'ogg', label: 'Ogg Vorbis', ext: 'ogg', mime: 'audio/ogg', lossless: false, options: [option.quality]},
  {id: 'webm-opus', label: 'WebM Opus', ext: 'webm', mime: 'audio/webm', lossless: false, options: [option.kbps([64, 96, 128, 160, 192, 256], 128)]},
];

/** Extensions and MIME types for the import picker (what browsers can decode, plus WAV variants decodeWav reads). */
export const AUDIO_IMPORT_ACCEPT = ['audio/*', '.wav', '.wave', '.mp3', '.ogg', '.oga', '.opus', '.flac', '.m4a', '.aac', '.mp4', '.webm', '.aif', '.aiff', '.caf'];

/**
 * Pure function. The EXPORT_FORMATS entry for an id; throws for unknown ids.
 *
 * @param {string} id
 * @returns {object}
 *
 * @example
 * getFormat('flac24').label // 'FLAC 24-bit'
 */
export function getFormat(id) {
  const format = EXPORT_FORMATS.find((f) => f.id === id);
  if (!format) throw new Error(`Unknown export format "${id}" (known: ${EXPORT_FORMATS.map((f) => f.id).join(', ')})`);
  return format;
}

/**
 * Pure function. The `types` argument of pickSaveTarget for a format.
 *
 * @param {string} id
 * @returns {{description: string, accept: Record<string, string[]>}[]}
 *
 * @example
 * saveTypes('mp3') // [{description: 'MP3', accept: {'audio/mpeg': ['.mp3']}}]
 */
export function saveTypes(id) {
  const {label, mime, ext} = getFormat(id);
  return [{description: label, accept: {[mime]: ['.' + ext]}}];
}

/**
 * Pure function. A format's options with defaults filled in and select values turned into numbers.
 *
 * @param {object} format   EXPORT_FORMATS entry
 * @param {object} options  User choices (may be partial)
 * @returns {object}
 *
 * @example
 * resolveOptions(getFormat('mp3'), {})              // {kbps: 192}
 * resolveOptions(getFormat('mp3'), {kbps: '320'})   // {kbps: 320}
 */
export function resolveOptions(format, options) {
  return Object.fromEntries(format.options.map((o) => {
    const value = options[o.key] ?? o.default;
    return [o.key, o.type === 'select' ? Number(value) : value];
  }));
}

/**
 * Query (checks browser features). Whether this browser can export the format. Only WebM Opus can be missing (it needs
 * WebCodecs AudioEncoder, which needs https or localhost); everything else is always true.
 *
 * @param {string} id
 * @returns {Promise<boolean>}
 *
 * @example
 * await formatSupported('wav16')     // true
 * await formatSupported('webm-opus') // false over plain http
 */
export async function formatSupported(id) {
  getFormat(id);
  if (id !== 'webm-opus') return true;
  const {webmSupported} = await import('./webm.js');
  return webmSupported();
}

/**
 * Command (lazy-loads encoder modules, yields to the event loop, calls onProgress). Encodes audio in an export format.
 *
 * @param {string} formatId  An EXPORT_FORMATS id
 * @param {Float32Array[]} channels [C][N] floats -1..1 (C = 1 or 2)
 * @param {number} sampleRate  Hz
 * @param {object} [options]   Values for the format's options (missing ones use the defaults)
 * @param {(fraction: number) => void} [onProgress]  0..1 (WAV finishes in one step and reports only 1)
 * @returns {Promise<{bytes: Uint8Array, mime: string, ext: string}>}
 *
 * @example
 * const {bytes, ext} = await encode('flac24', [left, right], 48000, {}, (f) => (progress = f)); // ext 'flac'
 */
export async function encode(formatId, channels, sampleRate, options = {}, onProgress) {
  const format = getFormat(formatId);
  const opts = resolveOptions(format, options);
  const bytes = await encodeBytes(formatId, channels, sampleRate, opts, onProgress);
  onProgress?.(1);
  return {bytes, mime: format.mime, ext: format.ext};
}

/**
 * Command (see encode). The dispatch table of encode.
 *
 * @returns {Promise<Uint8Array>}
 */
async function encodeBytes(formatId, channels, sampleRate, opts, onProgress) {
  switch (formatId) {
    case 'wav16': return encodeWav(channels, sampleRate, 'pcm16', opts);
    case 'wav24': return encodeWav(channels, sampleRate, 'pcm24', opts);
    case 'wav32f': return encodeWav(channels, sampleRate, 'float32');
    case 'flac16':
    case 'flac24': {
      const {encodeFlacAsync} = await import('./flac.js');
      return encodeFlacAsync(channels, sampleRate, formatId === 'flac16' ? 16 : 24, opts, onProgress);
    }
    case 'mp3': {
      const {encodeMp3} = await import('./mp3.js');
      return encodeMp3(channels, sampleRate, opts.kbps, onProgress);
    }
    case 'ogg': {
      const {encodeOgg} = await import('./ogg.js');
      return encodeOgg(channels, sampleRate, opts.quality, onProgress);
    }
    case 'webm-opus': {
      const {encodeWebmOpus} = await import('./webm.js');
      return encodeWebmOpus(channels, sampleRate, opts.kbps, onProgress);
    }
  }
  throw new Error(`encode: no encoder for format "${formatId}"`);
}
