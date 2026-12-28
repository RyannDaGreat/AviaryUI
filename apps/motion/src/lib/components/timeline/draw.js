// Canvas drawing of the timeline: filmstrips, waveforms, the ruler and the overview. Each function draws one canvas
// that is never wider than the view (callers size it to the visible part), so the cost follows the screen, not the
// project length. Colours arrive resolved (computed CSS tokens), so the theme stays in CSS.
import {clipEnd} from "../../model/project.js";
import {peakLevel} from "../../engine/media.js";
import {pixelX, filmstripTiles, bucketRange, clipGain, rulerSteps, rulerLabel, rowLayout} from "./layout.js";

const RULER_LABEL_PX = 72;  // px a ruler label needs: "00:00:00:00" in the small code face plus a gap
const RULER_TICK_PX = 8;  // px between ruler ticks at the closest (denser reads as a grey smear)
const RULER_MAJOR_TICK = 0.45;  // fraction of the ruler height a labelled tick spans (from the bottom)
const RULER_MINOR_TICK = 0.2;  // fraction an unlabelled tick spans
const WAVE_FILL = 0.9;  // fraction of the half height a full-scale sample reaches (a hair of room at the edges)

/**
 * Command. Sizes a canvas's backing store to its CSS box at the device pixel ratio and returns its 2D context, scaled so
 * drawing uses CSS pixels.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {number} width - CSS pixels
 * @param {number} height - CSS pixels
 * @returns {CanvasRenderingContext2D}
 */
export function prepare(canvas, width, height) {
  const ratio = devicePixelRatio || 1;
  const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  return context;
}

/**
 * Command. Draws a clip's filmstrip: thumbnails of its source at each tile's time, tile width from the media's aspect.
 * Missing thumbnails (still decoding) leave the tile empty; the caller redraws when pool.version bumps.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {object} clip
 * @param {object} media
 * @param {{x0: number, left: number, width: number}} box - The clip's on-screen box
 * @param {number} height - Strip height (CSS px)
 * @param {number} scale - Pixels per second
 * @param {(mediaId: string, sourceTime: number) => (ImageBitmap|null)} thumbnail
 */
export function drawFilmstrip(context, clip, media, box, height, scale, thumbnail) {
  const aspect = media.width && media.height ? media.width / media.height : 16 / 9;
  const tile = Math.max(1, Math.round(height * aspect));
  for (const {x, t} of filmstripTiles(box.x0, box.left, box.left + box.width, tile, clip.start, scale)) {
    const bitmap = thumbnail(media.id, clip.in + (t - clip.start) * clip.speed);
    if (bitmap) context.drawImage(bitmap, x, 0, tile, height);
  }
}

/**
 * Command. Draws a clip's waveform, one column per pixel (min to max of the peaks under it), scaled by the clip's
 * gain (volume envelope and fades) so what you see is what plays.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {object} clip
 * @param {{levels: Array<{perSecond: number, min: Float32Array, max: Float32Array}>}} peaks
 * @param {{x0: number, left: number, width: number}} box
 * @param {number} height
 * @param {number} scale
 * @param {string} color
 */
export function drawWaveform(context, clip, peaks, box, height, scale, color) {
  const level = peakLevel(peaks, scale / clip.speed);
  const count = level.min.length, middle = height / 2, reach = middle * WAVE_FILL;
  const firstColumn = Math.max(0, -box.left), lastColumn = Math.min(box.width, box.x0 + (clipEnd(clip) - clip.start) * scale - box.left + 1);
  context.fillStyle = color;
  context.beginPath();
  for (let x = firstColumn; x < lastColumn; x++) {
    const u0 = (x + box.left - box.x0) / scale, u1 = u0 + 1 / scale;
    const [first, last] = bucketRange(clip.in + u0 * clip.speed, clip.in + u1 * clip.speed, level.perSecond, count);
    if (first >= last) continue;
    let low = Infinity, high = -Infinity;
    for (let i = first; i < last; i++) { low = Math.min(low, level.min[i]); high = Math.max(high, level.max[i]); }
    const gain = clipGain(clip, Math.max(0, u0));
    const top = middle - Math.min(1, high * gain) * reach, bottom = middle - Math.max(-1, low * gain) * reach;
    context.rect(x, top, 1, Math.max(1, bottom - top));
  }
  context.fill();
}

/**
 * Command. Draws the ruler: ticks on round spans (frames when zoomed in), labels on the major ones. Ticks land on the
 * pixel columns every other layer uses (pixelX), drawn as one-pixel rectangles so they stay crisp.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {{width: number, height: number, scale: number, scrollLeft: number, fps: number}} view
 * @param {{tick: string, label: string, font: string, inset: number}} style - Resolved colours, the label font, and the label inset from its tick (px)
 */
export function drawRuler(context, {width, height, scale, scrollLeft, fps}, style) {
  const {major, minor} = rulerSteps(scale, fps, RULER_LABEL_PX, RULER_TICK_PX);
  const first = Math.floor(scrollLeft / scale / minor), last = Math.ceil((scrollLeft + width) / scale / minor);
  const perMajor = Math.round(major / minor);
  context.fillStyle = style.tick;
  for (let i = first; i <= last; i++) {
    const x = pixelX(i * minor, scale, scrollLeft);
    const tall = i % perMajor === 0;
    const length = Math.round(height * (tall ? RULER_MAJOR_TICK : RULER_MINOR_TICK));
    context.fillRect(x, height - length, 1, length);
  }
  context.fillStyle = style.label;
  context.font = style.font;
  context.textBaseline = "top";
  const firstMajor = Math.max(0, Math.floor(scrollLeft / scale / major));  // the step holding the left edge
  for (let i = firstMajor; i * major * scale <= scrollLeft + width; i++) {
    const x = pixelX(i * major, scale, scrollLeft);
    const next = pixelX((i + 1) * major, scale, scrollLeft);
    const pinned = i === firstMajor && x < 0 && next >= RULER_LABEL_PX;  // its tick is off the left edge: keep the label in view while room lasts
    if (x >= 0 || pinned) context.fillText(rulerLabel(i * major, fps, major), Math.max(x, 0) + style.inset, style.inset);
  }
}

/**
 * Command. Draws the overview under the navigator window: one band per track, every clip as a bar in its colour, and
 * the playhead.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {object} project
 * @param {{width: number, height: number, world: number, time: number}} frame - Strip size, world seconds, playhead
 * @param {(clip: object) => string} colorOf - Resolved colour of a clip
 * @param {string} playheadColor
 */
export function drawOverview(context, project, {width, height, world, time}, colorOf, playheadColor) {
  const tracks = project.tracks;
  if (!tracks.length || !(world > 0)) return;
  const band = height / tracks.length;
  const {rows} = rowLayout(tracks, {}, band);
  const rowOf = new Map(rows.map(row => [row.id, row]));
  for (const clip of Object.values(project.clips)) {
    const row = rowOf.get(clip.trackId);
    if (!row) continue;
    const x0 = Math.floor(clip.start / world * width), x1 = Math.ceil(clipEnd(clip) / world * width);
    context.fillStyle = colorOf(clip);
    context.fillRect(x0, Math.round(row.top + band / 4), Math.max(1, x1 - x0), Math.max(1, Math.round(band / 2)));
  }
  context.fillStyle = playheadColor;
  context.fillRect(Math.round(time / world * width), 0, 1, height);
}
