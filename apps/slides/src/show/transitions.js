/**
 * Slide transitions: the catalogue and pure functions that give the outgoing ("from") and incoming ("to") slide layers
 * their CSS at progress p, plus morph, which matches elements across the two slides and interpolates them.
 *
 * Direction is the edge the new slide comes in from: "right" (default) pushes the old slide out to the left.
 */
import {resolveColor} from "../lib/model/themes.js";
import {mapElement} from "../lib/model/geometry.js";
import {EASE} from "./effects.js";

export const TRANSITIONS = [
  {id: "none", label: "None", icon: "mdi:cancel"},
  {id: "fade", label: "Fade", icon: "mdi:circle-opacity"},
  {id: "push", label: "Push", icon: "mdi:arrow-left-bold-box-outline", directional: true},
  {id: "wipe", label: "Wipe", icon: "mdi:format-horizontal-align-left", directional: true},
  {id: "split", label: "Split", icon: "mdi:arrow-split-vertical", directional: true},
  {id: "cover", label: "Cover", icon: "mdi:card-outline", directional: true},
  {id: "uncover", label: "Uncover", icon: "mdi:card-off-outline", directional: true},
  {id: "zoom", label: "Zoom", icon: "mdi:magnify-plus-outline"},
  {id: "flip", label: "Flip", icon: "mdi:flip-horizontal", directional: true},
  {id: "cube", label: "Cube", icon: "mdi:cube-outline", directional: true},
  {id: "morph", label: "Morph", icon: "mdi:shape-plus-outline"},
];

export const TRANSITION_DIRECTIONS = [
  {value: "right", label: "From right", icon: "mdi:arrow-left"},
  {value: "left", label: "From left", icon: "mdi:arrow-right"},
  {value: "down", label: "From bottom", icon: "mdi:arrow-up"},
  {value: "up", label: "From top", icon: "mdi:arrow-down"},
];

export const DEFAULT_TRANSITION_SECONDS = 0.7;  // long enough to read the motion, short enough not to stall a talk
const ZOOM_OUT = 0.25;  // the old slide grows 25% as it fades; the new one grows from 75%
const FLIP_SHRINK = 0.12;  // a flipping slide shrinks 12% at its edge-on moment, so it reads as turning in depth
const PERSPECTIVE = 2;  // perspective distance in slide widths for the 3D transitions: deep enough not to distort

/** Pure function. Round to 3 decimals. @example // r3(1.23456) -> 1.235 */
const r3 = value => Math.round(value * 1000) / 1000;

/**
 * Pure function. The unit vector pointing from the slide's centre to an edge.
 *
 * @param {string} direction
 * @returns {{x: number, y: number}}
 *
 * @example edgeVector("right") // {x: 1, y: 0}
 * @example edgeVector("up") // {x: 0, y: -1}
 */
export function edgeVector(direction) {
  const v = {right: {x: 1, y: 0}, left: {x: -1, y: 0}, up: {x: 0, y: -1}, down: {x: 0, y: 1}}[direction];
  if (!v) throw new Error(`Unknown direction "${direction}"`);
  return v;
}

/**
 * Pure function. A translate by a fraction of the layer's own size along a vector.
 *
 * @example shiftBy({x: 1, y: 0}, 0.5) // "translate(50%, 0%)"
 */
export const shiftBy = (v, k) => `translate(${r3(v.x * k * 100)}%, ${r3(v.y * k * 100)}%)`;

/**
 * Pure function. The CSS of both layers of a transition at linear progress p. Each layer is a style object
 * ({transform, opacity, clipPath, zIndex, transformOrigin, backfaceVisibility}); `perspective` is set for 3D ones.
 *
 * @param {string} effect - a TRANSITIONS id (morph draws its own frames; here it cross-fades the backgrounds)
 * @param {number} p - 0..1
 * @param {string} [direction] - edge the new slide comes from
 * @param {{w: number, h: number}} [size] - layer size in px (the cube needs its depth)
 * @returns {{from: object, to: object, perspective?: string}}
 *
 * @example transitionLayers("push", 0.5, "right") // {from: {transform: "translate(-50%, 0%)", zIndex: 1}, to: {transform: "translate(50%, 0%)", zIndex: 2}}
 * @example transitionLayers("fade", 0.25).to // {opacity: 0.063, zIndex: 2}
 * @example transitionLayers("none", 0.5).from // {opacity: 0, zIndex: 1}
 */
