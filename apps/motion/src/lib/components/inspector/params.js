// Parameter addressing and value helpers for the inspector, the colour page and the graph editor (all pure).
//
// A parameter is addressed by {clipId, path}. The root is the clip (clipId null: the project itself). Path segments are
// dot-separated keys; a segment that follows an array picks the array item with that id ("effects.fx-1.params.radius").
// The segment "@media" switches from the clip to its media entry ("@media.source.params.speed": a generator's params,
// shared by every clip of that media).
import {isAnimated, keyAt, easeAt} from "../../model/anim.js";

/**
 * Pure function. Splits a parameter path into segments.
 *
 * @param {string} path
 * @returns {string[]}
 *
 * @example splitPath("effects.fx-1.params.radius") // ["effects", "fx-1", "params", "radius"]
 */
export const splitPath = path => path.split(".");

/**
 * Pure function. Steps one segment into a value: an array is searched by item id, anything else by key.
 *
 * @param {*} node
 * @param {string} segment
 * @returns {*}
 *
 * @example stepInto([{id: "a", v: 1}], "a").v // 1
 * @example stepInto({x: 3}, "x") // 3
 */
export const stepInto = (node, segment) => Array.isArray(node) ? node.find(item => item.id === segment) : node?.[segment];

/**
 * Pure function. The object a path starts from, and the remaining segments ("@media" swaps the clip for its media).
 *
 * @param {object} project
 * @param {string|null} clipId - null addresses the project
 * @param {string} path
 * @returns {{root: object|undefined, segments: string[]}}
 *
 * @example pathRoot({clips: {c: {mediaId: "m"}}, media: {m: {name: "Sky"}}}, "c", "@media.name").root.name // "Sky"
 * @example pathRoot({name: "P", clips: {}}, null, "name").segments // ["name"]
 */
export function pathRoot(project, clipId, path) {
  const segments = splitPath(path);
  const clip = clipId ? project.clips[clipId] : project;
  if (segments[0] === "@media") return {root: project.media[clip?.mediaId], segments: segments.slice(1)};
  return {root: clip, segments};
}

/**
 * Pure function. The stored value at {clipId, path} (a plain value or a keyframed track), or undefined.
 *
 * @param {object} project
 * @param {string|null} clipId
 * @param {string} path
 * @returns {*}
 *
 * @example readParam({clips: {c: {transform: {x: 12}}}}, "c", "transform.x") // 12
 * @example readParam({clips: {c: {effects: [{id: "fx", params: {radius: 4}}]}}}, "c", "effects.fx.params.radius") // 4
 */
export function readParam(project, clipId, path) {
  const {root, segments} = pathRoot(project, clipId, path);
  return segments.reduce(stepInto, root);
}

/**
 * Command. Writes a value at {clipId, path} inside a project draft (mutates it). Throws when the path does not exist,
 * so a stale row never writes into nothing; `create` makes missing plain-object parents (a transition's params object,
 * which the document may leave out while every param is at its default).
 *
 * @param {object} project - The draft given by commit()/preview()
 * @param {string|null} clipId
 * @param {string} path
 * @param {*} value
 * @param {{create?: boolean}} [options]
 */
export function writeParam(project, clipId, path, value, {create = false} = {}) {
  const {root, segments} = pathRoot(project, clipId, path);
  const parent = segments.slice(0, -1).reduce((node, segment) => {
    if (create && node && !Array.isArray(node) && node[segment] === undefined) node[segment] = {};
    return stepInto(node, segment);
  }, root);
  if (!parent || typeof parent !== "object") throw new Error(`No parameter at "${path}"`);
  parent[segments.at(-1)] = value;
}

/**
 * Pure function. The keyframe state of a parameter at local time t, for the diamond toggle.
 *
 * @param {*} param
 * @param {number} t - Seconds from the clip's start
 * @returns {"static"|"key"|"animated"} static: no keys (hollow); key: a key at t (filled); animated: keys elsewhere (half)
 *
 * @example keyState(0.5, 1) // "static"
 * @example keyState({keys: [{t: 1, v: 0, ease: "linear"}]}, 1) // "key"
 * @example keyState({keys: [{t: 1, v: 0, ease: "linear"}]}, 2) // "animated"
 */
export function keyState(param, t) {
  if (!isAnimated(param)) return "static";
  return keyAt(param, t) ? "key" : "animated";
}

const KEY_STEP_EPSILON = 1e-4;  // the same tolerance anim.js uses for "a key at t": a key under the playhead is not "the next one"

