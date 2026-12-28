/**
 * Track lane geometry, hit testing and painting. One canvas per track; Timeline.svelte handles the pointer and calls
 * hitTest, Lane.svelte calls paintLane whenever what it shows changes.
 */
import {clipEnd, clipLength, envelopeAt} from "../audio/model.js";
import {drawChannel} from "./waveform.js";
import {spectrumImage} from "./spectra.svelte.js";

const HANDLE_REACH = 6;  // px: how near the pointer must be to grab a handle or envelope point
const SPECTRUM_GAP = 1;  // px: line between the waveform and spectrogram halves of a 'both' lane
const CLIP_TINT = 0.08;  // track colour over a clip body: enough to tell clips from empty lane, quiet behind the waveform
const BAR_TINT = 0.32, BAR_HOVER_TINT = 0.5;  // track colour of the clip name bar, stronger while hovered (it is the time-shift handle)
const FADE_SHADE = 0.55;  // the faded-out part of a clip is veiled with the background colour

let memo = {key: "", style: null};

/**
 * Query (cached per theme). Theme colours and sizes the canvas needs, read from CSS tokens on an element. The theme is
 * set on <html> (data-family, data-theme) before anything repaints, so that is the cache key.
 *
 * @param {Element} element
 * @returns {object}
 */
export function laneStyle(element) {
  const key = `${document.documentElement.dataset.family} ${document.documentElement.dataset.theme} ${devicePixelRatio}`;
  if (memo.key !== key) memo = {key, style: readStyle(element)};
  return memo.style;
}

/** Query. Reads the lane style tokens (see laneStyle). */
function readStyle(element) {
  const css = getComputedStyle(element), get = name => css.getPropertyValue(name).trim();
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;height:var(--clip-bar-height);width:var(--handle-size)";
  document.body.append(probe);  // not the canvas: a canvas draws no children, so a probe inside it measures 0
  const {height: bar, width: handle} = probe.getBoundingClientRect();
  probe.remove();
  return {bar, handle, background: get("--background"), panel: get("--panel"), line: get("--line"), strong: get("--strong-line"), text: get("--text"),
    muted: get("--muted"), accent: get("--accent"), rms: get("--wave-rms"), recording: get("--recording"), font: `${get("--font-size-small")} ${get("--font-label")}`,
    selectionAlpha: parseFloat(get("--selection-alpha")), waveAlpha: parseFloat(get("--wave-alpha")),
    tracks: Array.from({length: 8}, (_, i) => get(`--track-${i}`))};
}

/**
 * Pure function. The vertical bands of a lane: the clip bar on top, then waveform and/or spectrogram.
 *
 * @param {'wave'|'spectrum'|'both'} view
 * @param {number} height - px
 * @param {number} bar - clip bar height px
 * @returns {{wave: {top: number, height: number}|null, spectrum: {top: number, height: number}|null}}
 * @example bands("both", 100, 20) // {wave: {top: 20, height: 40}, spectrum: {top: 61, height: 39}}
 */
export function bands(view, height, bar) {
  const body = height - bar;
  if (view === "wave") return {wave: {top: bar, height: body}, spectrum: null};
  if (view === "spectrum") return {wave: null, spectrum: {top: bar, height: body}};
  const half = Math.floor(body / 2);
  return {wave: {top: bar, height: half}, spectrum: {top: bar + half + SPECTRUM_GAP, height: body - half - SPECTRUM_GAP}};
}

/**
 * Pure function. Envelope value at lane y (top = 1, bottom of the body = 0).
 *
 * @example envelopeValue(60, 20, 100) // 0.5
 */
export const envelopeValue = (y, top, height) => Math.min(1, Math.max(0, 1 - (y - top) / height));

/**
 * Pure function. What lies under lane point (x, y): an envelope point, a fade handle, a clip's name bar, a clip body, or
 * nothing.
 *
 * @param {import('../audio/types.js').Track} track
 * @param {number} x - lane px
 * @param {number} y - lane px
 * @param {{xOf: (t: number) => number, height: number, bar: number, handle: number, tool: string}} g
 * @returns {{kind: 'point'|'fadeIn'|'fadeOut'|'bar'|'clip'|'empty', clip?: object, index?: number}}
 * @example hitTest(track, 5, 5, g) // {kind: "bar", clip} when a clip's name strip is there
 */
