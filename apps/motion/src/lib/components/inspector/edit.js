// Parameter edits shared by the inspector, the colour page and the graph editor. A target names one parameter:
//   {clipId, path}                  a path as in params.js ("transform.x", "effects.fx-1.params.radius"; clipId null = project)
//   {clipId, effectType, key}       a parameter of the clip's first effect of that type, which the first write creates
//                                   (the colour page grades a clip that has no grade effect yet: one undo step does both)
//   Optional on any target: label (undo label), fallback (the value shown while the document leaves the parameter out;
//   writing then makes its missing parent objects, e.g. transition.params).
// Writes go through the store: preview() while dragging, commit() once on release (one undo step).
import {app, commit, preview} from "../../store.svelte.js";
import {seek} from "../../player.svelte.js";
import {valueAt, setKey, removeKey, keyAt, isAnimated} from "../../model/anim.js";
import {newEffect} from "../../model/project.js";
import {effectSpec} from "../../engine/effects.js";
import {readParam, writeParam, adjacentKeyTime, moveItem, plainCopy} from "./params.js";

/**
 * Pure function. Local time (seconds from the clip's start) of a timeline second, kept inside the clip: a key outside
 * the clip would never play, so the playhead left or right of the clip keys its first or last frame.
 *
 * @param {{start: number, duration: number}|null} clip
 * @param {number} t - Timeline seconds
 * @returns {number}
 *
 * @example localTime({start: 2, duration: 3}, 3.5) // 1.5
 * @example localTime({start: 2, duration: 3}, 9) // 3
 * @example localTime(null, 9) // 0
 */
export function localTime(clip, t) {
  if (!clip) return 0;
  return Math.min(Math.max(0, t - clip.start), clip.duration);
}

/**
 * Pure function. The clip's first effect of a type, or undefined.
 *
 * @param {object} clip
 * @param {string} type
 * @returns {object|undefined}
 *
 * @example firstEffect({effects: [{id: "a", type: "blur"}, {id: "b", type: "grade"}]}, "grade").id // "b"
 */
export const firstEffect = (clip, type) => clip?.effects?.find(effect => effect.type === type);

/**
 * Pure function. The path of a target, or null when it names an effect the clip does not have yet.
 *
 * @param {object} project
 * @param {object} target
 * @returns {string|null}
 *
 * @example targetPath({clips: {c: {effects: [{id: "fx", type: "grade"}]}}}, {clipId: "c", effectType: "grade", key: "lift"}) // "effects.fx.params.lift"
 * @example targetPath({clips: {c: {effects: []}}}, {clipId: "c", effectType: "grade", key: "lift"}) // null
 * @example targetPath({}, {clipId: "c", path: "opacity"}) // "opacity"
 */
export function targetPath(project, target) {
  if (target.path) return target.path;
  const effect = firstEffect(project.clips[target.clipId], target.effectType);
  return effect ? `effects.${effect.id}.params.${target.key}` : null;
}

/**
 * Query. The stored parameter of a target (plain value or keyframed track); an effect not made yet gives its registry default.
 *
 * @param {object} target
 * @returns {*}
 */
export function storedParam(target) {
  const path = targetPath(app.project, target);
  if (path) return readParam(app.project, target.clipId, path) ?? target.fallback;
  return effectSpec(target.effectType).params.find(param => param.key === target.key).default;
}

/** Query. The clip a target belongs to, or null (project settings). */
export const targetClip = target => target.clipId ? app.project.clips[target.clipId] ?? null : null;

/** Query. Local time of the playhead in the target's clip. */
export const targetTime = target => localTime(targetClip(target), app.time);

/** Query. The target's value at the playhead. */
export const currentValue = target => valueAt(storedParam(target), targetTime(target));

/**
 * Command. Resolves a target inside a project draft, creating the named effect when the clip lacks it. Returns the path.
 *
 * @param {object} project - Draft
 * @param {object} target
 * @returns {string}
 */
function ensurePath(project, target) {
  const path = targetPath(project, target);
  if (path) return path;
  const effect = newEffect(effectSpec(target.effectType));
  project.clips[target.clipId].effects.push(effect);
  return `effects.${effect.id}.params.${target.key}`;
}

/**
 * Command. Writes a value into a draft: an animated parameter gets a key at the playhead (auto-key), a static one changes.
 *
 * @param {object} project - Draft
 * @param {object} target
 * @param {*} value
 */
function applyValue(project, target, value) {
  const path = ensurePath(project, target);
  const stored = readParam(project, target.clipId, path);
  const clip = target.clipId ? project.clips[target.clipId] : null;
  writeParam(project, target.clipId, path, isAnimated(stored) ? setKey(stored, localTime(clip, app.time), value) : value, {create: target.fallback !== undefined});
}

/**
 * Command. Sets a parameter as one undo step.
 *
 * @param {object} target
 * @param {*} value
 * @param {string} [label] - Undo label (default "Change <target.label>")
 */
