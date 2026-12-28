// Pure layout arithmetic of the timeline: pixel positions of times, the visible part of a clip, ruler steps and labels,
// track rows, filmstrip tiles, waveform columns and the volume envelope. No DOM, no state: Timeline.svelte and its parts
// call these with the view (view.svelte.js) and the project.
import {timecode, clipEnd} from "../../model/project.js";
import {valueAt} from "../../model/anim.js";

const STEP_EPSILON = 1e-9;  // relative float error tolerated when testing that one ruler step divides another

/**
 * Pure function. Screen x (whole pixels, in the lane area) of timeline second t. Every timeline layer rounds through
 * this one function, so clip edges, the playhead and the ruler's ticks land on the same pixel columns.
 *
 * @param {number} t - Seconds
 * @param {number} scale - Pixels per second
 * @param {number} scrollLeft - Pixels from 0 s to the lane area's left edge
 * @returns {number}
 *
 * @example pixelX(2.5, 40, 30) // 70
 */
export const pixelX = (t, scale, scrollLeft) => Math.round(t * scale - scrollLeft);

/**
 * Pure function. The timeline seconds a lane area shows.
 *
 * @param {number} scale
 * @param {number} scrollLeft
 * @param {number} width - Lane area width in pixels
 * @returns {[number, number]}
 *
 * @example visibleRange(50, 100, 500) // [2, 12]
 */
export const visibleRange = (scale, scrollLeft, width) => [scrollLeft / scale, (scrollLeft + width) / scale];

/**
 * Pure function. The on-screen box of a clip in a lane `width` pixels wide, or null when it is off screen. The box is
 * clamped to one pixel past each side of the lane, so no element is ever wider than the viewport, and spans x0..x1
 * inclusive: the next clip's box starts on this one's last column, so neighbours share one seam line.
 *
 * @param {number} start - Clip start (s)
 * @param {number} end - Clip end (s)
 * @param {number} scale
 * @param {number} scrollLeft
 * @param {number} width
 * @returns {{x0: number, x1: number, left: number, width: number}|null} x0, x1: the clip's true edges (may be far off screen)
 *
 * @example clipBox(1, 3, 100, 0, 500) // {x0: 100, x1: 300, left: 100, width: 201}
 * @example clipBox(0, 3600, 100, 1000, 500) // {x0: -1000, x1: 359000, left: -1, width: 503}
 * @example clipBox(10, 11, 100, 0, 500) // null
 */
export function clipBox(start, end, scale, scrollLeft, width) {
  const x0 = pixelX(start, scale, scrollLeft), x1 = pixelX(end, scale, scrollLeft);
  if (x1 < -1 || x0 > width + 1) return null;
  const left = Math.max(x0, -1), right = Math.min(x1, width + 1);
  return {x0, x1, left, width: right - left + 1};
}

/**
 * Pure function. Which part of a clip a pointer at lane x presses: an edge zone (trim) or the body (move). The zones
 * shrink on short clips so the body stays grabbable.
 *
 * @param {number} x - Lane x of the pointer
 * @param {number} x0 - Clip's left edge
 * @param {number} x1 - Clip's right edge
 * @param {number} zone - Edge zone width in pixels
 * @returns {"head"|"tail"|"body"}
 *
 * @example clipZone(103, 100, 300, 6) // "head"
 * @example clipZone(200, 100, 300, 6) // "body"
 * @example clipZone(109, 100, 112, 6) // "tail" (a 12 px clip: a third each)
 */
export function clipZone(x, x0, x1, zone) {
  const edge = Math.min(zone, (x1 - x0) / 3);
  if (x <= x0 + edge) return "head";
  if (x >= x1 - edge) return "tail";
  return "body";
}

