// Pure timeline edit operations. Every function takes a project (model/project.js) and returns a new project, sharing
// the untouched parts (clips are replaced, never mutated), so a drag can recompute its result from the drag-start
// project on every pointer move and the store can keep the old object for undo. Times are seconds.
//
// The overwrite rule (like an NLE overwrite edit): a clip placed, moved or pasted onto a track wins. Every other clip of
// that track it covers is removed (fully covered), trimmed (one end covered) or split around it (covered in the middle).
import {uid, clipEnd} from "./project.js";
import {isAnimated, retime} from "./anim.js";

const TIME_EPSILON = 1e-6;  // seconds treated as equal: far below a frame at any rate, above float error of sums of frame times

/**
 * Pure function. True if a clip's source has no end (images, generators, titles, solids, adjustment layers), so it can be
 * trimmed out to any length.
 *
 * @param {object} project
 * @param {object} clip
 * @returns {boolean}
 *
 * @example isEndless({media: {m: {duration: 4}}}, {kind: "media", mediaId: "m"}) // false
 * @example isEndless({media: {}}, {kind: "title"}) // true
 */
export function isEndless(project, clip) {
  if (clip.kind !== "media") return true;
  const media = project.media[clip.mediaId];
  return !media || media.duration == null;
}

/**
 * Pure function. Applies `fn` to every animatable value of a clip (transform, opacity, volume, pan, effect params).
 *
 * @param {object} clip
 * @param {(value: *) => *} fn
 * @returns {object} New clip
 *
 * @example mapAnimated({transform: {x: 1}, opacity: 2, volume: 1, pan: 0, effects: []}, v => v * 10).opacity // 20
 */
export function mapAnimated(clip, fn) {
  return {
    ...clip,
    transform: Object.fromEntries(Object.entries(clip.transform ?? {}).map(([key, value]) => [key, fn(value)])),
    opacity: fn(clip.opacity), volume: fn(clip.volume), pan: fn(clip.pan),
    effects: (clip.effects ?? []).map(effect => ({...effect, params: Object.fromEntries(Object.entries(effect.params).map(([key, value]) => [key, fn(value)]))})),
  };
}

/**
 * Pure function. Every keyframe time of a clip (seconds from its start), sorted and unique.
 *
 * @param {object} clip
 * @param {{skipVolume?: boolean}} [options] - skipVolume: leave out the volume envelope (drawn as a line instead)
 * @returns {number[]}
 *
 * @example keyTimes({transform: {x: {keys: [{t: 1}, {t: 0}]}}, opacity: {keys: [{t: 1}]}, volume: 1, pan: 0, effects: []}) // [0, 1]
 */
export function keyTimes(clip, {skipVolume = false} = {}) {
  const times = new Set();
  mapAnimated(skipVolume ? {...clip, volume: 1} : clip, value => {
    if (isAnimated(value)) for (const key of value.keys) times.add(key.t);
    return value;
  });
  return [...times].sort((a, b) => a - b);
}

/**
 * Pure function. A project with some clips replaced or added (keyed by id).
 *
 * @param {object} project
 * @param {object[]} clips
 * @returns {object}
 *
 * @example putClips({clips: {a: {id: "a", start: 0}}}, [{id: "a", start: 2}]).clips.a.start // 2
 */
export const putClips = (project, clips) => ({...project, clips: {...project.clips, ...Object.fromEntries(clips.map(clip => [clip.id, clip]))}});

/**
 * Pure function. A project without some clips.
 *
 * @param {object} project
 * @param {string[]} ids
 * @returns {object}
 *
 * @example Object.keys(deleteClips({clips: {a: {}, b: {}}}, ["a"]).clips) // ["b"]
 */
export function deleteClips(project, ids) {
  const gone = new Set(ids);
  return {...project, clips: Object.fromEntries(Object.entries(project.clips).filter(([id]) => !gone.has(id)))};
}

/**
 * Pure function. The clip with its head moved to timeline second `start` (its end stays): `in` follows, keyframes keep
 * their timeline positions, and the transition and fade-in shrink to fit. No bounds checks (see trimStart).
 *
 * @param {object} clip
 * @param {number} start
 * @returns {object}
 *
 * @example cutHead({start: 0, duration: 4, in: 1, speed: 1, transform: {}, opacity: 1, volume: 1, pan: 0, effects: [], transition: null, fadeIn: 0, fadeOut: 0}, 1).in // 2
 */