export function setValue(target, value, label = `Change ${(target.label ?? "value").toLowerCase()}`) {
  commit(label, project => applyValue(project, target, value));
}

/**
 * Command. Sets a parameter transiently while dragging; the closing setValue() records the drag as one undo step.
 *
 * @param {object} target
 * @param {*} value
 */
export function previewValue(target, value) {
  preview(project => applyValue(project, target, value));
}

/**
 * Command. The diamond: a static parameter becomes animated with a key at the playhead; a key at the playhead is
 * removed (the last one leaves a static value); otherwise a key is added at the playhead with the current value.
 *
 * @param {object} target
 */
export function toggleKey(target) {
  const t = targetTime(target);
  const stored = storedParam(target);
  const removing = Boolean(keyAt(stored, t));
  commit(removing ? "Remove keyframe" : "Add keyframe", project => {
    const path = ensurePath(project, target);
    const param = readParam(project, target.clipId, path);
    writeParam(project, target.clipId, path, removing ? removeKey(param, t) : setKey(param, t, plainCopy(valueAt(param, t))));
  });
}

/**
 * Command. Sets the ease of the key at local time t (default: the playhead), the shape of the segment after it.
 *
 * @param {object} target
 * @param {string|number[]} ease - A name from EASES or a cubic-bezier array
 * @param {number} [t] - Local seconds of the key
 */
export function setKeyEase(target, ease, t = targetTime(target)) {
  commit("Change ease", project => {
    const path = ensurePath(project, target);
    const param = readParam(project, target.clipId, path);
    const key = keyAt(param, t);
    if (!key) throw new Error("No keyframe at the playhead");
    writeParam(project, target.clipId, path, setKey(param, t, key.v, ease));
  });
}

/**
 * Command. Moves the playhead to the previous (-1) or next (+1) key of a parameter.
 *
 * @param {object} target
 * @param {-1|1} direction
 */
export function jumpToKey(target, direction) {
  const clip = targetClip(target);
  const time = adjacentKeyTime(storedParam(target), targetTime(target), direction);
  if (clip && time !== null) seek(clip.start + time);
}

/**
 * Command. Shows a parameter in the graph editor.
 *
 * @param {object} target
 */
export function selectParam(target) {
  const path = targetPath(app.project, target);
  if (target.clipId && path) app.selectedParam = {clipId: target.clipId, path};
}

/** Query. True when the target is the parameter shown in the graph editor. */
export function isSelectedParam(target) {
  const selected = app.selectedParam;
  return Boolean(selected && target.clipId === selected.clipId && targetPath(app.project, target) === selected.path);
}

/**
 * Command. Appends an effect with its registry defaults to a clip (one undo step) and returns its id.
 *
 * @param {string} clipId
 * @param {string} type - An EFFECTS type
 * @returns {string}
 */
export function addEffect(clipId, type) {
  const effect = newEffect(effectSpec(type));
  commit(`Add ${effectSpec(type).name.toLowerCase()}`, project => { project.clips[clipId].effects.push(effect); });
  app.selectedEffect = effect.id;
  return effect.id;
}

/**
 * Command. Moves an effect up (-1) or down (+1) the clip's stack (one undo step).
 *
 * @param {string} clipId
 * @param {string} effectId
 * @param {-1|1} offset
 */
export function moveEffect(clipId, effectId, offset) {
  commit("Reorder effects", project => {
    const clip = project.clips[clipId];
    clip.effects = moveItem(clip.effects, clip.effects.findIndex(effect => effect.id === effectId), offset);
  });
}

/**
 * Command. Deletes an effect (one undo step); the graph editor forgets it if it showed one of its parameters.
 *
 * @param {string} clipId
 * @param {string} effectId
 */
export function removeEffect(clipId, effectId) {
  const name = effectSpec(app.project.clips[clipId].effects.find(effect => effect.id === effectId).type).name;
  commit(`Delete ${name.toLowerCase()}`, project => {
    const clip = project.clips[clipId];
    clip.effects = clip.effects.filter(effect => effect.id !== effectId);
  });
  if (app.selectedParam?.path.startsWith(`effects.${effectId}.`)) app.selectedParam = null;
}

/**
 * Command. Turns an effect on or off (one undo step).
 *
 * @param {string} clipId
 * @param {string} effectId
 * @param {boolean} enabled
 */
export function setEffectEnabled(clipId, effectId, enabled) {
  commit(enabled ? "Enable effect" : "Disable effect", project => { project.clips[clipId].effects.find(effect => effect.id === effectId).enabled = enabled; });
}

/**
 * Command. Sets several parameters as one undo step (a wheel and its master; a reset of a whole panel).
 *
 * @param {Array<[object, *]>} pairs - [target, value] pairs
 * @param {string} label - Undo label
 */
export function setValues(pairs, label) {
  commit(label, project => { for (const [target, value] of pairs) applyValue(project, target, value); });
}