/**
 * Pure function. Time of the nearest key strictly before (direction -1) or after (+1) local time t, or null.
 *
 * @param {*} param
 * @param {number} t
 * @param {-1|1} direction
 * @returns {number|null}
 *
 * @example adjacentKeyTime({keys: [{t: 0}, {t: 1}, {t: 3}]}, 1, 1) // 3
 * @example adjacentKeyTime({keys: [{t: 0}, {t: 1}, {t: 3}]}, 1, -1) // 0
 * @example adjacentKeyTime(5, 1, 1) // null
 */
export function adjacentKeyTime(param, t, direction) {
  if (!isAnimated(param)) return null;
  const times = param.keys.map(key => key.t);
  const found = direction > 0 ? times.find(time => time > t + KEY_STEP_EPSILON) : times.findLast(time => time < t - KEY_STEP_EPSILON);
  return found ?? null;
}

/**
 * Pure function. Decimal places that show a value of the given step exactly.
 *
 * @param {number} step
 * @returns {number}
 *
 * @example decimalsFor(0.01) // 2
 * @example decimalsFor(0.005) // 3
 * @example decimalsFor(1) // 0
 */
export function decimalsFor(step) {
  if (!step || step >= 1) return 0;
  return Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));
}

/**
 * Pure function. Formats a number for a field: fixed decimals for its step, "−∞"/"∞" for infinities, no "-0".
 *
 * @param {number} value
 * @param {number} decimals
 * @returns {string}
 *
 * @example formatNumber(12.3456, 2) // "12.35"
 * @example formatNumber(-0.0001, 2) // "0.00"
 * @example formatNumber(-Infinity, 1) // "−∞"
 */
export function formatNumber(value, decimals) {
  if (value === -Infinity) return "−∞";
  if (value === Infinity) return "∞";
  const text = value.toFixed(decimals);
  return Number(text) === 0 ? (0).toFixed(decimals) : text;
}

/**
 * Pure function. Evaluates a typed number: plain numbers and arithmetic with + - * / and parentheses ("1920/2", "-3*1.5").
 * Returns null for anything else, so the field can refuse it visibly.
 *
 * @param {string} text
 * @returns {number|null}
 *
 * @example parseNumber("12.5") // 12.5
 * @example parseNumber("1920 / 2 + 4") // 964
 * @example parseNumber("-(2+3)*2") // -10
 * @example parseNumber("abc") // null
 */
export function parseNumber(text) {
  const tokens = text.replace(/−/g, "-").match(/\d*\.?\d+(?:e[-+]?\d+)?|[-+*/()]|\S/gi) ?? [];
  let index = 0;
  const peek = () => tokens[index];
  const expression = () => {
    let value = term();
    while (peek() === "+" || peek() === "-") value = tokens[index++] === "+" ? value + term() : value - term();
    return value;
  };
  const term = () => {
    let value = factor();
    while (peek() === "*" || peek() === "/") value = tokens[index++] === "*" ? value * factor() : value / factor();
    return value;
  };
  const factor = () => {
    const token = tokens[index++];
    if (token === "-") return -factor();
    if (token === "+") return factor();
    if (token === "(") { const value = expression(); return tokens[index++] === ")" ? value : NaN; }
    return token !== undefined && /^\d*\.?\d+(e[-+]?\d+)?$/i.test(token) ? Number(token) : NaN;
  };
  if (!tokens.length) return null;
  const value = expression();
  return index === tokens.length && Number.isFinite(value) ? value : null;
}

/**
 * Pure function. Value change per dragged pixel for a scrub, by modifier: Shift fine (a tenth), Ctrl coarse (ten times).
 *
 * @param {number} step - The parameter's step (its finest meaningful change)
 * @param {{shiftKey?: boolean, ctrlKey?: boolean, metaKey?: boolean}} modifiers
 * @returns {number}
 *
 * @example scrubRate(0.01, {}) // 0.01
 * @example scrubRate(0.01, {shiftKey: true}) // 0.001
 * @example scrubRate(1, {ctrlKey: true}) // 10
 */
export function scrubRate(step, {shiftKey = false, ctrlKey = false, metaKey = false} = {}) {
  const FINE = 0.1, COARSE = 10;  // one decade either way, the usual pro-app convention
  return step * (shiftKey ? FINE : 1) * (ctrlKey || metaKey ? COARSE : 1);
}

/**
 * Pure function. Rounds to a multiple of step (removes float noise from scrubbing), keeping one more decimal than the step.
 *
 * @param {number} value
 * @param {number} step
 * @returns {number}
 *
 * @example snapToStep(0.30000000000000004, 0.01) // 0.3
 * @example snapToStep(12.345, 0.1) // 12.35
 */
