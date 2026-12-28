// Pointer gestures of the timeline: clip select / move / trim, the blade, marquee selection and ruler scrubbing. Every
// drag recomputes its result from the project as it was when the drag began (a pure operation from model/edit.js),
// shows it with preview() while moving, records it with one commit() on release, and Escape restores the start
// (cancelPreview), so a drag is one undo step.
import {app, preview, commit, cancelPreview, snapshot} from "../../store.svelte.js";
import {seek, refreshPlayback} from "../../player.svelte.js";
import {snapToFrame, clipEnd} from "../../model/project.js";
import {isAnimated, setKey, removeKey, valueAt} from "../../model/anim.js";
import * as edit from "../../model/edit.js";
import {view, xToTime, clampScroll, currentWorld} from "./view.svelte.js";
import {bladeAt} from "../../actions.js";

const DRAG_THRESHOLD = 3;  // px a press must travel before it is a drag: above hand jitter during a click
export const SNAP_PIXELS = 8;  // px: a dragged edge closer than this to a snap target jumps to it (a fifth of a square)
const EDGE_SCROLL_ZONE = 24;  // px from the lane area's ends where a drag scrolls the view
const EDGE_SCROLL_SPEED = 0.5;  // view pixels scrolled per frame per pixel the pointer is inside that zone

let geometry = {laneLeft: () => 0, laneWidth: () => 0, trackAt: () => null, trackRows: () => new Map()};

/**
 * Command. Registers how gestures read the layout (set once by Timeline.svelte).
 *
 * @param {{laneLeft: () => number, laneWidth: () => number, trackAt: (x: number, y: number) => string|null, trackRows: () => Map<string, [number, number]>}} next
 */
export const setGeometry = next => { geometry = next; };

/** Query. Timeline second under a client x. */
export const timeAtClient = clientX => xToTime(clientX - geometry.laneLeft());

/** Query. A time snapped to the nearest target within SNAP_PIXELS when snapping is on. */
function snapped(t, candidates) {
  if (!app.snapping) return {t, snapped: null};
  return edit.snapTime(t, candidates, SNAP_PIXELS / view.scale);
}

/**
 * Command. Ends a drag: records `result` as one undo step, or, when the drag changed nothing (dragged back, or held at
 * a bound), drops the preview so no empty step lands in the undo history. Returns true when it recorded a step.
 *
 * @param {string} label - Undo label
 * @param {object} base - Project when the drag began
 * @param {object} result - Project the drag produced
 * @returns {boolean}
 */
function settle(label, base, result) {
  if (JSON.stringify(result) === JSON.stringify(base)) { cancelPreview(); return false; }
  commit(label, () => result);
  return true;
}

/** Query. The track a clip sits on. */
const trackOf = (project, clip) => project.tracks.find(track => track.id === clip.trackId);
/** Query. Ids among `ids` on unlocked tracks. */
const editable = (project, ids) => ids.filter(id => !trackOf(project, project.clips[id]).locked);

/**
 * Command. Runs a pointer drag from a pointerdown: calls onmove after the pointer travels `threshold` px (and while the
 * view auto-scrolls at the lane edges), onend(event, moved) on release, oncancel on Escape or a cancelled pointer.
 *
 * @param {PointerEvent} event - The pointerdown
 * @param {{onmove?: Function, onend?: Function, oncancel?: Function, threshold?: number, autoscroll?: boolean}} handlers
 */
