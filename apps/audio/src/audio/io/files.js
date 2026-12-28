/**
 * Browser file layer: files always save and always load, with or without the File System Access API.
 *
 * Chrome/Edge on https or localhost have showSaveFilePicker / showOpenFilePicker. Firefox, Safari, and every browser
 * over plain http (the pickers need a secure context) get the fallbacks: <a download> to save, <input type=file> to
 * open.
 *
 * SAVE ORDER: pick the target first, then encode, then write. Browsers allow a file picker only during "transient user
 * activation", which lasts about 5 s after a click (Chrome) and is used up by awaiting long work. Encoding a long
 * export can take seconds, so a picker opened after encoding would throw SecurityError ("must be handling a user
 * gesture"). So the click handler calls pickSaveTarget() first, in the same tick as the click, and only then encodes.
 */

import {decodeWav, isWav} from './wav.js';
import {resample} from './resample.js';

const URL_REVOKE_DELAY_MS = 60000; // keep the object URL alive until the browser has surely started the download
const SQRT_HALF = Math.SQRT1_2; // -3 dB: the Web Audio spec's centre/surround gain when down-mixing 5.1 to stereo
const GENERIC_MIME = 'application/octet-stream'; // picker accept key for bare extensions (its keys must be MIME types)

/**
 * Command (opens the save picker when the browser has one). Asks where to save; call it directly in a click handler,
 * before any slow work (see SAVE ORDER above).
 *
 * @param {{suggestedName: string, types: {description: string, accept: Record<string, string[]>}[]}} options
 *   types: e.g. [{description: 'WAV audio', accept: {'audio/wav': ['.wav']}}]
 * @returns {Promise<{name: string, write: (data: Blob|Uint8Array) => Promise<void>} | null>}
 *   null when the user cancelled the picker. Without a picker, write() downloads the file as suggestedName.
 *
 * @example
 * const target = await pickSaveTarget({suggestedName: 'Song.wav', types: [{description: 'WAV audio', accept: {'audio/wav': ['.wav']}}]});
 * if (!target) return;                    // cancelled
 * await target.write(encodeWav(ch, 48000, 'pcm16'));
 */
export async function pickSaveTarget({suggestedName, types}) {
  if (typeof window.showSaveFilePicker !== 'function') {
    return {name: suggestedName, write: async (data) => downloadBlob(toBlob(data, types), suggestedName)};
  }
  let handle;
  try {
    handle = await window.showSaveFilePicker({suggestedName, types});
  } catch (err) {
    if (err.name === 'AbortError') return null; // the user closed the picker
    throw err;
  }
  return {
    name: handle.name,
    write: async (data) => {
      const writable = await handle.createWritable();
      try {
        await writable.write(data);
        await writable.close();
      } catch (err) {
        await writable.abort(); // discard the half-written temp file, keep the original untouched
        throw err;
      }
    },
  };
}

/**
 * Pure function. Wraps bytes in a Blob typed with the first MIME type of the picker types.
 *
 * @param {Blob|Uint8Array} data
 * @param {{accept: Record<string, string[]>}[]} [types]
 * @returns {Blob}
 *
 * @example
 * toBlob(Uint8Array.of(1, 2), [{accept: {'audio/wav': ['.wav']}}]).type // 'audio/wav'
 */
function toBlob(data, types) {
  if (data instanceof Blob) return data;
  const type = Object.keys(types?.[0]?.accept ?? {})[0] ?? GENERIC_MIME;
  return new Blob([data], {type});
}

/**
 * Command. Starts a browser download of the blob with the given file name (no picker).
 *
 * @param {Blob} blob
 * @param {string} name  e.g. 'Song.flac'
 */
export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), URL_REVOKE_DELAY_MS); // revoking at once can cancel the download (Firefox, Safari)
}

/**
 * Command (opens a file picker). Lets the user choose files; call it directly in a click handler.
 *
 * Without showOpenFilePicker it clicks a hidden <input type=file>. Cancel is detected with the input's "cancel"
 * event (Chrome 113+, Firefox 91+, Safari 16.4+); in older browsers a cancelled pick leaves the promise pending
 * forever, which is harmless because nothing waits on it but the click handler.
 *
 * @param {{accept: string[], multiple?: boolean, description?: string}} options
 *   accept: extensions ('.wav') and/or MIME types ('audio/*')
 * @returns {Promise<File[]>} Empty when cancelled
 *
 * @example
 * const files = await openFiles({accept: ['.penguinaudio'], description: 'Penguin Audio project'});
 * const [file] = await openFiles({accept: AUDIO_IMPORT_ACCEPT, multiple: true, description: 'Audio files'});
 */
export async function openFiles({accept, multiple = false, description = 'Files'}) {
  if (typeof window.showOpenFilePicker === 'function') {
    let handles;
    try {
      handles = await window.showOpenFilePicker({multiple, types: [{description, accept: pickerAccept(accept)}]});
    } catch (err) {
      if (err.name === 'AbortError') return []; // the user closed the picker
      throw err;
    }
    return Promise.all(handles.map((h) => h.getFile()));
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept.join(',');
    input.multiple = multiple;
    input.style.display = 'none';
    const finish = (files) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => finish([...input.files]));
    input.addEventListener('cancel', () => finish([]));
    document.body.append(input); // Safari only opens pickers for inputs that are in the document
    input.click();
  });
}

/**
 * Pure function. Turns a mixed list of extensions and MIME types into a showOpenFilePicker accept object.
 *
 * @param {string[]} accept
 * @returns {Record<string, string[]>}
 *
 * @example
 * pickerAccept(['.wav', '.flac', 'audio/*']) // {'application/octet-stream': ['.wav', '.flac'], 'audio/*': []}
 */