export function snapToStep(value, step) {
  const fine = step / 10;  // one decade finer, so Shift-scrubbing keeps its precision
  return Number((Math.round(value / fine) * fine).toFixed(decimalsFor(fine)));
}

/**
 * Pure function. Linear gain to decibels.
 *
 * @param {number} gain
 * @returns {number}
 *
 * @example linearToDb(1) // 0
 * @example linearToDb(0.5) // ≈ -6.02
 * @example linearToDb(0) // -Infinity
 */
export const linearToDb = gain => gain > 0 ? 20 * Math.log10(gain) : -Infinity;

/**
 * Pure function. Decibels to linear gain.
 *
 * @param {number} db
 * @returns {number}
 *
 * @example dbToLinear(0) // 1
 * @example dbToLinear(-Infinity) // 0
 * @example dbToLinear(6.0206) // ≈ 2
 */
export const dbToLinear = db => db === -Infinity ? 0 : 10 ** (db / 20);

/**
 * Pure function. The lowest value a registry parameter may take. A registry `min` of zero or more marks where the
 * parameter's maths stops meaning anything (a negative radius, a zero softness, a cell under one pixel), so it is a
 * floor; a negative `min` and every `max` only set the comfortable scrub range, not a limit.
 *
 * @param {{min?: number}} spec
 * @returns {number} -Infinity when there is no floor
 *
 * @example floorOf({min: 0, max: 200}) // 0
 * @example floorOf({min: -4, max: 4}) // -Infinity
 */
export const floorOf = spec => spec.min !== undefined && spec.min >= 0 ? spec.min : -Infinity;

const GLYPH_SAMPLES = 32;  // segments per ease glyph: smooth at icon size, cheap to rebuild

/**
 * Pure function. An SVG path of an ease curve in the unit box (x right, y down: progress 0 at the bottom, 1 at the top),
 * for menu and button glyphs. Overshooting curves leave the box.
 *
 * @param {string|number[]} ease - A name from EASES or a cubic-bezier array
 * @returns {string}
 *
 * @example easeGlyphPath("hold") // "M0 1H1V0"
 * @example easeGlyphPath("linear").startsWith("M0 1L") // true
 */
export function easeGlyphPath(ease) {
  if (ease === "hold") return "M0 1H1V0";
  const points = Array.from({length: GLYPH_SAMPLES + 1}, (_, i) => {
    const u = i / GLYPH_SAMPLES;
    return `${+u.toFixed(4)} ${+(1 - easeAt(ease, u)).toFixed(4)}`;
  });
  return `M${points[0]}L${points.slice(1).join(" ")}`;
}

/**
 * Pure function. A list with one item moved by `offset` places (kept inside the list).
 *
 * @param {Array} list
 * @param {number} index
 * @param {number} offset
 * @returns {Array}
 *
 * @example moveItem(["a", "b", "c"], 0, 1) // ["b", "a", "c"]
 * @example moveItem(["a", "b", "c"], 2, 5) // ["a", "b", "c"]
 */
export function moveItem(list, index, offset) {
  const to = Math.min(list.length - 1, Math.max(0, index + offset));
  const copy = [...list];
  copy.splice(to, 0, ...copy.splice(index, 1));
  return copy;
}

/**
 * Pure function. The time of the key whose ease shapes the motion at a key at t: that key's own (the segment leaving
 * it), except for the last of several keys, whose own ease is unused, so the segment arriving at it.
 *
 * @param {*} param
 * @param {number} t - Local seconds of a key
 * @returns {number|null} null when there is no key at t
 *
 * @example easeKeyTime({keys: [{t: 0}, {t: 2}]}, 0) // 0
 * @example easeKeyTime({keys: [{t: 0}, {t: 2}]}, 2) // 0
 * @example easeKeyTime({keys: [{t: 2}]}, 2) // 2
 * @example easeKeyTime({keys: [{t: 0}, {t: 2}]}, 1) // null
 */
export function easeKeyTime(param, t) {
  if (!isAnimated(param)) return null;
  const index = param.keys.findIndex(key => Math.abs(key.t - t) <= KEY_STEP_EPSILON);
  if (index < 0) return null;
  return param.keys[index === param.keys.length - 1 && index > 0 ? index - 1 : index].t;
}

/**
 * Pure function. A deep copy of plain JSON data. Values read from the store are Svelte state proxies, which
 * structuredClone refuses; the document is plain JSON by design, so a JSON round trip copies it exactly.
 *
 * @param {*} value
 * @returns {*}
 *
 * @example plainCopy([0.1, [2, 3]]) // [0.1, [2, 3]]
 */
export const plainCopy = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