export function drag(event, {onmove, onend, oncancel, threshold = DRAG_THRESHOLD, autoscroll = true}) {
  event.preventDefault();
  const x0 = event.clientX, y0 = event.clientY;
  let moved = false, last = event, frame = 0;
  const scrollStep = () => {
    frame = requestAnimationFrame(scrollStep);
    if (!moved || !autoscroll) return;
    const left = geometry.laneLeft(), right = left + geometry.laneWidth();
    const push = Math.min(0, last.clientX - left - EDGE_SCROLL_ZONE) + Math.max(0, last.clientX - right + EDGE_SCROLL_ZONE);
    if (!push) return;
    const next = clampScroll(view.scrollLeft + push * EDGE_SCROLL_SPEED, view.scale, view.viewportWidth, currentWorld());
    if (next === view.scrollLeft) return;
    view.scrollLeft = next;
    onmove?.(last);
  };
  const move = e => {
    last = e;
    if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < threshold) return;
    moved = true;
    onmove?.(e);
  };
  const cleanup = () => {
    cancelAnimationFrame(frame);
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    removeEventListener("pointercancel", cancel);
    removeEventListener("keydown", key, true);
  };
  const up = e => { cleanup(); onend?.(e, moved); };
  const cancel = () => { cleanup(); oncancel?.(); };
  const key = e => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();  // a capture listener on window: the app's shortcuts never see this Escape
    cancel();
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", cancel);
  addEventListener("keydown", key, true);
  frame = requestAnimationFrame(scrollStep);
}

/**
 * Command. A press on a clip: selects (Shift / Ctrl add or remove), then moves the selection (body) or trims an edge
 * (head / tail); with the blade tool, splits the clip at the pointer.
 *
 * @param {PointerEvent} event
 * @param {string} clipId
 * @param {"body"|"head"|"tail"} zone
 */
export function pressClip(event, clipId, zone) {
  if (event.button !== 0) return;
  event.stopPropagation();
  const clip = app.project.clips[clipId];
  view.trackId = clip.trackId;
  if (app.tool === "blade") {
    event.preventDefault();
    bladeAt(clipId, bladeTime(event.clientX));
    return;
  }
  const additive = event.shiftKey || event.ctrlKey || event.metaKey;
  const wasSelected = app.selection.includes(clipId);
  if (additive) app.selection = wasSelected ? app.selection.filter(id => id !== clipId) : [...app.selection, clipId];
  else if (!wasSelected) app.selection = [clipId];
  if (trackOf(app.project, clip).locked || (additive && wasSelected)) return;
  if (zone === "body") beginMove(event, clipId, additive);
  else beginTrim(event, clipId, zone);
}

/** Query. The blade's cut time under a client x: on a frame, snapped to targets when snapping is on. */
export function bladeTime(clientX) {
  const t = snapToFrame(timeAtClient(clientX), app.project.fps);
  return snapped(t, edit.snapCandidates(app.project, [], app.time)).t;
}

/** Command. Drags the selection (with linked partners) in time and across tracks of the pressed clip's kind. */
function beginMove(event, clipId, additive) {
  const base = snapshot(app.project);
  const ids = editable(base, edit.withLinked(base, app.selection));
  const primary = base.clips[clipId];
  const kind = trackOf(base, primary).kind;
  const kindTracks = edit.tracksOfKind(base, kind);
  const startIndex = kindTracks.findIndex(track => track.id === primary.trackId);
  const candidates = edit.snapCandidates(base, ids, app.time);
  const grabbed = timeAtClient(event.clientX);
  let trackDelta = 0, result = base;
  drag(event, {
    onmove(e) {
      // whole frames from where it was (not onto the frame grid: a clip placed between frames keeps its offset, and a
      // purely vertical drag keeps its time)
      let dt = snapToFrame(timeAtClient(e.clientX) - grabbed, base.fps);
      let line = null;
      if (app.snapping) {
        const snap = edit.snapRange(primary.start + dt, clipEnd(primary) + dt, candidates, SNAP_PIXELS / view.scale);
        dt += snap.shift;
        line = snap.snapped;
      }
      const overIndex = kindTracks.findIndex(track => track.id === geometry.trackAt(e.clientX, e.clientY));
      if (overIndex >= 0 && !kindTracks[overIndex].locked) trackDelta = overIndex - startIndex;
      view.snapLine = line;
      result = edit.moveClips(base, ids, dt, trackDelta, kind);
      preview(() => result);
    },
    onend(e, moved) {
      view.snapLine = null;
      if (!moved) { if (!additive) app.selection = [clipId]; return; }
      if (settle(ids.length > 1 ? "Move clips" : "Move clip", base, result)) refreshPlayback();
    },
    oncancel() { view.snapLine = null; cancelPreview(); },
  });
}