export function cutHead(clip, start) {
  const shift = start - clip.start;
  const duration = clipEnd(clip) - start;
  const moved = mapAnimated(clip, value => retime(value, -shift));
  return {
    ...moved, start, duration, in: clip.in + shift * clip.speed,
    transition: clip.transition && clip.transition.duration <= duration ? clip.transition : clip.transition && {...clip.transition, duration},
    fadeIn: Math.min(clip.fadeIn ?? 0, duration), fadeOut: Math.min(clip.fadeOut ?? 0, duration),
  };
}

/**
 * Pure function. The clip with its tail moved to timeline second `end` (its head stays). No bounds checks (see trimEnd).
 *
 * @param {object} clip
 * @param {number} end
 * @returns {object}
 *
 * @example cutTail({start: 1, duration: 4, transition: null, fadeIn: 0, fadeOut: 2}, 2).duration // 1
 */
export function cutTail(clip, end) {
  const duration = end - clip.start;
  return {
    ...clip, duration,
    transition: clip.transition && clip.transition.duration > duration ? {...clip.transition, duration} : clip.transition,
    fadeIn: Math.min(clip.fadeIn ?? 0, duration), fadeOut: Math.min(clip.fadeOut ?? 0, duration),
  };
}

/**
 * Pure function. The legal range of a clip's head: from the source's first frame (or 0 s on the timeline, or any time
 * for an endless source) up to `minDuration` before its end.
 *
 * @param {object} project
 * @param {object} clip
 * @param {number} minDuration - Shortest clip (one frame: a clip of no length shows nothing and cannot be grabbed)
 * @returns {[number, number]}
 *
 * @example headRange({media: {m: {duration: 10}}}, {kind: "media", mediaId: "m", start: 5, duration: 2, in: 3, speed: 1}, 0.1) // [2, 6.9]
 */
export function headRange(project, clip, minDuration) {
  const sourceLimit = isEndless(project, clip) ? -Infinity : clip.start - clip.in / clip.speed;
  return [Math.max(0, sourceLimit), clipEnd(clip) - minDuration];
}

/**
 * Pure function. The legal range of a clip's tail: from `minDuration` after its head to the source's last frame.
 *
 * @param {object} project
 * @param {object} clip
 * @param {number} minDuration
 * @returns {[number, number]}
 *
 * @example tailRange({media: {m: {duration: 10}}}, {kind: "media", mediaId: "m", start: 5, duration: 2, in: 3, speed: 1}, 0.1) // [5.1, 12]
 */
export function tailRange(project, clip, minDuration) {
  const media = project.media[clip.mediaId];
  const sourceLimit = isEndless(project, clip) ? Infinity : clip.start + (media.duration - clip.in) / clip.speed;
  return [clip.start + minDuration, sourceLimit];
}

const clampTo = (value, [low, high]) => Math.min(high, Math.max(low, value));

/**
 * Pure function. Trims a clip's head to timeline second `start`, within the source and at least `minDuration` long.
 *
 * @param {object} project
 * @param {string} clipId
 * @param {number} start
 * @param {number} minDuration - Shortest clip, normally one frame
 * @returns {object} Project
 *
 * @example trimStart(project, "clip-1", 2.5, 1 / 30).clips["clip-1"].start // 2.5 (if the source reaches back that far)
 */
export function trimStart(project, clipId, start, minDuration) {
  const clip = project.clips[clipId];
  return putClips(project, [cutHead(clip, clampTo(start, headRange(project, clip, minDuration)))]);
}

/**
 * Pure function. Trims a clip's tail to timeline second `end`, within the source and at least `minDuration` long.
 *
 * @param {object} project
 * @param {string} clipId
 * @param {number} end
 * @param {number} minDuration
 * @returns {object} Project
 *
 * @example trimEnd(project, "clip-1", 8, 1 / 30).clips["clip-1"].duration // 8 - start (an image can grow without end)
 */
