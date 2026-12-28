/**
 * Playlist edits on a project object. Each function mutates the project it is given and changes nothing else, so a
 * caller wraps it in `edit(project => ...)` (one undo step) or runs it inside a gesture (a drag).
 */
import {uid, automationValueAt} from "../model/project.js";
import {splitClip} from "./playlistMath.js";

/**
 * Command. Add a clip of a pattern at a track and tick; its length is the pattern's.
 *
 * @param {object} project - The project to change
 * @param {{id: string, length: number}} pattern - The pattern to place
 * @param {number} track - Row index
 * @param {number} start - Start tick
 * @returns {object} The new clip
 */
export function addPatternClip(project, pattern, track, start) {
  const clip = {id: uid(), track, start, length: pattern.length, type: "pattern", ref: pattern.id, offset: 0};
  project.clips.push(clip);
  return project.clips.at(-1);
}

/**
 * Command. Remove clips by id. An automation no clip uses any more goes with them (undo brings both back).
 *
 * @param {object} project - The project to change
 * @param {string[]} ids - Clip ids
 * @returns {number} How many clips were removed
 */
export function removeClips(project, ids) {
  const gone = new Set(ids), before = project.clips.length;
  const removedRefs = new Set(project.clips.filter(clip => gone.has(clip.id) && clip.type === "automation").map(clip => clip.ref));
  project.clips = project.clips.filter(clip => !gone.has(clip.id));
  const used = new Set(project.clips.filter(clip => clip.type === "automation").map(clip => clip.ref));
  project.automations = project.automations.filter(automation => !removedRefs.has(automation.id) || used.has(automation.id));
  return before - project.clips.length;
}

/**
 * Command. Copy clips (new ids), moved by `dTick` and `dTrack`. An automation clip gets its own copy of the automation,
 * so editing one curve leaves the other alone.
 *
 * @param {object} project - The project to change
 * @param {string[]} ids - Clip ids to copy
 * @param {number} dTick - Move of the copies in ticks
 * @param {number} dTrack - Move of the copies in rows
 * @returns {Map<string, string>} Source clip id -> copy's id
 */
export function copyClips(project, ids, dTick, dTrack = 0) {
  const sources = project.clips.filter(clip => ids.includes(clip.id));
  return new Map(sources.map(source => {
    const copy = {...$state.snapshot(source), id: uid(), start: source.start + dTick, track: source.track + dTrack};
    if (copy.type === "automation") {
      const automation = project.automations.find(each => each.id === source.ref);
      const twin = {...$state.snapshot(automation), id: uid()};
      project.automations.push(twin);
      copy.ref = twin.id;
    }
    project.clips.push(copy);
    return [source.id, copy.id];
  }));
}

/**
 * Command. Split a clip at a tick; the right part is a new clip. Does nothing when the tick is not inside the clip.
 *
 * @param {object} project - The project to change
 * @param {string} id - Clip id
 * @param {number} tick - Where to cut
 * @returns {string|null} Id of the new right part, or null
 */
export function splitClipAt(project, id, tick) {
  const clip = project.clips.find(each => each.id === id);
  const parts = clip && splitClip(clip, tick);
  if (!parts) return null;
  const right = {...$state.snapshot(clip), ...parts.right, id: uid()};
  if (clip.type === "automation") {
    const automation = project.automations.find(each => each.id === clip.ref);
    const cut = parts.left.length, snapshot = $state.snapshot(automation), valueAtCut = automationValueAt(snapshot.points, cut);
    const hasPoints = valueAtCut !== null;  // an automation with no points stays empty on both sides
    const twin = {...snapshot, id: uid(), points: !hasPoints ? [] : [{tick: 0, value: valueAtCut}, ...snapshot.points.filter(point => point.tick > cut).map(point => ({...point, tick: point.tick - cut}))]};
    automation.points = !hasPoints ? [] : [...snapshot.points.filter(point => point.tick < cut), {tick: cut, value: valueAtCut}];
    project.automations.push(twin);
    right.ref = twin.id;
  }
  clip.length = parts.left.length;
  project.clips.push(right);
  return right.id;
}