/** Command. Drags one edge of a clip (and of linked partners sharing that edge), within its source and its neighbours. */
function beginTrim(event, clipId, edge) {
  const base = snapshot(app.project);
  const primary = base.clips[clipId];
  const edgeOf = clip => edge === "head" ? clip.start : clipEnd(clip);
  const group = editable(base, edit.withLinked(base, [clipId])).filter(id => Math.abs(edgeOf(base.clips[id]) - edgeOf(primary)) < 1e-6);
  const candidates = edit.snapCandidates(base, group, app.time);
  const minDuration = 1 / base.fps;
  let result = base;
  drag(event, {
    autoscroll: true,
    onmove(e) {
      const snap = snapped(snapToFrame(timeAtClient(e.clientX), base.fps), candidates);
      const delta = snap.t - edgeOf(primary);
      view.snapLine = snap.snapped;
      result = base;
      for (const id of group) {
        const clip = base.clips[id];
        const [before, after] = edit.gapAround(base, clip);
        result = edge === "head"
          ? edit.trimStart(result, id, Math.max(before, clip.start + delta), minDuration)
          : edit.trimEnd(result, id, Math.min(after, clipEnd(clip) + delta), minDuration);
      }
      preview(() => result);
    },
    onend(e, moved) {
      view.snapLine = null;
      if (!moved) return;
      if (settle("Trim", base, result)) refreshPlayback();
    },
    oncancel() { view.snapLine = null; cancelPreview(); },
  });
}

/**
 * Command. A press on empty lane space: selects that track, then drags a marquee that selects every clip it touches
 * (Shift / Ctrl add to the selection). A click without a drag clears the selection.
 *
 * @param {PointerEvent} event
 * @param {string|null} trackId - Track under the press (null below the last track)
 */
export function pressEmpty(event, trackId) {
  if (event.button !== 0) return;
  if (trackId) view.trackId = trackId;
  if (app.tool === "blade") return;
  const additive = event.shiftKey || event.ctrlKey || event.metaKey;
  const before = additive ? [...app.selection] : [];
  const rows = geometry.trackRows();
  const x0 = event.clientX, y0 = event.clientY, scroll0 = view.scrollLeft;
  drag(event, {
    onmove(e) {
      const left = geometry.laneLeft();
      const startX = x0 - (view.scrollLeft - scroll0);  // the marquee's anchor stays on its timeline second while the view scrolls
      const [cx0, cx1] = [Math.max(left, Math.min(startX, e.clientX)), Math.max(startX, e.clientX)];
      const [cy0, cy1] = [Math.min(y0, e.clientY), Math.max(y0, e.clientY)];
      view.marquee = {left: cx0, top: cy0, width: cx1 - cx0, height: cy1 - cy0};
      const [t0, t1] = [timeAtClient(cx0), timeAtClient(cx1)];
      const tracks = [...rows].filter(([, [top, bottom]]) => top < cy1 && bottom > cy0).map(([id]) => id);
      const hit = Object.values(app.project.clips).filter(clip => tracks.includes(clip.trackId) && clip.start < t1 && clipEnd(clip) > t0).map(clip => clip.id);
      app.selection = [...new Set([...before, ...hit])];
    },
    onend(e, moved) {
      view.marquee = null;
      if (!moved) app.selection = before;
    },
    oncancel() { view.marquee = null; app.selection = before; },
  });
}

/**
 * Command. Scrubs the playhead from a press on the ruler (snapping to edit points, markers and keyframes when on).
 *
 * @param {PointerEvent} event
 */
export function pressRuler(event) {
  if (event.button !== 0) return;
  const candidates = edit.snapCandidates(app.project, [], -1).filter(t => t >= 0);
  const scrub = e => {
    const snap = snapped(Math.max(0, timeAtClient(e.clientX)), candidates);
    view.snapLine = snap.snapped;
    seek(snap.t);
  };
  const finish = () => { view.snapLine = null; view.scrubbing = false; };
  view.scrubbing = true;
  scrub(event);
  drag(event, {threshold: 0, onmove: scrub, onend: finish, oncancel: finish});
}