export function trimEnd(project, clipId, end, minDuration) {
  const clip = project.clips[clipId];
  return putClips(project, [cutTail(clip, clampTo(end, tailRange(project, clip, minDuration)))]);
}

/**
 * Near-pure function (new ids). Splits a clip at timeline second t into two clips; the right half gets a new id, starts
 * with no transition and no fade-in, and its keyframes keep their timeline positions. Does nothing if t is not inside.
 *
 * @param {object} project
 * @param {string} clipId
 * @param {number} t
 * @param {string} [rightId] - Id of the new right half
 * @returns {object} Project
 *
 * @example
 * // clip a: start 0, duration 4
 * const next = splitClip(project, "a", 1.5, "b");
 * [next.clips.a.duration, next.clips.b.start, next.clips.b.duration] // [1.5, 1.5, 2.5]
 */
export function splitClip(project, clipId, t, rightId = uid("clip")) {
  const clip = project.clips[clipId];
  if (!(t > clip.start + TIME_EPSILON && t < clipEnd(clip) - TIME_EPSILON)) return project;
  const left = {...cutTail(clip, t), fadeOut: 0};
  const right = {...cutHead(clip, t), id: rightId, transition: null, fadeIn: 0};
  return putClips(project, [left, right]);
}

/**
 * Pure function. True if two time ranges [a0, a1) and [b0, b1) share more than float error.
 *
 * @example overlaps(0, 2, 1, 3) // true
 * @example overlaps(0, 2, 2, 3) // false
 */
export const overlaps = (a0, a1, b0, b1) => a0 < b1 - TIME_EPSILON && b0 < a1 - TIME_EPSILON;

/**
 * Near-pure function (new ids for split clips). Applies the overwrite rule: the clips `ids` win over every other clip
 * they cover on their tracks (removed, trimmed, or split around the winner).
 *
 * @param {object} project
 * @param {string[]} ids - The placed clips
 * @returns {object} Project
 *
 * @example
 * // a: 0..4 on V1; b: 1..2 placed on V1
 * const next = overwrite(project, ["b"]);
 * // a is split into 0..1 and 2..4 around b
 */
export function overwrite(project, ids) {
  const winners = new Set(ids);
  let next = project;
  for (const id of ids) {
    const top = next.clips[id];
    const covered = Object.values(next.clips).filter(clip => !winners.has(clip.id) && clip.trackId === top.trackId && overlaps(clip.start, clipEnd(clip), top.start, clipEnd(top)));
    for (const clip of covered) {
      const headCovered = top.start <= clip.start + TIME_EPSILON, tailCovered = clipEnd(top) >= clipEnd(clip) - TIME_EPSILON;
      if (headCovered && tailCovered) next = deleteClips(next, [clip.id]);
      else if (headCovered) next = putClips(next, [cutHead(clip, clipEnd(top))]);
      else if (tailCovered) next = putClips(next, [cutTail(clip, top.start)]);
      else {
        const rightId = uid("clip");
        next = splitClip(next, clip.id, clipEnd(top), rightId);
        next = putClips(next, [cutTail(next.clips[clip.id], top.start)]);
      }
    }
  }
  return next;
}

/**
 * Pure function. The tracks of one kind, in display order.
 *
 * @param {object} project
 * @param {"video"|"audio"} kind
 * @returns {object[]}
 *
 * @example tracksOfKind({tracks: [{kind: "video"}, {kind: "audio", name: "A1"}]}, "audio")[0].name // "A1"
 */
export const tracksOfKind = (project, kind) => project.tracks.filter(track => track.kind === kind);

/**
 * Pure function. The track `delta` places away from a track among the tracks of its kind, or undefined past the ends.
 *
 * @param {object} project
 * @param {string} trackId
 * @param {number} delta - Positive moves down the list
 * @returns {object|undefined}
 *
 * @example shiftedTrack({tracks: [{id: "v2", kind: "video"}, {id: "v1", kind: "video"}]}, "v2", 1).id // "v1"
 */
export function shiftedTrack(project, trackId, delta) {
  const kind = project.tracks.find(track => track.id === trackId).kind;
  const list = tracksOfKind(project, kind);
  return list[list.findIndex(track => track.id === trackId) + delta];
}