export function transitionLayers(effect, p, direction = "right", size = {w: 1280, h: 720}) {
  const q = EASE.inOutCubic(Math.min(1, Math.max(0, p)));
  const under = {zIndex: 1}, over = {zIndex: 2};
  switch (effect) {
    case "none": return {from: {opacity: 0, ...under}, to: over};
    case "fade": case "morph": return {from: under, to: {opacity: r3(q), ...over}};
    case "push": { const v = edgeVector(direction); return {from: {transform: shiftBy(v, -q), ...under}, to: {transform: shiftBy(v, 1 - q), ...over}}; }
    case "cover": return {from: under, to: {transform: shiftBy(edgeVector(direction), 1 - q), ...over}};
    case "uncover": return {from: {transform: shiftBy(edgeVector(direction), -q), ...over}, to: under};
    case "wipe": {
      const hidden = `${r3((1 - q) * 100)}%`;
      const inset = {right: `0 0 0 ${hidden}`, left: `0 ${hidden} 0 0`, down: `${hidden} 0 0 0`, up: `0 0 ${hidden} 0`}[direction];
      if (!inset) throw new Error(`Unknown direction "${direction}"`);
      return {from: under, to: {clipPath: `inset(${inset})`, ...over}};
    }
    case "split": {
      const half = `${r3((1 - q) * 50)}%`;
      const across = direction === "up" || direction === "down";  // top/bottom splits open from the middle line vertically
      return {from: under, to: {clipPath: across ? `inset(${half} 0)` : `inset(0 ${half})`, ...over}};
    }
    case "zoom": return {from: {transform: `scale(${r3(1 + ZOOM_OUT * q)})`, opacity: r3(1 - q), ...under}, to: {transform: `scale(${r3(1 - ZOOM_OUT + ZOOM_OUT * q)})`, opacity: r3(q), ...over}};
    case "flip": {
      const v = edgeVector(direction), axis = v.x ? "Y" : "X", sign = v.x ? -v.x : v.y;  // turn so the new face comes round from its edge
      const s = r3(1 - FLIP_SHRINK * Math.sin(Math.PI * q)), a = 180 * q * sign;
      const face = {backfaceVisibility: "hidden"};
      return {perspective: `${PERSPECTIVE * size.w}px`,
        from: {transform: `scale(${s}) rotate${axis}(${r3(a)}deg)`, ...face, ...under},
        to: {transform: `scale(${s}) rotate${axis}(${r3(a - 180 * sign)}deg)`, ...face, ...over}};
    }
    case "cube": {
      const v = edgeVector(direction), axis = v.x ? "Y" : "X", depth = (v.x ? size.w : size.h) / 2;
      const sign = v.x ? v.x : -v.y;  // rotateY(+) turns the right edge away; rotateX(+) turns the bottom edge toward the viewer
      const face = angle => `translateZ(${r3(-depth)}px) rotate${axis}(${r3(angle)}deg) translateZ(${r3(depth)}px)`;
      return {perspective: `${PERSPECTIVE * size.w}px`,
        from: {transform: face(-90 * q * sign), backfaceVisibility: "hidden", ...under},
        to: {transform: face(90 * (1 - q) * sign), backfaceVisibility: "hidden", ...over}};
    }
    default: throw new Error(`Unknown transition "${effect}"`);
  }
}

/**
 * Pure function. Pair elements of two slides for morph: same id first, then same name, then same placeholder kind.
 * Pairs must have the same type.
 *
 * @param {object[]} from - outgoing slide's drawn elements
 * @param {object[]} to - incoming slide's drawn elements
 * @returns {{pairs: Array<[object, object]>, gone: object[], added: object[]}}
 *
 * @example matchElements([{id: "a", type: "shape", name: "Logo"}, {id: "b", type: "shape"}], [{id: "c", type: "shape", name: "Logo"}]).pairs.map(([a, b]) => a.id + b.id) // ["ac"]
 * @example matchElements([{id: "a", type: "shape"}], [{id: "a", type: "image"}]).gone.length // 1
 */
