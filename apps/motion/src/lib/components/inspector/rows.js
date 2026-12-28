// Row descriptors (all pure): what each inspector row edits and how it shows its value. The inspector renders them with
// ParamRow; the graph editor lists the animatable ones to pick a curve. A row is {path, ...desc} with desc as in
// ParamRow.svelte: {label, kind, unit, step, decimals, floor, animatable, toDisplay, fromDisplay, options, components}.
import {effectSpec} from "../../engine/effects.js";
import {BLEND_MODES} from "../../engine/gl/blend.js";
import {linearToDb, dbToLinear, floorOf} from "./params.js";

/** Display a 0..1 (or 1 = 100%) value as a percentage. */
const PERCENT = {unit: "%", toDisplay: v => v * 100, fromDisplay: v => v / 100};

export const TRANSFORM_ROWS = [
  {path: "transform.x", label: "Position X", kind: "number", unit: "px", step: 1, decimals: 1, animatable: true},
  {path: "transform.y", label: "Position Y", kind: "number", unit: "px", step: 1, decimals: 1, animatable: true},
  {path: "transform.scale", label: "Scale", kind: "number", step: 0.5, decimals: 1, animatable: true, ...PERCENT},
  {path: "transform.rotation", label: "Rotation", kind: "number", unit: "°", step: 0.5, decimals: 1, animatable: true},
  {path: "transform.anchorX", label: "Anchor X", kind: "number", unit: "px", step: 1, decimals: 1, animatable: true},
  {path: "transform.anchorY", label: "Anchor Y", kind: "number", unit: "px", step: 1, decimals: 1, animatable: true},
];

export const COMPOSITING_ROWS = [
  {path: "opacity", label: "Opacity", kind: "number", step: 0.5, decimals: 1, floor: 0, animatable: true, ...PERCENT},
  {path: "blend", label: "Blend", kind: "select", options: BLEND_MODES},
];

export const AUDIO_ROWS = [
  {path: "volume", label: "Volume", kind: "number", unit: "dB", step: 0.1, decimals: 1, animatable: true, toDisplay: linearToDb, fromDisplay: dbToLinear},
  {path: "pan", label: "Pan", kind: "number", step: 0.01, animatable: true},
  {path: "fadeIn", label: "Fade in", kind: "number", unit: "s", step: 0.01, floor: 0},
  {path: "fadeOut", label: "Fade out", kind: "number", unit: "s", step: 0.01, floor: 0},
];

export const SOLID_ROWS = [{path: "solid.color", label: "Colour", kind: "color", animatable: true}];

const WHEEL_STEP = 0.005;  // the registry's master step: a wheel channel moves as finely as its master

/**
 * Pure function. The row description of a registry parameter (effects, generators, transitions).
 *
 * @param {{label: string, kind: string, step?: number, unit?: string, min?: number, options?: object[]}} spec
 * @param {boolean} animatable - false where the renderer reads the value without keyframes (generator, transition params)
 * @returns {object} desc
 *
 * @example specDesc({label: "Radius", kind: "number", min: 0, step: 0.5, unit: "px"}, true) // {label: "Radius", kind: "number", unit: "px", step: 0.5, floor: 0, animatable: true}
 * @example specDesc({label: "Lift", kind: "wheel"}, true).components // ["R", "G", "B"]
 * @example specDesc({label: "Matte", kind: "bool"}, true).animatable // false
 */
export function specDesc(spec, animatable) {
  const {label, kind} = spec;
  if (kind === "number") return {label, kind, unit: spec.unit ?? "", step: spec.step ?? 0.01, floor: floorOf(spec), animatable};
  if (kind === "color") return {label, kind, animatable};
  if (kind === "wheel") return {label, kind: "vector", components: ["R", "G", "B"], step: WHEEL_STEP, animatable};
  if (kind === "select") return {label, kind, options: spec.options, animatable: false};
  return {label, kind, animatable: false};  // bool, curves
}

/**
 * Pure function. The rows of an effect's parameters.
 *
 * @param {{id: string, type: string}} effect
 * @returns {object[]} rows
 *
 * @example effectRows({id: "fx-1", type: "blur"})[0].path // "effects.fx-1.params.radius"
 */
export const effectRows = effect => effectSpec(effect.type).params.map(spec => ({path: `effects.${effect.id}.params.${spec.key}`, key: spec.key, ...specDesc(spec, true)}));

/**
 * Pure function. True for a clip on an audio track.
 *
 * @param {object} project
 * @param {object} clip
 * @returns {boolean}
 *
 * @example isAudioClip({tracks: [{id: "a", kind: "audio"}]}, {trackId: "a"}) // true
 */
export const isAudioClip = (project, clip) => project.tracks.find(track => track.id === clip.trackId)?.kind === "audio";

/**
 * Pure function. Every animatable parameter of a clip, labelled with its group, for the graph editor's picker.
 *
 * @param {object} project
 * @param {object} clip
 * @returns {Array<{path: string, label: string, group: string, desc: object}>}
 *
 * @example animatableRows({tracks: [{id: "v", kind: "video"}]}, {trackId: "v", kind: "solid", effects: []}).map(row => row.path).slice(-2) // ["opacity", "solid.color"]
 */
export function animatableRows(project, clip) {
  const groups = isAudioClip(project, clip)
    ? [["Audio", AUDIO_ROWS]]
    : [["Transform", clip.kind === "adjustment" ? [] : TRANSFORM_ROWS], ["Compositing", COMPOSITING_ROWS], ["Solid", clip.kind === "solid" ? SOLID_ROWS : []],
      ...clip.effects.map(effect => [effectSpec(effect.type).name, effectRows(effect)])];
  return groups.flatMap(([group, rows]) => rows.filter(row => row.animatable).map(row => ({path: row.path, label: row.label, group, desc: row})));
}