/**
 * Pure function. Bounds a requested move so no clip lands before 0 s or off the tracks of its kind.
 *
 * @param {object} project
 * @param {string[]} ids
 * @param {number} dt - Requested time shift (seconds)
 * @param {number} trackDelta - Requested track shift (applies to clips of kind `deltaKind`)
 * @param {"video"|"audio"|null} deltaKind
 * @returns {{dt: number, trackDelta: number}}
 *
 * @example clampMove({tracks: [{id: "v", kind: "video"}], clips: {a: {trackId: "v", start: 1}}}, ["a"], -3, 1, "video") // {dt: -1, trackDelta: 0}
 */
export function clampMove(project, ids, dt, trackDelta, deltaKind) {
  const clips = ids.map(id => project.clips[id]);
  const earliest = Math.min(...clips.map(clip => clip.start));
  let delta = trackDelta;
  for (const clip of clips) {
    const kind = project.tracks.find(track => track.id === clip.trackId).kind;
    if (kind !== deltaKind) continue;
    const list = tracksOfKind(project, kind), index = list.findIndex(track => track.id === clip.trackId);
    delta = Math.max(-index, Math.min(list.length - 1 - index, delta));
  }
  return {dt: Math.max(dt, -earliest), trackDelta: delta};
}

/**
 * Near-pure function (overwrite may split clips). Moves clips by dt seconds and trackDelta tracks (only clips on tracks
 * of `deltaKind` change track: a linked audio clip follows a video clip in time, not across video tracks), bounded by
 * clampMove, then overwrites what they land on.
 *
 * @param {object} project
 * @param {string[]} ids
 * @param {number} dt
 * @param {number} [trackDelta]
 * @param {"video"|"audio"|null} [deltaKind]
 * @returns {object} Project
 *
 * @example moveClips(project, ["a"], 2).clips.a.start // a.start + 2
 */
export function moveClips(project, ids, dt, trackDelta = 0, deltaKind = null) {
  if (!ids.length) return project;
  const bounded = clampMove(project, ids, dt, trackDelta, deltaKind);
  const moved = ids.map(id => {
    const clip = project.clips[id];
    const kind = project.tracks.find(track => track.id === clip.trackId).kind;
    const trackId = kind === deltaKind && bounded.trackDelta ? shiftedTrack(project, clip.trackId, bounded.trackDelta).id : clip.trackId;
    return {...clip, start: clip.start + bounded.dt, trackId};
  });
  return overwrite(putClips(project, moved), ids);
}

/**
 * Pure function. Deletes clips and closes each gap on its track: every later clip of that track moves left by the
 * deleted clip's duration.
 *
 * @param {object} project
 * @param {string[]} ids
 * @returns {object} Project
 *
 * @example
 * // V1: a 0..2, b 2..5, c 5..6
 * const next = rippleDelete(project, ["b"]);
 * next.clips.c.start // 2
 */
export function rippleDelete(project, ids) {
  const gone = ids.map(id => project.clips[id]).sort((a, b) => b.start - a.start);  // latest first, so earlier gaps see final positions
  let next = deleteClips(project, ids);
  for (const removed of gone) {
    const later = Object.values(next.clips).filter(clip => clip.trackId === removed.trackId && clip.start >= clipEnd(removed) - TIME_EPSILON);
    next = putClips(next, later.map(clip => ({...clip, start: clip.start - removed.duration})));
  }
  return next;
}

/**
 * Pure function. The ids of clips plus every clip linked to one of them (same linkId).
 *
 * @param {object} project
 * @param {string[]} ids
 * @returns {string[]}
 *
 * @example withLinked({clips: {a: {id: "a", linkId: "L"}, b: {id: "b", linkId: "L"}, c: {id: "c", linkId: null}}}, ["a"]) // ["a", "b"]
 */
export function withLinked(project, ids) {
  const links = new Set(ids.map(id => project.clips[id]?.linkId).filter(Boolean));
  const result = new Set(ids.filter(id => project.clips[id]));
  for (const clip of Object.values(project.clips)) if (clip.linkId && links.has(clip.linkId)) result.add(clip.id);
  return [...result];
}

