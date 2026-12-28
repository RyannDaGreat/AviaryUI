/**
 * Automation targets: listing what can be automated, resolving a target to its spec and current value, and creating an
 * automation with a clip on the playlist. Knobs anywhere in the app call `createAutomationFor(target, atTick)`.
 *
 * A target is {scope: "channel" | "mixer" | "effect", id, param, effect?} as documented in model/project.js.
 */
import {INSTRUMENTS, EFFECTS, CHANNEL_SPECS, MIXER_SPECS, toNormal} from "../model/specs.js";
import {PALETTE, uid} from "../model/project.js";
import {barTicks} from "../model/time.js";
import {app, edit} from "./app.svelte.js";
import {view} from "./views.svelte.js";

/** Bars an automation clip lasts when it is created. */
export const DEFAULT_AUTOMATION_BARS = 2;

/** The scopes a target can have, with the label of each in the picker. */
export const SCOPES = [{value: "channel", label: "Channel"}, {value: "mixer", label: "Mixer track"}, {value: "effect", label: "Effect"}];

/**
 * Pure function. The specs that automation can move: numeric ones, unless a spec says `automatable: false`.
 *
 * Examples:
 *     >>> numericSpecs([{kind: "number"}, {kind: "enum"}, {kind: "int", automatable: false}]).length  // 1
 */
export function numericSpecs(specs) {
  return specs.filter(spec => (spec.kind === "number" || spec.kind === "int") && spec.automatable !== false);
}

/** Pure function. The effect list of every mixer track as [{track, effect, label}], labels made unique ("Master · Compressor 2"). */
function effectEntries(project) {
  return project.mixer.flatMap(track => track.effects.map((effect, index) => {
    const same = track.effects.filter(other => other.type === effect.type);
    const number = same.length > 1 ? ` ${same.indexOf(effect) + 1}` : "";
    return {track, effect, index, label: `${track.name} · ${EFFECTS[effect.type].label}${number}`};
  }));
}

/**
 * Pure function. Owners that can be automated in a scope, as picker items: channels, mixer tracks, or effects (value
 * "<trackId>/<effectId>").
 *
 * Examples:
 *     >>> ownersFor({channels: [{id: "c1", name: "Bass"}], mixer: []}, "channel")  // [{value: "c1", label: "Bass"}]
 */
export function ownersFor(project, scope) {
  if (scope === "channel") return project.channels.map(channel => ({value: channel.id, label: channel.name}));
  if (scope === "mixer") return project.mixer.map(track => ({value: track.id, label: track.name}));
  return effectEntries(project).map(({track, effect, label}) => ({value: `${track.id}/${effect.id}`, label}));
}

/**
 * Pure function. The automatable specs of one owner (the key comes from ownersFor); empty when the owner is gone.
 *
 * Examples:
 *     >>> paramsFor({channels: [], mixer: []}, "mixer", "master")  // []
 */
export function paramsFor(project, scope, ownerKey) {
  if (scope === "channel") {
    const channel = project.channels.find(each => each.id === ownerKey);
    return channel ? numericSpecs([...CHANNEL_SPECS, ...INSTRUMENTS[channel.instrument.type].specs]) : [];
  }
  if (scope === "mixer") return project.mixer.some(track => track.id === ownerKey) ? numericSpecs(MIXER_SPECS) : [];
  const [trackId, effectId] = ownerKey.split("/");
  const effect = project.mixer.find(track => track.id === trackId)?.effects.find(each => each.id === effectId);
  return effect ? numericSpecs(EFFECTS[effect.type].specs) : [];
}

/**
 * Pure function. The target object for a scope, an owner key (from ownersFor) and a param key.
 *
 * Examples:
 *     >>> buildTarget("channel", "c1", "cutoff")      // {scope: "channel", id: "c1", param: "cutoff"}
 *     >>> buildTarget("effect", "t1/e2", "mix")       // {scope: "effect", id: "t1", effect: "e2", param: "mix"}
 */
export function buildTarget(scope, ownerKey, param) {
  if (scope !== "effect") return {scope, id: ownerKey, param};
  const [id, effect] = ownerKey.split("/");
  return {scope, id, effect, param};
}

/** Pure function. The picker's owner key of a target (inverse of buildTarget). @example ownerKey({scope: "effect", id: "t1", effect: "e2"}) // "t1/e2" */
export const ownerKey = target => (target.scope === "effect" ? `${target.id}/${target.effect}` : target.id);

/**
 * Pure function. The spec of a target's param, or null when the channel, track or effect no longer exists.
 *
 * Examples:
 *     >>> targetSpec({channels: [], mixer: []}, {scope: "mixer", id: "gone", param: "volume"})  // null
 */