/**
 * Command. Drags a marker along the ruler (one undo step); a click without a drag moves the playhead to it.
 *
 * @param {PointerEvent} event
 * @param {string} markerId
 */
export function pressMarker(event, markerId) {
  if (event.button !== 0) return;
  event.stopPropagation();
  const base = snapshot(app.project);
  const index = base.markers.findIndex(marker => marker.id === markerId);
  const candidates = edit.snapCandidates(base, [], app.time).filter(t => Math.abs(t - base.markers[index].t) > 1e-9);
  let result = base;
  drag(event, {
    onmove(e) {
      const snap = snapped(Math.max(0, snapToFrame(timeAtClient(e.clientX), base.fps)), candidates);
      view.snapLine = snap.snapped;
      result = {...base, markers: base.markers.map((marker, i) => i === index ? {...marker, t: snap.t} : marker)};
      preview(() => result);
    },
    onend(e, moved) {
      view.snapLine = null;
      if (moved) settle("Move marker", base, result);
      else seek(base.markers[index].t);
    },
    oncancel() { view.snapLine = null; cancelPreview(); },
  });
}

/**
 * Command. Drags the end of a clip's head transition: its duration follows the pointer, from one frame to the clip's
 * length (one undo step).
 *
 * @param {PointerEvent} event
 * @param {string} clipId
 */
export function pressTransitionEdge(event, clipId) {
  if (event.button !== 0) return;
  event.stopPropagation();
  const base = snapshot(app.project);
  const clip = base.clips[clipId];
  if (trackOf(base, clip).locked) return;
  const frame = 1 / base.fps;
  let result = base;
  drag(event, {
    onmove(e) {
      const end = snapToFrame(timeAtClient(e.clientX), base.fps);
      const duration = Math.min(clip.duration, Math.max(frame, end - clip.start));
      result = edit.putClips(base, [{...clip, transition: {...clip.transition, duration}}]);
      preview(() => result);
    },
    onend(e, moved) { if (moved) settle("Transition duration", base, result); },
    oncancel: cancelPreview,
  });
}

/**
 * Command. Drags an audio fade handle: the fade-in (or fade-out) length follows the pointer, from none to the part of
 * the clip the other fade leaves (one undo step).
 *
 * @param {PointerEvent} event
 * @param {string} clipId
 * @param {"fadeIn"|"fadeOut"} side
 */
export function pressFade(event, clipId, side) {
  if (event.button !== 0) return;
  event.stopPropagation();
  const base = snapshot(app.project);
  const clip = base.clips[clipId];
  if (trackOf(base, clip).locked) return;
  const other = side === "fadeIn" ? clip.fadeOut : clip.fadeIn;
  const grabbed = timeAtClient(event.clientX), length0 = clip[side] ?? 0;
  let result = base;
  drag(event, {
    onmove(e) {
      // follows the pointer's travel (not its position: the handle sits beside the fade point, inside the clip)
      const travel = timeAtClient(e.clientX) - grabbed;
      const length = snapToFrame(length0 + (side === "fadeIn" ? travel : -travel), base.fps);
      result = edit.putClips(base, [{...clip, [side]: Math.max(0, Math.min(clip.duration - other, length))}]);
      preview(() => result);
    },
    onend(e, moved) { if (moved && settle(side === "fadeIn" ? "Fade in" : "Fade out", base, result)) refreshPlayback(); },
    oncancel: cancelPreview,
  });
}

/**
 * Pure function. The volume with one key moved to (u, gain), kept between its neighbours' times so the keys keep their
 * order (as every editor's envelope does).
 *
 * @param {{keys: Array}} volume
 * @param {number} index - Key to move
 * @param {number} u - Requested time (s from the clip start)
 * @param {number} gain
 * @returns {{keys: Array}}
 *
 * @example moveKey({keys: [{t: 0, v: 1, ease: "linear"}, {t: 2, v: 1, ease: "linear"}, {t: 4, v: 1, ease: "linear"}]}, 1, 9, 0.5).keys[1] // {t: 4, v: 0.5, ease: "linear"}
 */