export function matchElements(from, to) {
  const pairs = [], usedFrom = new Set(), usedTo = new Set();
  const keys = [el => el.id, el => el.name ? `name:${el.name}` : null, el => el.placeholder ? `ph:${el.placeholder}` : null];
  for (const key of keys) {
    const index = new Map(from.filter(el => !usedFrom.has(el)).map(el => [key(el), el]).filter(([k]) => k));
    for (const b of to) {
      if (usedTo.has(b)) continue;
      const a = index.get(key(b));
      if (!a || usedFrom.has(a) || a.type !== b.type) continue;
      pairs.push([a, b]); usedFrom.add(a); usedTo.add(b);
    }
  }
  return {pairs, gone: from.filter(el => !usedFrom.has(el)), added: to.filter(el => !usedTo.has(el))};
}

/**
 * Pure function. Mix two #rrggbb colours.
 *
 * @param {string} a
 * @param {string} b
 * @param {number} q - 0 (a) .. 1 (b)
 * @returns {string}
 *
 * @example mixHex("#000000", "#ffffff", 0.5) // "#808080"
 * @example mixHex("#ff0000", "#0000ff", 1) // "#0000ff"
 */
export function mixHex(a, b, q) {
  const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [channels(a), channels(b)];
  return "#" + x.map((c, i) => Math.round(c + (y[i] - c) * q).toString(16).padStart(2, "0")).join("");
}

const HEX6 = /^#[0-9a-f]{6}$/i;

/**
 * Pure function. Mix two model colours (theme slots or hex) through the theme; colours that are not plain hex switch
 * at the midpoint.
 *
 * @param {string|null} a
 * @param {string|null} b
 * @param {number} q
 * @param {{colors: object}} theme
 * @returns {string|null}
 *
 * @example mixColor("accent1", "#ffffff", 0.5, {colors: {accent1: "#000000"}}) // "#808080"
 * @example mixColor(null, "#ffffff", 0.75, {colors: {}}) // "#ffffff"
 */
export function mixColor(a, b, q, theme) {
  const x = resolveColor(a, theme), y = resolveColor(b, theme);
  return x && y && HEX6.test(x) && HEX6.test(y) ? mixHex(x, y, q) : q < 0.5 ? a : b;
}

/**
 * Pure function. Mix two fills: solid to solid blends the colour; anything else switches at the midpoint.
 *
 * @example mixFill({type: "solid", color: "#000000"}, {type: "solid", color: "#ffffff"}, 0.5, {colors: {}}) // {type: "solid", color: "#808080"}
 */
export function mixFill(a, b, q, theme) {
  if (a?.type === "solid" && b?.type === "solid") return {...b, color: mixColor(a.color, b.color, q, theme)};
  return q < 0.5 ? a : b;
}

/**
 * Pure function. The shortest way from angle a to angle b, as a value to interpolate to.
 *
 * @example nearAngle(350, 10) // 370
 * @example nearAngle(10, 350) // -10
 */
export const nearAngle = (a, b) => a + ((((b - a) % 360) + 540) % 360 - 180);

/**
 * Pure function. Linear interpolation.
 *
 * @example lerp(10, 20, 0.25) // 12.5
 */
export const lerp = (a, b, q) => a + (b - a) * q;

/**
 * Pure function. Two matched elements interpolated: box, rotation, opacity and solid colours; a group's children
 * follow its box; connector ends move. When the text differs, the old text fades out on a copy over the new.
 *
 * @param {object} a - outgoing element
 * @param {object} b - incoming element
 * @param {number} q - eased progress 0..1
 * @param {{colors: object}} theme
 * @returns {object[]} one element, or two when the text cross-fades
 *
 * @example morphPair({id: "a", type: "shape", x: 0, y: 0, w: 100, h: 100, rot: 0, opacity: 1}, {id: "b", type: "shape", x: 100, y: 0, w: 200, h: 100, rot: 90, opacity: 1}, 0.5, {colors: {}}).map(e => [e.id, e.x, e.w, e.rot]) // [["b", 50, 150, 45]]
 */
