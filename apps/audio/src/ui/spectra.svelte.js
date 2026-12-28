/**
 * Spectrogram images of clips, computed in a worker and cached per channel array (immutable, so never stale). Lanes ask
 * with spectrumImage(); a missing image is requested and `spectra.version` bumps when it arrives, so lanes repaint.
 */
import {COLORMAPS, paint} from "../audio/dsp/colormaps.js";

const OPTIONS = {fftSize: 2048, hop: 256, rows: 256, minFreq: 30, scale: "log", minDb: -100, rangeDb: 90};
  // hop 256 ≈ 5 ms at 48 kHz: sharp enough for clicks and consonants; 2048-point window resolves 23 Hz, enough to show
  // mains hum harmonics; 256 log rows from 30 Hz; 90 dB range shows a -90 dBFS noise floor
const TILE_COLUMNS = 4096;  // canvases wider than ~32k px fail in browsers; tiles of 4096 columns stay far below that
export const spectra = $state({version: 0, colormap: "inferno"});

const images = new WeakMap();  // channels[0] -> {hop, tiles: [{from, canvas}]} | "pending"
const pending = new Map();  // job id -> channels[0]
let worker = null, nextId = 1;

/**
 * Pure function. Mono mix of a clip's channels (the spectrogram shows one picture per clip).
 *
 * @param {Float32Array[]} channels - [C][N]
 * @returns {Float32Array} [N]
 * @example monoOf([Float32Array.of(1, 0), Float32Array.of(0, 1)]) // Float32Array [0.5, 0.5]
 */
export function monoOf(channels) {
  if (channels.length === 1) return channels[0].slice();
  const out = new Float32Array(channels[0].length);
  for (const channel of channels) for (let i = 0; i < out.length; i++) out[i] += channel[i] / channels.length;
  return out;
}

/** Command. Paints a worker result into canvas tiles. */
function toTiles({columns, rows, data, hop}) {
  const rgba = paint(data, columns, rows, COLORMAPS[spectra.colormap]);
  const tiles = [];
  for (let from = 0; from < columns; from += TILE_COLUMNS) {
    const width = Math.min(TILE_COLUMNS, columns - from), canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = rows;
    const image = new ImageData(width, rows);
    for (let r = 0; r < rows; r++) image.data.set(rgba.subarray((r * columns + from) * 4, (r * columns + from + width) * 4), r * width * 4);
    canvas.getContext("2d").putImageData(image, 0, 0);
    tiles.push({from, canvas});
  }
  return {hop, tiles, raw: {columns, rows, data, hop}, colormap: spectra.colormap};
}

/**
 * Query (starts work on a miss). The spectrogram of a clip's audio, or null while it is being computed.
 *
 * @param {Float32Array[]} channels
 * @param {number} sampleRate
 * @returns {{hop: number, tiles: {from: number, canvas: HTMLCanvasElement}[]}|null}
 */
export function spectrumImage(channels, sampleRate) {
  const key = channels[0], found = images.get(key);
  if (found && found !== "pending") {
    if (found.colormap !== spectra.colormap) { const repainted = toTiles(found.raw); images.set(key, repainted); return repainted; }
    return found;
  }
  if (found) return null;
  images.set(key, "pending");
  if (!worker) {
    worker = new Worker(new URL("../audio/dsp/spectrogram.worker.js", import.meta.url), {type: "module"});
    worker.onmessage = ({data}) => {
      const owner = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) throw new Error(`Spectrogram failed: ${data.error}`);
      images.set(owner, toTiles(data));
      spectra.version++;
    };
  }
  const id = nextId++, channel = monoOf(channels);
  pending.set(id, key);
  worker.postMessage({id, channel, sampleRate, options: {...OPTIONS, maxFreq: sampleRate / 2}}, [channel.buffer]);
  return null;
}

/** Command. Switches the colour map; each cached spectrogram repaints from its intensities the next time it is drawn. */
export function setColormap(name) {
  spectra.colormap = name;
  spectra.version++;
}