/**
 * Pure function. Ruler steps for a zoom: the major step (labelled) is the shortest "round" span at least `minLabelPx`
 * wide, from single frames up to hours and on without end (2x, 5x, 10x...); the minor step is the largest round span
 * that divides it: the shortest one at least `minTickPx` wide.
 *
 * @param {number} scale - Pixels per second
 * @param {number} fps
 * @param {number} minLabelPx - Room a label needs
 * @param {number} minTickPx - Closest two ticks may be
 * @returns {{major: number, minor: number}} Seconds
 *
 * @example rulerSteps(100, 30, 80, 8) // {major: 1, minor: 0.1666…} (5 frames)
 * @example rulerSteps(3000, 30, 80, 8) // {major: 0.0333…, minor: 0.0333…} (one frame: 100 px wide)
 * @example rulerSteps(1000, 30, 80, 8) // {major: 0.1666…, minor: 0.0333…} (5 frames, ticks on every frame)
 * @example rulerSteps(0.05, 30, 80, 8) // {major: 1800, minor: 300}
 * @example rulerSteps(0.0001, 30, 80, 8) // {major: 1800000, minor: 180000} (500 h: no zoom limit)
 */
export function rulerSteps(scale, fps, minLabelPx, minTickPx) {
  const steps = rulerCandidates(fps, minLabelPx / scale);
  const major = steps.find(step => step * scale >= minLabelPx);
  const divides = step => Math.abs(major / step - Math.round(major / step)) < STEP_EPSILON * major / step;
  const minor = steps.find(step => step <= major && step * scale >= minTickPx && divides(step));
  return {major, minor};
}

const ROUND_SECONDS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];  // spans an editor's ruler labels by
const FRAME_STEPS = [1, 2, 5, 10];  // frame counts below one second

/**
 * Pure function. Every round ruler span in seconds, from one frame up to at least `atLeast`: frame counts, half a
 * second when it is whole frames, round seconds and minutes, then hours times 2, 5, 10, 20, 50...
 *
 * @param {number} fps
 * @param {number} atLeast - Seconds the list must reach
 * @returns {number[]} Ascending
 *
 * @example rulerCandidates(30, 1).map(s => +(s * 30).toFixed(3)) // [1, 2, 5, 10, 15, 30, 60, 150, ...] (frames: up to an hour)
 * @example rulerCandidates(25, 7200).slice(-3) // [1800, 3600, 7200]
 */
export function rulerCandidates(fps, atLeast) {
  const steps = FRAME_STEPS.filter(frames => frames < fps).map(frames => frames / fps);
  if (fps % 2 === 0 && fps / 2 > FRAME_STEPS.at(-1)) steps.push(0.5);
  steps.push(...ROUND_SECONDS);
  for (let decade = 3600; steps.at(-1) < atLeast; decade *= 10) steps.push(...[2, 5, 10].map(n => n * decade));
  return steps;
}

/**
 * Pure function. A ruler label: minutes and seconds ("01:05"), hours when the time reaches an hour ("1:00:05"), and the
 * frame ("01:05:12") when the labelled step is shorter than a second.
 *
 * @param {number} t - Seconds
 * @param {number} fps
 * @param {number} step - Major step in seconds
 * @returns {string}
 *
 * @example rulerLabel(65, 30, 5) // "01:05"
 * @example rulerLabel(65.4, 30, 0.2) // "01:05:12"
 * @example rulerLabel(3725, 30, 60) // "1:02:05"
 */