export function morphPair(a, b, q, theme) {
  if (b.type === "connector") {
    const at = (p, r) => ({...r, x: lerp(p.x, r.x, q), y: lerp(p.y, r.y, q)});
    return [{...b, start: at(a.start, b.start), end: at(a.end, b.end), stroke: b.stroke && a.stroke ? {...b.stroke, color: mixColor(a.stroke.color, b.stroke.color, q, theme), width: lerp(a.stroke.width, b.stroke.width, q)} : b.stroke}];
  }
  const box = {x: lerp(a.x, b.x, q), y: lerp(a.y, b.y, q), w: lerp(a.w, b.w, q), h: lerp(a.h, b.h, q)};
  const base = b.type === "group" ? mapElement(b, b, box) : {...b, ...box};
  const out = {...base, rot: lerp(a.rot ?? 0, nearAngle(a.rot ?? 0, b.rot ?? 0), q), opacity: lerp(a.opacity ?? 1, b.opacity ?? 1, q)};
  if (b.type === "shape") {
    out.fill = mixFill(a.fill, b.fill, q, theme);
    if (a.stroke && b.stroke) out.stroke = {...b.stroke, color: mixColor(a.stroke.color, b.stroke.color, q, theme), width: lerp(a.stroke.width, b.stroke.width, q)};
  }
  const textDiffers = b.type === "shape" && JSON.stringify(a.text ?? null) !== JSON.stringify(b.text ?? null);
  if (!textDiffers) return [out];
  const oldText = {...out, id: `${a.id}~text`, text: a.text, fill: {type: "none"}, stroke: null, shadow: null, opacity: (a.opacity ?? 1) * (1 - q)};
  return [{...out, opacity: out.opacity * q}, ...(a.text ? [oldText] : [])];
}

/**
 * Pure function. The elements to draw at morph progress p: matched pairs interpolated, unmatched outgoing ones fading
 * out (ids suffixed "~out" so they never clash with incoming ids), unmatched incoming ones fading in.
 *
 * @param {object[]} from - outgoing slide's drawn elements
 * @param {object[]} to - incoming slide's drawn elements
 * @param {number} p - linear progress 0..1
 * @param {{colors: object}} theme
 * @returns {object[]}
 *
 * @example morphElements([{id: "a", type: "shape", x: 0, y: 0, w: 10, h: 10}], [{id: "b", type: "shape", x: 0, y: 0, w: 10, h: 10}], 0.5, {colors: {}}).map(e => [e.id, e.opacity]) // [["a~out", 0.5], ["b", 0.5]]
 */
export function morphElements(from, to, p, theme) {
  const q = EASE.inOutCubic(Math.min(1, Math.max(0, p)));
  const {pairs, gone, added} = matchElements(from, to);
  const paired = new Map(pairs.map(([a, b]) => [b, a]));
  const out = gone.map(el => ({...el, id: `${el.id}~out`, opacity: (el.opacity ?? 1) * (1 - q)}));
  for (const b of to) out.push(...(paired.has(b) ? morphPair(paired.get(b), b, q, theme) : added.includes(b) ? [{...b, opacity: (b.opacity ?? 1) * q}] : []));
  return out;
}

/**
 * Pure function. A layer style object as a CSS declaration string (camelCase keys become kebab-case).
 *
 * @param {object|null} style
 * @returns {string}
 *
 * @example layerCss({transform: "scale(2)", zIndex: 2, backfaceVisibility: "hidden"}) // "transform: scale(2); z-index: 2; backface-visibility: hidden"
 * @example layerCss(null) // ""
 */
export function layerCss(style) {
  return Object.entries(style ?? {}).map(([key, value]) => `${key.replace(/[A-Z]/g, c => "-" + c.toLowerCase())}: ${value}`).join("; ");
}
