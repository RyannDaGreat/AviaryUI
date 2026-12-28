// What each tool shows in the options bar. Data only: OptionsBar.svelte draws it. A control is
//   {kind: "slider", key, label, min, max, step, unit?, percent?, squares}   (percent: stored 0..1, shown 0..100)
//   {kind: "toggle", key, label, icon}                                       (a square button, on or off)
//   {kind: "modes",  key, choices: [{value, label, icon}]}                   (one square per choice)
//   {kind: "choice", key, label, choices: [{value, label}], squares}         (a dropdown)
// Every key is a field of app.options[tool] (state/app.svelte.js).
import {GRADIENT_PRESETS, GRADIENT_TYPES} from "../engine/gradient.js";
import {SELECTION_MODES} from "../engine/selection.js";
import {FONTS} from "../fonts.js";

const slider = (key, label, min, max, step, extra = {}) => ({kind: "slider", key, label, min, max, step, squares: 3, ...extra});
const percent = (key, label) => slider(key, label, 0, 1, 0.01, {percent: true, unit: "%"});
const toggle = (key, label, icon) => ({kind: "toggle", key, label, icon});
const TOLERANCE = 255;  // the largest difference two 8-bit channels can have: it takes every colour


const selectionModes = {kind: "modes", key: "mode", choices: SELECTION_MODES.map(({value, label, icon}) => ({value, label, icon}))};
const selectionBase = [selectionModes, slider("feather", "Feather", 0, 250, 0.5, {unit: " px", beyond: true}), toggle("antialias", "Smooth edges", "mdi:vector-curve")];

/** Crop proportions: the value is width:height as "w:h", "free" or "original". */
export const CROP_RATIOS = [
  {value: "free", label: "Free"}, {value: "original", label: "Original"}, {value: "1:1", label: "1:1"}, {value: "4:3", label: "4:3"},
  {value: "3:2", label: "3:2"}, {value: "16:9", label: "16:9"}, {value: "5:4", label: "5:4"}, {value: "2:3", label: "2:3 portrait"},
];

const BRUSH_SIZE = slider("size", "Size", 1, 1000, 1, {unit: " px", beyond: true});  // the slider spans this; typing or [ and ] may go past it
const paintBase = [BRUSH_SIZE, percent("hardness", "Hardness"), percent("opacity", "Opacity")];
const pressure = [toggle("pressureSize", "Pen pressure changes size", "mdi:fountain-pen-tip"), toggle("pressureOpacity", "Pen pressure changes opacity", "mdi:opacity")];

/**
 * Pure function. The controls of a tool's options bar.
 *
 * @param {string} toolId
 * @returns {object[]}
 *
 * @example optionSpecs("brush").map(c => c.key) // ["size", "hardness", "opacity", "flow", "pressureSize", "pressureOpacity"]
 * @example optionSpecs("hand") // []
 */
export function optionSpecs(toolId) {
  return SPECS[toolId] ?? [];
}

const SPECS = {
  move: [toggle("autoSelect", "Pick the layer under the pointer", "mdi:cursor-default-click-outline")],
  marquee: selectionBase,
  ellipse: selectionBase,
  lasso: selectionBase,
  polygon: selectionBase,
  wand: [selectionModes, slider("tolerance", "Tolerance", 0, TOLERANCE, 1), toggle("contiguous", "Only touching pixels", "mdi:vector-link"), toggle("sampleAll", "Sample all layers", "mdi:layers-triple-outline"), toggle("antialias", "Smooth edges", "mdi:vector-curve")],
  crop: [{kind: "choice", key: "ratio", label: "Shape", choices: CROP_RATIOS, squares: 3}, toggle("deletePixels", "Delete cropped pixels", "mdi:selection-remove")],
  eyedropper: [toggle("sampleAll", "Sample all layers", "mdi:layers-triple-outline")],
  brush: [...paintBase, percent("flow", "Flow"), ...pressure],
  eraser: [...paintBase, percent("flow", "Flow"), ...pressure],
  clone: [...paintBase, toggle("aligned", "Aligned source", "mdi:vector-line"), toggle("sampleAll", "Sample all layers", "mdi:layers-triple-outline")],
  heal: [...paintBase, toggle("aligned", "Aligned source", "mdi:vector-line"), toggle("sampleAll", "Sample all layers", "mdi:layers-triple-outline")],
  gradient: [
    {kind: "modes", key: "type", choices: GRADIENT_TYPES.map(({value, label, icon}) => ({value, label, icon}))},
    {kind: "choice", key: "preset", label: "Colours", choices: GRADIENT_PRESETS.map(({value, label}) => ({value, label})), squares: 4},
    toggle("reverse", "Reverse colours", "mdi:swap-horizontal"), toggle("dither", "Dither", "mdi:blur"), percent("opacity", "Opacity"),
  ],
  bucket: [slider("tolerance", "Tolerance", 0, TOLERANCE, 1), toggle("contiguous", "Only touching pixels", "mdi:vector-link"), toggle("sampleAll", "Sample all layers", "mdi:layers-triple-outline"), toggle("antialias", "Smooth edges", "mdi:vector-curve"), percent("opacity", "Opacity")],
  text: [
    {kind: "choice", key: "font", label: "Font", choices: FONTS.map(f => ({value: f.family, label: f.family})), squares: 4},
    slider("size", "Size", 1, 1000, 1, {unit: " px", beyond: true}),
    {kind: "choice", key: "weight", label: "Weight", choices: [400, 700, 900].map(w => ({value: w, label: String(w)})), squares: 2},
    toggle("italic", "Italic", "mdi:format-italic"),
    {kind: "modes", key: "align", choices: [{value: "left", label: "Left", icon: "mdi:format-align-left"}, {value: "center", label: "Centre", icon: "mdi:format-align-center"}, {value: "right", label: "Right", icon: "mdi:format-align-right"}]},
    slider("lineHeight", "Leading", 0, 3, 0.05, {beyond: true}),  // 0 stacks the lines; a negative leading would give the text a negative height
    slider("tracking", "Tracking", -200, 1000, 10, {beyond: true, below: true}),  // thousandths of an em, as renderText takes it
  ],
};

