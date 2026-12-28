/**
 * Waveform drawing for the track lanes: min/max peaks per pixel column from a cached mipmap, sample-level lines and
 * dots when zoomed in far, an RMS band, and the overview for the navigator.
 */
import {peaks} from "../audio/dsp/analysis.js";

const LEVELS = [64, 1024, 16384];  // mipmap block sizes (samples): each level is 16x coarser, so a column reads at most ~16 blocks
const DOTS_FROM = 6;  // px per sample: from here on each sample also gets a dot (sample-accurate editing view)
const cache = new WeakMap();  // channel -> {64: {min, max, rms}, …}

/**
 * Query (cached). Peak blocks of a channel at a block size, made on first use.
 *
 * @param {Float32Array} channel - [N]
 * @param {number} block - one of LEVELS
 * @returns {{min: Float32Array, max: Float32Array, rms: Float32Array}}
 */
function level(channel, block) {
  let levels = cache.get(channel);
  if (!levels) cache.set(channel, levels = {});
  if (!levels[block]) {
    const {min, max} = peaks(channel, block);
    const rms = new Float32Array(min.length);
    for (let b = 0; b < rms.length; b++) {
      let sum = 0;
      const end = Math.min(channel.length, (b + 1) * block);
      for (let i = b * block; i < end; i++) sum += channel[i] * channel[i];
      rms[b] = Math.sqrt(sum / Math.max(1, end - b * block));
    }
    levels[block] = {min, max, rms};
  }
  return levels[block];
}

/**
 * Query (cached). Min, max and RMS of channel[a, b), from the coarsest mipmap level whose blocks fit the span.
 *
 * @param {Float32Array} channel
 * @param {number} a - first sample (integer)
 * @param {number} b - one past the last sample (integer, > a)
 * @returns {[number, number, number]} [min, max, rms]
 */
export function span(channel, a, b) {
  const block = [...LEVELS].reverse().find(size => b - a >= size * 2);
  let min = Infinity, max = -Infinity, sum = 0, count = 0;
  if (!block) {
    for (let i = a; i < b; i++) { const x = channel[i]; if (x < min) min = x; if (x > max) max = x; sum += x * x; }
    return [min, max, Math.sqrt(sum / Math.max(1, b - a))];
  }
  const data = level(channel, block), first = Math.floor(a / block), last = Math.ceil(b / block);
  for (let k = first; k < last; k++) { if (data.min[k] < min) min = data.min[k]; if (data.max[k] > max) max = data.max[k]; sum += data.rms[k] * data.rms[k]; count++; }
  return [min, max, Math.sqrt(sum / Math.max(1, count))];
}

/**
 * Command. Draws one channel of a clip into a band of the canvas.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Float32Array} channel - the clip's channel
 * @param {{clipStart: number, gain: number, viewStart: number, scale: number, x0: number, x1: number, top: number, height: number, color: string, rms: string}} o
 *   clipStart: timeline sample of channel[0]; viewStart/scale: the view; x0..x1: the clip's visible columns; top/height: the band
 */
export function drawChannel(ctx, channel, o) {
  const mid = o.top + o.height / 2, half = o.height / 2 * o.gain;
  const y = v => mid - Math.max(-1, Math.min(1, v * o.gain)) * o.height / 2;
  ctx.fillStyle = o.color;
  ctx.strokeStyle = o.color;
  if (o.scale < 1) {  // columns of many samples: a min/max bar per column, RMS band on top
    const rmsBars = [];
    for (let x = Math.floor(o.x0); x < o.x1; x++) {
      const a = Math.max(0, Math.floor(o.viewStart + x / o.scale - o.clipStart)), b = Math.min(channel.length, Math.floor(o.viewStart + (x + 1) / o.scale - o.clipStart));
      if (b <= a) continue;
      const [lo, hi, r] = span(channel, a, b);
      const top = y(hi), bottom = y(lo);
      ctx.fillRect(x, top, 1, Math.max(1, bottom - top));
      rmsBars.push(x, Math.min(r, hi) * half, Math.min(r, -lo) * half);
    }
    ctx.fillStyle = o.rms;
    for (let i = 0; i < rmsBars.length; i += 3) ctx.fillRect(rmsBars[i], mid - rmsBars[i + 1], 1, rmsBars[i + 1] + rmsBars[i + 2]);
    return;
  }
  // a sample or less per column: a line through the samples, and dots when they are far apart
  const a = Math.max(0, Math.floor(o.viewStart + o.x0 / o.scale - o.clipStart) - 1), b = Math.min(channel.length, Math.ceil(o.viewStart + o.x1 / o.scale - o.clipStart) + 1);
  const xOf = i => (o.clipStart + i - o.viewStart) * o.scale;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = a; i < b; i++) i === a ? ctx.moveTo(xOf(i), y(channel[i])) : ctx.lineTo(xOf(i), y(channel[i]));
  ctx.stroke();
  if (o.scale >= DOTS_FROM) {
    const r = Math.min(o.scale / 4, DOTS_FROM / 2);
    for (let i = a; i < b; i++) { ctx.beginPath(); ctx.arc(xOf(i), y(channel[i]), r, 0, 2 * Math.PI); ctx.fill(); }
  }
}

/**
 * Command. Draws the overview of every track for the navigator: max |peak| of all clips per column.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../audio/types.js').Track[]} tracks
 * @param {number} extent - samples across the canvas width
 * @param {number} width - px
 * @param {number} height - px
 * @param {string} color
 */
export function drawOverview(ctx, tracks, extent, width, height, color) {
  const perColumn = extent / width, column = new Float32Array(Math.ceil(width));
  for (const track of tracks) for (const clip of track.clips) {
    const length = clip.channels[0].length, x0 = Math.floor(clip.start / perColumn), x1 = Math.min(width, Math.ceil((clip.start + length) / perColumn));
    for (let x = x0; x < x1; x++) {
      const a = Math.max(0, Math.floor(x * perColumn - clip.start)), b = Math.min(length, Math.floor((x + 1) * perColumn - clip.start));
      if (b <= a) continue;
      for (const channel of clip.channels) { const [lo, hi] = span(channel, a, b); column[x] = Math.max(column[x], hi * clip.gain, -lo * clip.gain); }
    }
  }
  ctx.fillStyle = color;
  for (let x = 0; x < column.length; x++) {
    const h = Math.min(1, column[x]) * height;
    ctx.fillRect(x, (height - h) / 2, 1, Math.max(h, 0));
  }
}