export function rulerLabel(t, fps, step) {
  const [hours, minutes, seconds, frames] = timecode(t, fps).split(":");
  const clock = Number(hours) > 0 ? `${Number(hours)}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
  return step < 1 ? `${clock}:${frames}` : clock;
}

/**
 * Pure function. Vertical layout of the track rows: each row's top and height in pixels, top to bottom.
 *
 * @param {Array<{id: string}>} tracks - Display order
 * @param {Object<string, number>} heights - Row height by track id (missing: `fallback`)
 * @param {number} fallback - Default row height
 * @returns {{rows: Array<{id: string, top: number, height: number}>, total: number}}
 *
 * @example rowLayout([{id: "v"}, {id: "a"}], {a: 50}, 80) // {rows: [{id: "v", top: 0, height: 80}, {id: "a", top: 80, height: 50}], total: 130}
 */
export function rowLayout(tracks, heights, fallback) {
  let top = 0;
  const rows = tracks.map(track => {
    const row = {id: track.id, top, height: heights[track.id] ?? fallback};
    top += row.height;
    return row;
  });
  return {rows, total: top};
}

/**
 * Pure function. Filmstrip tiles of a clip that fall inside a box: tile i covers clip x [x0 + i * tile, x0 + (i+1) *
 * tile), so tiles stay on their source frames while the view scrolls. `t` is the timeline second at the tile's left.
 *
 * @param {number} x0 - Clip's left edge (lane x)
 * @param {number} left - Box left (lane x)
 * @param {number} right - Box right (lane x, exclusive)
 * @param {number} tile - Tile width in pixels
 * @param {number} start - Clip start (s)
 * @param {number} scale - Pixels per second
 * @returns {Array<{x: number, t: number}>} x: tile left in box pixels
 *
 * @example filmstripTiles(-150, 0, 200, 100, 4, 50) // [{x: -50, t: 6}, {x: 50, t: 8}, {x: 150, t: 10}]
 */
export function filmstripTiles(x0, left, right, tile, start, scale) {
  const tiles = [];
  for (let i = Math.max(0, Math.floor((left - x0) / tile)); x0 + i * tile < right; i++) tiles.push({x: x0 + i * tile - left, t: start + i * tile / scale});
  return tiles;
}

/**
 * Pure function. The bucket range of a waveform peak level that covers a source span (at least one bucket).
 *
 * @param {number} s0 - Source seconds
 * @param {number} s1 - Source seconds (> s0)
 * @param {number} perSecond - Buckets per second of the level
 * @param {number} count - Buckets in the level
 * @returns {[number, number]} [first, last) bucket indexes, empty when outside the source
 *
 * @example bucketRange(1, 1.1, 50, 500) // [50, 55]
 * @example bucketRange(20, 21, 50, 500) // [500, 500]
 */
export function bucketRange(s0, s1, perSecond, count) {
  const first = Math.max(0, Math.min(count, Math.floor(s0 * perSecond)));
  return [first, Math.min(count, Math.max(first + 1, Math.floor(s1 * perSecond)))];
}

/**
 * Pure function. The gain shown by a clip at local time u: its animated volume times its fades (as engine/audio.js
 * plays it).
 *
 * @param {{volume: *, fadeIn: number, fadeOut: number, duration: number}} clip
 * @param {number} u - Seconds from the clip's start
 * @returns {number}
 *
 * @example clipGain({volume: 1, fadeIn: 2, fadeOut: 0, duration: 10}, 1) // 0.5
 */
export function clipGain(clip, u) {
  const fadeIn = clip.fadeIn > 0 ? Math.min(1, u / clip.fadeIn) : 1;
  const fadeOut = clip.fadeOut > 0 ? Math.min(1, (clip.duration - u) / clip.fadeOut) : 1;
  return valueAt(clip.volume, u) * Math.max(0, fadeIn) * Math.max(0, fadeOut);
}

/**
 * Pure function. Lane y of a gain on the volume envelope: 0 at the bottom, `top` gain at the top edge (inside a margin
 * so the line stays grabbable at both ends).
 *
 * @param {number} gain
 * @param {number} height - Envelope area height in pixels
 * @param {number} top - Gain at the top
 * @param {number} margin - Pixels kept free at the top and bottom
 * @returns {number}
 *
 * @example gainToY(1, 100, 2, 0) // 50
 * @example gainToY(0, 100, 2, 4) // 96
 */
export const gainToY = (gain, height, top, margin) => margin + (1 - gain / top) * (height - 2 * margin);

/**
 * Pure function. The inverse of gainToY, bounded to [0, top] (the envelope cannot show gains outside its area; the
 * inspector sets any gain).
 *
 * @param {number} y
 * @param {number} height
 * @param {number} top
 * @param {number} margin
 * @returns {number}
 *
 * @example yToGain(50, 100, 2, 0) // 1
 * @example yToGain(-30, 100, 2, 0) // 2
 */
export const yToGain = (y, height, top, margin) => Math.max(0, Math.min(top, top * (1 - (y - margin) / (height - 2 * margin))));

/**
 * Pure function. SVG polyline points of a clip's volume envelope across the visible part of its box, sampled every
 * `stepPx` pixels plus at every key (so corners stay sharp).
 *
 * @param {*} volume - Animated volume
 * @param {{x0: number, left: number, width: number}} box
 * @param {number} scale - Pixels per second
 * @param {(gain: number) => number} toY
 * @param {number} stepPx
 * @returns {string} "x,y x,y ..." in box pixels
 *
 * @example envelopePoints(1, {x0: 0, left: 0, width: 101}, 10, gain => 50 - gain * 25, 50) // "0,25 50,25 100,25"
 */
export function envelopePoints(volume, box, scale, toY, stepPx) {
  const xs = new Set();
  for (let x = 0; x < box.width; x += stepPx) xs.add(x);
  xs.add(box.width - 1);
  if (volume && typeof volume === "object" && volume.keys) {
    for (const key of volume.keys) {
      const x = box.x0 + key.t * scale - box.left;
      if (x > 0 && x < box.width - 1) xs.add(x);
    }
  }
  return [...xs].sort((a, b) => a - b).map(x => `${round2(x)},${round2(toY(valueAt(volume, (x + box.left - box.x0) / scale)))}`).join(" ");
}

/** Pure function. Rounds to two decimals (compact SVG). @example round2(1.23456) // 1.23 */
const round2 = value => Math.round(value * 100) / 100;

/**
 * Pure function. The colour family of a clip (an app.css `--clip-*` token suffix).
 *
 * @param {object} project
 * @param {object} clip
 * @returns {"video"|"audio"|"title"|"generator"|"solid"|"adjustment"}
 *
 * @example clipTone({media: {m: {kind: "music"}}}, {kind: "media", mediaId: "m"}) // "audio"
 * @example clipTone({media: {}}, {kind: "title"}) // "title"
 */
export function clipTone(project, clip) {
  if (clip.kind !== "media") return clip.kind;
  const kind = project.media[clip.mediaId]?.kind;
  if (kind === "audio" || kind === "music") return "audio";
  return kind === "generator" ? "generator" : "video";
}

/**
 * Pure function. The clips of one track that intersect [t0, t1], in time order.
 *
 * @param {object[]} clips - The track's clips, sorted by start
 * @param {number} t0
 * @param {number} t1
 * @returns {object[]}
 *
 * @example visibleClips([{start: 0, duration: 1}, {start: 5, duration: 1}], 2, 9).length // 1
 */
export const visibleClips = (clips, t0, t1) => clips.filter(clip => clip.start <= t1 && clipEnd(clip) >= t0);

/**
 * Pure function. Every track's clips, sorted by start, keyed by track id (one pass over the project per change).
 *
 * @param {object} project
 * @returns {Map<string, object[]>}
 *
 * @example clipsByTrack({tracks: [{id: "t"}], clips: {a: {trackId: "t", start: 2}, b: {trackId: "t", start: 1}}}).get("t").map(c => c.start) // [1, 2]
 */
export function clipsByTrack(project) {
  const byTrack = new Map(project.tracks.map(track => [track.id, []]));
  for (const clip of Object.values(project.clips)) byTrack.get(clip.trackId)?.push(clip);
  for (const list of byTrack.values()) list.sort((a, b) => a.start - b.start);
  return byTrack;
}

/**
 * Pure function. The next free track name of a kind: "V3" after V1 and V2.
 *
 * @param {Array<{kind: string, name: string}>} tracks
 * @param {"video"|"audio"} kind
 * @returns {string}
 *
 * @example nextTrackName([{kind: "video", name: "V1"}, {kind: "video", name: "V2"}, {kind: "audio", name: "A1"}], "video") // "V3"
 */
export function nextTrackName(tracks, kind) {
  const letter = kind === "video" ? "V" : "A";
  const taken = new Set(tracks.map(track => track.name));
  let n = tracks.filter(track => track.kind === kind).length + 1;
  while (taken.has(`${letter}${n}`)) n++;
  return `${letter}${n}`;
}