export function moveKey(volume, index, u, gain) {
  const keys = volume.keys;
  const low = keys[index - 1]?.t ?? -Infinity, high = keys[index + 1]?.t ?? Infinity;
  return {keys: keys.map((key, i) => i === index ? {...key, t: Math.max(low, Math.min(high, u)), v: gain} : key)};
}

/**
 * Command. A double-click on a clip's volume envelope line: adds a key there (one undo step). A single press on the line
 * is a press on the clip (select, move): the line sits at mid-height at unity, where clips are grabbed, so a press must
 * not edit the envelope.
 *
 * @param {MouseEvent} event
 * @param {string} clipId
 */
export function addVolumeKey(event, clipId) {
  if (event.button !== 0) return;
  event.stopPropagation();
  const base = snapshot(app.project);
  const clip = base.clips[clipId];
  if (trackOf(base, clip).locked) return;
  const u = Math.max(0, Math.min(clip.duration, snapToFrame(timeAtClient(event.clientX), base.fps) - clip.start));
  const volume = setKey(isAnimated(clip.volume) ? clip.volume : {keys: [{t: 0, v: clip.volume, ease: "linear"}]}, u, valueAt(clip.volume, u), "linear");
  commit("Add volume key", () => edit.putClips(base, [{...clip, volume}]));
  refreshPlayback();
}

/**
 * Command. A press on a volume key: Alt-click deletes it; a drag moves its time (between its neighbours) and gain.
 *
 * @param {PointerEvent} event
 * @param {string} clipId
 * @param {number} index - Key index in clip.volume.keys
 * @param {(clientY: number) => number} gainAt - Gain under a client y
 */
export function pressVolumeKey(event, clipId, index, gainAt) {
  if (event.button !== 0) return;
  event.stopPropagation();
  const clip = app.project.clips[clipId];
  if (trackOf(app.project, clip).locked) return;
  if (event.altKey) { deleteVolumeKey(clipId, index); return; }
  const base = snapshot(app.project);
  const volume = base.clips[clipId].volume;
  let result = base;
  drag(event, {
    onmove(e) {
      const u = Math.max(0, Math.min(clip.duration, snapToFrame(timeAtClient(e.clientX), base.fps) - clip.start));
      result = edit.putClips(base, [{...base.clips[clipId], volume: moveKey(volume, index, u, gainAt(e.clientY))}]);
      preview(() => result);
    },
    onend(e, moved) { if (moved && settle("Move volume key", base, result)) refreshPlayback(); },
    oncancel: cancelPreview,
  });
}

/**
 * Command. Deletes one volume key (a track left with one key keeps that key's gain as a static volume).
 *
 * @param {string} clipId
 * @param {number} index
 */
export function deleteVolumeKey(clipId, index) {
  commit("Delete volume key", project => {
    const clip = project.clips[clipId];
    const next = removeKey(clip.volume, clip.volume.keys[index].t);
    clip.volume = isAnimated(next) && next.keys.length === 1 ? next.keys[0].v : next;
  });
  refreshPlayback();
}

/**
 * Command. Drags a track row's bottom line to resize the row (view state only: no undo step). A row is never shorter
 * than `minimum`: its header bar needs one square.
 *
 * @param {PointerEvent} event
 * @param {string} trackId
 * @param {number} height - Row height when the drag starts
 * @param {number} minimum
 */
export function pressRowResize(event, trackId, height, minimum) {
  if (event.button !== 0) return;
  event.stopPropagation();
  const y0 = event.clientY;
  drag(event, {
    threshold: 0, autoscroll: false,
    onmove(e) { view.heights = {...view.heights, [trackId]: Math.max(minimum, Math.round(height + e.clientY - y0))}; },
    oncancel() { view.heights = {...view.heights, [trackId]: height}; },
  });
}