export function pickerAccept(accept) {
  const extensions = accept.filter((a) => a.startsWith('.'));
  const mimes = accept.filter((a) => !a.startsWith('.'));
  return {...(extensions.length ? {[GENERIC_MIME]: extensions} : {}), ...Object.fromEntries(mimes.map((m) => [m, []]))};
}

/**
 * Pure function. Down-mixes to at most 2 channels; 1 and 2 channels pass through unchanged.
 *   4 channels (quad L R SL SR):        L = (L + SL) / 2,  R = (R + SR) / 2
 *   6 channels (5.1 L R C LFE SL SR):   L = L + √½·(C + SL),  R = R + √½·(C + SR)   (LFE dropped)
 *   other counts:                       L = mean of even-numbered channels, R = mean of odd-numbered channels
 * The 4- and 6-channel rules are the Web Audio spec's "speakers" down-mix rules.
 *
 * @param {Float32Array[]} channels [C][N]
 * @returns {Float32Array[]} [min(C, 2)][N]
 *
 * @example
 * downmixToStereo([Float32Array.of(1), Float32Array.of(0), Float32Array.of(1), Float32Array.of(0)])
 * // [Float32Array [1], Float32Array [0]]   (quad: left = (1 + 1) / 2)
 * downmixToStereo([Float32Array.of(0.2), Float32Array.of(0.4), Float32Array.of(0.6)])
 * // [Float32Array [0.4], Float32Array [0.4]] (3 ch: left = mean(0.2, 0.6), right = 0.4)
 */
export function downmixToStereo(channels) {
  if (channels.length <= 2) return channels;
  const n = channels[0].length;
  const mix = (terms) => {
    const out = new Float32Array(n);
    for (const [ch, gain] of terms) for (let i = 0; i < n; i++) out[i] += gain * ch[i];
    return out;
  };
  if (channels.length === 4) {
    const [l, r, sl, sr] = channels;
    return [mix([[l, 0.5], [sl, 0.5]]), mix([[r, 0.5], [sr, 0.5]])];
  }
  if (channels.length === 6) {
    const [l, r, c, , sl, sr] = channels;
    return [mix([[l, 1], [c, SQRT_HALF], [sl, SQRT_HALF]]), mix([[r, 1], [c, SQRT_HALF], [sr, SQRT_HALF]])];
  }
  const side = (parity) => {
    const group = channels.filter((_, i) => i % 2 === parity);
    return mix(group.map((ch) => [ch, 1 / group.length]));
  };
  return [side(0), side(1)];
}

/**
 * Pure function. File name without its extension, for track names.
 *
 * @param {string} name
 * @returns {string}
 *
 * @example
 * baseName('Take 3.final.wav') // 'Take 3.final'
 * baseName('README')           // 'README'
 */
export function baseName(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * Query (reads the file; decodes with the browser's audio decoder). Decodes an audio file at the project's sample
 * rate, so it arrives resampled and ready to place. Keeps at most 2 channels (see downmixToStereo).
 *
 * decodeAudioData handles what the browser supports (WAV, MP3, AAC/M4A, Ogg, Opus, FLAC; Safari: no Ogg Vorbis
 * before 17). The one known gap with a fallback: WAV variants some browsers refuse (32-bit int, 64-bit float,
 * WAVE_FORMAT_EXTENSIBLE in older Safari): when decodeAudioData rejects a file that is a WAV, decodeWav reads it
 * and resample.js converts the rate. Any other rejection throws an Error naming the file.
 *
 * @param {File} file
 * @param {number} sampleRate  Project rate, Hz
 * @returns {Promise<{name: string, channels: Float32Array[], sampleRate: number}>}
 *   name: file name without extension; channels: [1 or 2][N] at sampleRate
 *
 * @example
 * const {name, channels} = await decodeAudioFile(file, 48000); // 'Take 3', [left, right]
 */
export async function decodeAudioFile(file, sampleRate) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const context = new OfflineAudioContext(1, 1, sampleRate);
  let buffer;
  try {
    buffer = await context.decodeAudioData(bytes.slice().buffer); // decodeAudioData detaches its input: give it a copy
  } catch (err) {
    if (!isWav(bytes)) throw new Error(`Cannot open "${file.name}": this browser cannot decode it (${err.message || err.name})`, {cause: err});
    return {name: baseName(file.name), channels: decodeWavFallback(bytes, file.name, sampleRate), sampleRate};
  }
  const channels = Array.from({length: buffer.numberOfChannels}, (_, c) => buffer.getChannelData(c));
  return {name: baseName(file.name), channels: downmixToStereo(channels), sampleRate};
}

/**
 * Pure function. The WAV path of decodeAudioFile: decodeWav, down-mix, resample to the project rate.
 *
 * @param {Uint8Array} bytes
 * @param {string} fileName  For error messages
 * @param {number} sampleRate
 * @returns {Float32Array[]} [1 or 2][N]
 *
 * @example
 * decodeWavFallback(encodeWav([new Float32Array(44100)], 44100, 'float32'), 'a.wav', 48000)[0].length // 48000
 */
function decodeWavFallback(bytes, fileName, sampleRate) {
  let wav;
  try {
    wav = decodeWav(bytes);
  } catch (err) {
    throw new Error(`Cannot open "${fileName}": ${err.message}`, {cause: err});
  }
  return resample(downmixToStereo(wav.channels), wav.sampleRate, sampleRate);
}