export function targetSpec(project, target) {
  return paramsFor(project, target.scope, ownerKey(target)).find(each => each.key === target.param) ?? null;
}

/**
 * Pure function. Short text naming a target ("Bass · Cutoff"), or "Missing target" when its owner was deleted.
 *
 * Examples:
 *     >>> targetLabel({channels: [{id: "c1", name: "Bass", instrument: {type: "synth"}}], mixer: []}, {scope: "channel", id: "c1", param: "cutoff"})  // "Bass · Cutoff"
 */
export function targetLabel(project, target) {
  const spec = targetSpec(project, target);
  const owner = ownersFor(project, target.scope).find(each => each.value === ownerKey(target));
  return spec && owner ? `${owner.label} · ${spec.label}` : "Missing target";
}

/**
 * Pure function. The current real value of a target's param in the project, or undefined when it is gone.
 *
 * Examples:
 *     >>> targetValue({mixer: [{id: "m", volume: 0.5}], channels: []}, {scope: "mixer", id: "m", param: "volume"})  // 0.5
 */
export function targetValue(project, target) {
  if (target.scope === "mixer") return project.mixer.find(track => track.id === target.id)?.[target.param];
  if (target.scope === "effect") return project.mixer.find(track => track.id === target.id)?.effects.find(effect => effect.id === target.effect)?.params[target.param];
  const channel = project.channels.find(each => each.id === target.id);
  return CHANNEL_SPECS.some(spec => spec.key === target.param) ? channel?.[target.param] : channel?.instrument.params[target.param];
}

/**
 * Pure function. Index of the first playlist row with no clip inside [start, end), or -1 when every row has one.
 *
 * Examples:
 *     >>> firstFreeTrack({tracks: [{}, {}], clips: [{track: 0, start: 0, length: 100}]}, 50, 150)  // 1
 *     >>> firstFreeTrack({tracks: [{}], clips: [{track: 0, start: 0, length: 100}]}, 50, 150)       // -1
 */
export function firstFreeTrack(project, start, end) {
  return project.tracks.findIndex((_, track) => !project.clips.some(clip => clip.track === track && clip.start < end && start < clip.start + clip.length));
}

/**
 * Command. Create an automation for a target and an automation clip for it on the playlist: on the first free row at
 * `atTick`, or on a new row when none is free. The curve starts flat at the param's current value, so nothing changes
 * until points are moved. One undo step. Opens the clip in the playlist's editor. Throws when the target does not exist.
 *
 * @param {object} target - {scope, id, param, effect?}
 * @param {number} [atTick] - Where the clip starts, ticks (default: the playhead)
 * @param {number} [bars] - Clip length in bars
 * @returns {string} The new clip's id
 */
export function createAutomationFor(target, atTick = app.position, bars = DEFAULT_AUTOMATION_BARS) {
  const spec = targetSpec(app.project, target);
  if (!spec) throw new Error(`Cannot automate ${target.scope} ${target.id} ${target.param}: it does not exist.`);
  const start = Math.max(0, Math.round(atTick)), length = bars * barTicks(app.project.timeSig);
  const level = toNormal(spec, targetValue(app.project, target) ?? spec.default);
  const clipId = uid();
  edit(project => {
    const automation = {id: uid(), name: targetLabel(project, target), color: PALETTE[project.automations.length % PALETTE.length], target,
      points: [{tick: 0, value: level}, {tick: length, value: level}]};
    project.automations.push(automation);
    let track = firstFreeTrack(project, start, start + length);
    if (track < 0) { project.tracks.push({name: spec.label, color: automation.color, mute: false}); track = project.tracks.length - 1; }
    project.clips.push({id: clipId, track, start, length, type: "automation", ref: automation.id});
  });
  view.selection = [clipId];
  view.editorClipId = clipId;
  app.status = `Automation clip added for ${targetLabel(app.project, target)}`;
  return clipId;
}

/**
 * Command. Remove the automations that match a test, with their clips. Call inside `edit` (one undo step).
 *
 * @param {object} project - The project to change
 * @param {(automation: object) => boolean} test - True for automations to remove
 * @returns {number} How many automations were removed
 */
export function removeAutomationsWhere(project, test) {
  const dropped = new Set(project.automations.filter(test).map(automation => automation.id));
  project.automations = project.automations.filter(automation => !dropped.has(automation.id));
  project.clips = project.clips.filter(clip => !(clip.type === "automation" && dropped.has(clip.ref)));
  return dropped.size;
}