export function hitTest(track, x, y, g) {
  if (g.tool === "envelope") {
    const top = g.bar, height = g.height - g.bar;
    const index = track.envelope.findIndex(p => Math.abs(g.xOf(p.t) - x) <= HANDLE_REACH && Math.abs(top + (1 - p.v) * height - y) <= HANDLE_REACH);
    if (index >= 0) return {kind: "point", index};
  }
  const clip = track.clips.find(c => g.xOf(c.start) <= x && x < g.xOf(clipEnd(c)));
  if (!clip) return {kind: "empty"};
  const left = g.xOf(clip.start + clip.fadeIn), right = g.xOf(clipEnd(clip) - clip.fadeOut);
  if (y >= g.bar && y <= g.bar + g.handle + HANDLE_REACH) {
    if (Math.abs(x - left) <= HANDLE_REACH) return {kind: "fadeIn", clip};
    if (Math.abs(x - right) <= HANDLE_REACH) return {kind: "fadeOut", clip};
  }
  return {kind: y < g.bar ? "bar" : "clip", clip};
}

/**
 * Command. Paints a whole lane.
 *
 * @param {CanvasRenderingContext2D} ctx - already scaled to CSS px
 * @param {object} o - {track, width, height, view: {start, scale}, rate, selection, selected, style, tool, take, hoverClip}
 */
export function paintLane(ctx, o) {
  const {track, width, height, view, style: s} = o;
  const xOf = t => (t - view.start) * view.scale;
  const color = s.tracks[track.color % s.tracks.length];
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = o.selected ? s.panel : s.background;
  ctx.fillRect(0, 0, width, height);
  const band = bands(track.view, height, s.bar);
  for (const clip of track.clips) paintClip(ctx, clip, {...o, xOf, color, band, hovered: clip.id === o.hoverClip});
  if (o.take) paintTake(ctx, o.take, {...o, xOf, band});
  const {start, end} = o.selection;
  if (o.selected && end > start) {
    ctx.globalAlpha = s.selectionAlpha;
    ctx.fillStyle = s.accent;
    ctx.fillRect(xOf(start), 0, xOf(end) - xOf(start), height);
    ctx.globalAlpha = 1;
  } else if (o.selected) {
    ctx.fillStyle = s.text;
    ctx.fillRect(Math.round(xOf(start)), 0, 1, height);
  }
  if (track.envelope.length || o.tool === "envelope") paintEnvelope(ctx, track.envelope, {...o, xOf, top: s.bar, body: height - s.bar});
}

/** Command. Paints one clip: body, name bar, waveform or spectrogram, fades. */
function paintClip(ctx, clip, o) {
  const {width, height, view, style: s, xOf, color, band} = o;
  const x0 = xOf(clip.start), x1 = xOf(clipEnd(clip));
  if (x1 < 0 || x0 > width) return;
  const v0 = Math.max(0, x0), v1 = Math.min(width, x1);
  ctx.fillStyle = s.panel;
  ctx.fillRect(v0, 0, v1 - v0, height);
  ctx.globalAlpha = CLIP_TINT;
  ctx.fillStyle = color;
  ctx.fillRect(v0, s.bar, v1 - v0, height - s.bar);
  ctx.globalAlpha = o.hovered ? BAR_HOVER_TINT : BAR_TINT;
  ctx.fillRect(v0, 0, v1 - v0, s.bar);
  ctx.globalAlpha = 1;
  ctx.fillStyle = s.text;
  ctx.font = s.font;
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.beginPath(); ctx.rect(v0, 0, v1 - v0, s.bar); ctx.clip();
  ctx.fillText(clip.name, Math.max(x0, 0) + s.handle, s.bar / 2);
  ctx.restore();
  if (band.wave) {
    const channels = clip.channels, h = (band.wave.height - (channels.length - 1)) / channels.length;
    channels.forEach((channel, c) => {
      const top = band.wave.top + c * (h + 1);
      ctx.globalAlpha = s.waveAlpha;
      drawChannel(ctx, channel, {clipStart: clip.start, gain: clip.gain, viewStart: view.start, scale: view.scale, x0: v0, x1: v1, top, height: h, color, rms: s.rms});
      ctx.globalAlpha = 1;
      if (c) { ctx.fillStyle = s.line; ctx.fillRect(v0, top - 1, v1 - v0, 1); }
    });
  }
  if (band.spectrum) paintSpectrum(ctx, clip, {...o, v0, v1, x0, top: band.spectrum.top, h: band.spectrum.height});
  if (band.wave && band.spectrum) { ctx.fillStyle = s.line; ctx.fillRect(v0, band.spectrum.top - 1, v1 - v0, 1); }
  paintFades(ctx, clip, {...o, x0, x1});
  ctx.fillStyle = s.strong;
  for (const x of [x0, x1 - 1]) if (x >= 0 && x < width) ctx.fillRect(Math.round(x), 0, 1, height);
  ctx.fillStyle = s.line;
  ctx.fillRect(v0, s.bar - 1, v1 - v0, 1);
}

