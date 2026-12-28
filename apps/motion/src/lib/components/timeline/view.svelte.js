// Timeline view state shared by the timeline components and actions.js: horizontal zoom (pixels per second), scroll
// (pixels from 0 s), the lane area's width, the target track for paste and drops, and the live snap line.
import {app} from "../../store.svelte.js";
import {projectDuration} from "../../model/project.js";

const EMPTY_WORLD_SECONDS = 60;  // an empty or short project still shows a minute of timeline to drop clips into
const WORLD_TAIL = 1.25;  // the timeline extends a quarter past the last clip, room to drop and drag past the end

export const view = $state({
  scale: 50,  // pixels per second (the viewport refits on first layout)
  scrollLeft: 0,  // pixels from timeline 0 s to the lane area's left edge
  viewportWidth: 0,  // lane area width in pixels
  trackId: null,  // selected track: paste and keyboard drops land here
  snapLine: null,  // timeline second of the active snap, drawn as a line while dragging
  bladeLine: null,  // {t, trackIds} while the blade tool hovers a clip: where a click would cut, on the rows it would cut
  drop: null,  // while a library drag hovers the lanes: {kind: "clip", trackId, t, duration, tone} | {kind: "clip-target", clipId, label} | {kind: "files"}
  marquee: null,  // {left, top, width, height} in client pixels while a marquee is dragged
  heights: {},  // track id -> row height in pixels, once the user resizes a row (view state, not saved in the project)
  scrubbing: false,  // the ruler or the playhead handle is being dragged (playback follow stays off meanwhile)
  themeVersion: 0,  // bumps when the theme family or mode changes, so canvases re-read their colour tokens
});

/**
 * Pure function. The timeline's world length: the project with a tail (room to drop the next clip after the last one);
 * an empty project shows a minute.
 *
 * @param {number} duration - Project duration in seconds
 * @returns {number}
 *
 * @example worldSeconds(100) // 130
 * @example worldSeconds(10) // 17.5
 * @example worldSeconds(0) // 60
 */
const TAIL_SECONDS = 5;  // free time after the last clip, one still-clip length, so there is always somewhere to drop
export const worldSeconds = duration => duration > 0 ? duration * WORLD_TAIL + TAIL_SECONDS : EMPTY_WORLD_SECONDS;

/** Query. The current world length of the open project. */
export const currentWorld = () => worldSeconds(projectDuration(app.project));

/**
 * Pure function. The scale and scroll that zoom a view by `factor` keeping timeline second `focal` under screen x
 * `focalX`, never zoomed out past the whole world (a scale below that shows nothing more).
 *
 * @param {{scale: number, viewportWidth: number}} state
 * @param {number} factor - > 1 zooms in
 * @param {number} focal - Timeline second that stays put
 * @param {number} focalX - Its screen x in the lane area
 * @param {number} world - World length in seconds
 * @returns {{scale: number, scrollLeft: number}}
 *
 * @example zoomAbout({scale: 10, viewportWidth: 500}, 2, 5, 50, 100) // {scale: 20, scrollLeft: 50}
 */
export function zoomAbout(state, factor, focal, focalX, world) {
  const scale = Math.max(state.viewportWidth / world, state.scale * factor);
  return {scale, scrollLeft: clampScroll(focal * scale - focalX, scale, state.viewportWidth, world)};
}

/**
 * Pure function. A scroll offset kept inside the world.
 *
 * @param {number} scrollLeft
 * @param {number} scale
 * @param {number} viewportWidth
 * @param {number} world
 * @returns {number}
 *
 * @example clampScroll(-20, 10, 500, 100) // 0
 * @example clampScroll(900, 10, 500, 100) // 500
 */
export const clampScroll = (scrollLeft, scale, viewportWidth, world) => Math.max(0, Math.min(scrollLeft, world * scale - viewportWidth));

/** Query. Screen x in the lane area of timeline second t. */
export const timeToX = t => t * view.scale - view.scrollLeft;
/** Query. Timeline second at screen x in the lane area. */
export const xToTime = x => (x + view.scrollLeft) / view.scale;

/** Command. Zooms by factor about the playhead when it is on screen, else about the centre; factor 0 fits the world. */
export function zoomView(factor) {
  const world = currentWorld();
  if (factor === 0) { Object.assign(view, {scale: view.viewportWidth / world, scrollLeft: 0}); return; }
  const playheadX = timeToX(app.time);
  const focalX = playheadX >= 0 && playheadX <= view.viewportWidth ? playheadX : view.viewportWidth / 2;
  Object.assign(view, zoomAbout(view, factor, xToTime(focalX), focalX, world));
}

/** Command. Scrolls so timeline second t is on screen, a page at a time (as an editor follows playback). */
export function revealTime(t) {
  const x = timeToX(t);
  if (x >= 0 && x < view.viewportWidth) return;
  view.scrollLeft = clampScroll(t * view.scale, view.scale, view.viewportWidth, currentWorld());
}