/**
 * Pure function. Every edit point of the project: 0, each clip start and end, sorted and unique.
 *
 * @param {object} project
 * @returns {number[]}
 *
 * @example editPoints({clips: {a: {start: 1, duration: 2}, b: {start: 3, duration: 1}}}) // [0, 1, 3, 4]
 */
export function editPoints(project) {
  const points = [0];
  for (const clip of Object.values(project.clips)) points.push(clip.start, clipEnd(clip));
  return uniqueSorted(points);
}

/**
 * Pure function. Sorted numbers with near-duplicates (within float error) merged.
 *
 * @param {number[]} values
 * @returns {number[]}
 *
 * @example uniqueSorted([3, 1, 1.0000000001, 2]) // [1, 2, 3]
 */
export function uniqueSorted(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.filter((value, i) => i === 0 || value - sorted[i - 1] > TIME_EPSILON);
}

/**
 * Pure function. The nearest point strictly before (direction -1) or after (direction 1) time t, or undefined.
 *
 * @param {number[]} points - Sorted
 * @param {number} t
 * @param {-1|1} direction
 * @returns {number|undefined}
 *
 * @example nextPoint([0, 1, 3, 4], 1, 1) // 3
 * @example nextPoint([0, 1, 3, 4], 1, -1) // 0
 */
export function nextPoint(points, t, direction) {
  if (direction > 0) return points.find(point => point > t + TIME_EPSILON);
  return points.findLast(point => point < t - TIME_EPSILON);
}

/**
 * Pure function. Snaps t to the nearest candidate within threshold (same unit as t), else leaves it.
 *
 * @param {number} t
 * @param {number[]} candidates
 * @param {number} threshold - Largest distance that snaps
 * @returns {{t: number, snapped: number|null}} snapped: the candidate used, or null
 *
 * @example snapTime(2.04, [0, 2, 5], 0.1) // {t: 2, snapped: 2}
 * @example snapTime(3, [0, 2, 5], 0.1) // {t: 3, snapped: null}
 */
export function snapTime(t, candidates, threshold) {
  let best = null, bestDistance = threshold;
  for (const candidate of candidates) {
    const distance = Math.abs(candidate - t);
    if (distance <= bestDistance) { best = candidate; bestDistance = distance; }
  }
  return best === null ? {t, snapped: null} : {t: best, snapped: best};
}

/**
 * Pure function. Snaps a moving range [t0, t1] by whichever end lands nearest a candidate (a moved clip snaps by its
 * head or its tail).
 *
 * @param {number} t0
 * @param {number} t1
 * @param {number[]} candidates
 * @param {number} threshold
 * @returns {{shift: number, snapped: number|null}} shift: seconds to add to both ends
 *
 * @example snapRange(1.95, 3.95, [0, 4], 0.1) // {shift: 0.05…, snapped: 4}
 */
export function snapRange(t0, t1, candidates, threshold) {
  const head = snapTime(t0, candidates, threshold), tail = snapTime(t1, candidates, threshold);
  const headDistance = head.snapped === null ? Infinity : Math.abs(head.t - t0);
  const tailDistance = tail.snapped === null ? Infinity : Math.abs(tail.t - t1);
  if (headDistance === Infinity && tailDistance === Infinity) return {shift: 0, snapped: null};
  return headDistance <= tailDistance ? {shift: head.t - t0, snapped: head.snapped} : {shift: tail.t - t1, snapped: tail.snapped};
}

/**
 * Pure function. Snap targets: the playhead, markers, and every clip edge and keyframe on all tracks except the clips
 * being dragged.
 *
 * @param {object} project
 * @param {string[]} excludeIds - Clips being dragged
 * @param {number} playhead
 * @returns {number[]}
 *
 * @example snapCandidates({clips: {a: {id: "a", start: 1, duration: 2, transform: {}, effects: []}}, markers: [{t: 9}]}, [], 0) // [0, 9, 1, 3]
 */
export function snapCandidates(project, excludeIds, playhead) {
  const excluded = new Set(excludeIds);
  const candidates = [playhead, ...(project.markers ?? []).map(marker => marker.t)];
  for (const clip of Object.values(project.clips)) {
    if (excluded.has(clip.id)) continue;
    candidates.push(clip.start, clipEnd(clip));
    for (const t of keyTimes(clip)) candidates.push(clip.start + t);
  }
  return candidates;
}