/** Command. Paints a clip's spectrogram band from its cached image (asks for it when missing). */
function paintSpectrum(ctx, clip, o) {
  const image = spectrumImage(clip.channels, o.rate);
  if (!image) {
    ctx.fillStyle = o.style.muted;
    ctx.font = o.style.font;
    ctx.fillText("Computing spectrogram…", o.v0 + o.style.handle, o.top + o.h / 2);
    return;
  }
  const perColumn = image.hop, first = (o.view.start + o.v0 / o.view.scale - clip.start) / perColumn, last = (o.view.start + o.v1 / o.view.scale - clip.start) / perColumn;
  ctx.imageSmoothingEnabled = true;
  for (const tile of image.tiles) {
    const a = Math.max(first, tile.from), b = Math.min(last, tile.from + tile.canvas.width);
    if (b <= a) continue;
    const dx = o.v0 + (a - first) / (last - first) * (o.v1 - o.v0), dw = (b - a) / (last - first) * (o.v1 - o.v0);
    ctx.drawImage(tile.canvas, a - tile.from, 0, b - a, tile.canvas.height, dx, o.top, dw, o.h);
  }
}

/** Command. Shades a clip's fades and draws their handles. */
function paintFades(ctx, clip, o) {
  const {style: s, xOf, height} = o, top = s.bar, length = clipLength(clip);
  const inX = xOf(clip.start + clip.fadeIn), outX = xOf(clip.start + length - clip.fadeOut);
  ctx.fillStyle = s.background;
  ctx.globalAlpha = FADE_SHADE;
  if (clip.fadeIn) { ctx.beginPath(); ctx.moveTo(o.x0, top); ctx.lineTo(inX, top); ctx.lineTo(o.x0, height); ctx.fill(); }
  if (clip.fadeOut) { ctx.beginPath(); ctx.moveTo(outX, top); ctx.lineTo(o.x1, top); ctx.lineTo(o.x1, height); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = s.text;
  ctx.lineWidth = 1;
  if (clip.fadeIn) { ctx.beginPath(); ctx.moveTo(o.x0, height); ctx.lineTo(inX, top); ctx.stroke(); }
  if (clip.fadeOut) { ctx.beginPath(); ctx.moveTo(outX, top); ctx.lineTo(o.x1, height); ctx.stroke(); }
  if (o.hovered || clip.fadeIn || clip.fadeOut) {
    for (const x of [inX, outX]) {
      ctx.fillStyle = s.panel;
      ctx.fillRect(Math.round(x - s.handle / 2), top, s.handle, s.handle);
      ctx.strokeStyle = s.text;
      ctx.strokeRect(Math.round(x - s.handle / 2) + 0.5, top + 0.5, s.handle - 1, s.handle - 1);
    }
  }
}

/** Command. Draws the volume envelope line and its points. */
function paintEnvelope(ctx, envelope, o) {
  const {width, style: s, xOf, top, body} = o;
  const y = v => top + (1 - v) * body;
  ctx.strokeStyle = s.accent;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, y(envelopeAt(envelope, o.view.start)));
  for (const p of envelope) { const x = xOf(p.t); if (x > 0 && x < width) ctx.lineTo(x, y(p.v)); }
  ctx.lineTo(width, y(envelopeAt(envelope, o.view.start + width / o.view.scale)));
  ctx.stroke();
  for (const p of envelope) {
    const x = xOf(p.t);
    if (x < -s.handle || x > width + s.handle) continue;
    ctx.fillStyle = s.accent;
    ctx.fillRect(Math.round(x - s.handle / 2), Math.round(y(p.v) - s.handle / 2), s.handle, s.handle);
  }
}

/** Command. Draws the take being recorded, as it grows. */
function paintTake(ctx, take, o) {
  const {style: s, xOf, band, rate} = o;
  const ratio = rate / take.rate;  // take samples -> project samples
  let at = take.start;
  ctx.fillStyle = s.recording;
  const area = band.wave ?? band.spectrum;
  for (const chunk of take.chunks) {
    const n = chunk[0].length * ratio, x0 = xOf(at), x1 = xOf(at + n);
    if (x1 >= 0 && x0 <= o.width) {
      let peak = 0;
      for (const channel of chunk) for (const v of channel) peak = Math.max(peak, Math.abs(v));
      const h = Math.min(1, peak) * area.height;
      ctx.fillRect(x0, area.top + (area.height - h) / 2, Math.max(1, x1 - x0), Math.max(1, h));
    }
    at += n;
  }
}