/**
 * Near-pure function (new ids). Copies clips for the clipboard placed so the earliest starts at `t` and the topmost
 * lands on `trackId` (others keep their track offsets among tracks of their kind; clips with no such track are dropped).
 * Linked groups get fresh link ids. Then overwrites what they land on.
 *
 * @param {object} project
 * @param {object[]} clips - Clipboard clips (any ids)
 * @param {number} t
 * @param {string|null} trackId - Target for the topmost clip of its kind; null keeps the original tracks
 * @returns {{project: object, ids: string[]}}
 *
 * @example pasteClips(project, [clipA], 10, "track-v1").project.clips // gains a copy of clipA starting at 10 on track-v1
 */
export function pasteClips(project, clips, t, trackId) {
  if (!clips.length) return {project, ids: []};
  const earliest = Math.min(...clips.map(clip => clip.start));
  const target = project.tracks.find(track => track.id === trackId);
  const indexIn = clip => {
    const track = project.tracks.find(entry => entry.id === clip.trackId);
    return track ? tracksOfKind(project, track.kind).indexOf(track) : -1;
  };
  const sameKind = target ? clips.filter(clip => project.tracks.find(track => track.id === clip.trackId)?.kind === target.kind) : [];
  const offset = target && sameKind.length ? tracksOfKind(project, target.kind).indexOf(target) - Math.min(...sameKind.map(indexIn)) : 0;
  const links = new Map();
  const placed = [];
  for (const clip of clips) {
    const track = project.tracks.find(entry => entry.id === clip.trackId);
    if (!track) continue;
    const moved = target?.kind === track.kind ? tracksOfKind(project, track.kind)[indexIn(clip) + offset] : track;
    if (!moved) continue;
    if (clip.linkId && !links.has(clip.linkId)) links.set(clip.linkId, uid("link"));
    placed.push({...structuredClone(clip), id: uid("clip"), trackId: moved.id, start: clip.start - earliest + t, linkId: clip.linkId ? links.get(clip.linkId) : null});
  }
  const ids = placed.map(clip => clip.id);
  return {project: overwrite(putClips(project, placed), ids), ids};
}

/**
 * Near-pure function (overwrite may split clips). Adds new clips and overwrites what they land on.
 *
 * @param {object} project
 * @param {object[]} clips
 * @returns {object} Project
 *
 * @example Object.keys(insertClips(newProject(), [newClip({trackId, kind: "solid", start: 0, duration: 2})]).clips).length // 1
 */
export const insertClips = (project, clips) => overwrite(putClips(project, clips), clips.map(clip => clip.id));

/**
 * Pure function. The time range a set of clips spans.
 *
 * @param {object[]} clips
 * @returns {[number, number]}
 *
 * @example clipsSpan([{start: 2, duration: 1}, {start: 0, duration: 1}]) // [0, 3]
 */
export const clipsSpan = clips => [Math.min(...clips.map(clip => clip.start)), Math.max(...clips.map(clipEnd))];

/**
 * Pure function. The free time around a clip on its track: the end of the clip before it (or 0) and the start of the
 * clip after it (or Infinity). A trim stops there instead of running over a neighbour.
 *
 * @param {object} project
 * @param {object} clip
 * @returns {[number, number]}
 *
 * @example gapAround({clips: {a: {id: "a", trackId: "t", start: 0, duration: 2}, b: {id: "b", trackId: "t", start: 3, duration: 1}, c: {id: "c", trackId: "t", start: 6, duration: 1}}}, {id: "b", trackId: "t", start: 3, duration: 1}) // [2, 6]
 */
export function gapAround(project, clip) {
  let before = 0, after = Infinity;
  for (const other of Object.values(project.clips)) {
    if (other.id === clip.id || other.trackId !== clip.trackId) continue;
    if (clipEnd(other) <= clip.start + TIME_EPSILON) before = Math.max(before, clipEnd(other));
    if (other.start >= clipEnd(clip) - TIME_EPSILON) after = Math.min(after, other.start);
  }
  return [before, after];
}
