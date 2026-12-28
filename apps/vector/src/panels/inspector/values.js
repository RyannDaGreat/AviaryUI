/**
 * Pure helpers the inspector's sections share: reading a value common to a selection, number formatting and parsing,
 * flattening groups to the shapes inside, and dash presets.
 */

/** What `common` returns when the items disagree. */
export const MIXED = Symbol("mixed");

const DECIMALS = 1e3;  // numbers show with up to three decimals
const FLAT_ANGLE = 180;  // half a turn: angles wrap into -180..180
const FULL_TURN = 360;

/**
 * Pure function. The value `get` reads from every item when all agree (deep equality via JSON), else MIXED; undefined for no items.
 *
 * Examples:
 *     >>> common([{o: 1}, {o: 1}], n => n.o)
 *     1
 *     >>> common([{o: 1}, {o: 2}], n => n.o) === MIXED
 *     true
 *     >>> common([], n => n.o)
 *     undefined
 */
export function common(items, get) {
  if (!items.length) return undefined;
  const first = get(items[0]), key = JSON.stringify(first);
  return items.every(item => JSON.stringify(get(item)) === key) ? first : MIXED;
}

/**
 * Pure function. A number as text, up to three decimals, no trailing zeros; empty for a missing value.
 *
 * Examples:
 *     >>> fmtNum(12.3456)
 *     "12.346"
 *     >>> fmtNum(4)
 *     "4"
 *     >>> fmtNum(MIXED)
 *     ""
 */
export function fmtNum(v) {
  return typeof v === "number" && Number.isFinite(v) ? String(Math.round(v * DECIMALS) / DECIMALS) : "";
}

/**
 * Pure function. The number in a typed string, or null when the text is not a finite number.
 *
 * Examples:
 *     >>> parseNum(" 12.5 ")
 *     12.5
 *     >>> parseNum("1e")
 *     null
 *     >>> parseNum("")
 *     null
 */
export function parseNum(text) {
  const t = String(text).trim();
  if (t === "") return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/**
 * Pure function. An angle wrapped into -180..180 degrees.
 *
 * Examples:
 *     >>> wrapAngle(270)
 *     -90
 *     >>> wrapAngle(-190)
 *     170
 */
export function wrapAngle(deg) {
  return ((((deg + FLAT_ANGLE) % FULL_TURN) + FULL_TURN) % FULL_TURN) - FLAT_ANGLE;
}

/**
 * Pure function. The nodes an appearance edit reaches: each node, with groups replaced by the shapes inside them
 * (a group has no fill of its own, so painting a group paints what it holds).
 *
 * Examples:
 *     >>> leaves([{id: "g", type: "group", children: [{id: "a", type: "rect"}]}, {id: "b", type: "text"}]).map(n => n.id)
 *     ["a", "b"]
 */
export function leaves(nodes) {
  return nodes.flatMap(n => (n.type === "group" ? leaves(n.children) : [n]));
}

const DASH_UNIT_MIN = 1;  // a hairline stroke still gets visible dashes
const DASH_PRESETS = {
  none: [],
  dashed: [4, 3],
  dotted: [1, 2],
  dashdot: [4, 2, 1, 2],
};
export const DASH_NAMES = Object.keys(DASH_PRESETS);

/**
 * Pure function. A dash pattern, in multiples of the stroke width (at least 1 px), for a named preset.
 *
 * Examples:
 *     >>> dashPreset("dashed", 2)
 *     [8, 6]
 *     >>> dashPreset("none", 2)
 *     []
 */
export function dashPreset(name, width) {
  const unit = Math.max(width ?? 0, DASH_UNIT_MIN);
  return DASH_PRESETS[name].map(v => v * unit);
}

/**
 * Pure function. Which preset a dash pattern is at this stroke width, or "custom".
 *
 * Examples:
 *     >>> dashName([8, 6], 2)
 *     "dashed"
 *     >>> dashName([5, 5], 2)
 *     "custom"
 *     >>> dashName(undefined, 2)
 *     "none"
 */
export function dashName(dash, width) {
  const d = dash ?? [];
  return DASH_NAMES.find(name => JSON.stringify(dashPreset(name, width)) === JSON.stringify(d)) ?? "custom";
}

/**
 * Pure function. Where a pointer is along a track, 0..1, for a thumb that stays fully inside the track: the thumb's
 * centre runs from half a thumb in to half a thumb before the far end. Clamped, because every value it feeds (saturation,
 * hue, alpha, stop offset) is only defined on 0..1.
 *
 * Args:
 *     position (number): pointer distance from the track's start
 *     length (number): track length
 *     thumb (number): thumb size along the track
 *
 * Examples:
 *     >>> fractionAt(50, 100, 10)
 *     0.5
 *     >>> fractionAt(0, 100, 10)
 *     0
 *     >>> fractionAt(95, 100, 10)
 *     1
 */
export function fractionAt(position, length, thumb) {
  const span = Math.max(length - thumb, 1);
  return Math.min(1, Math.max(0, (position - thumb / 2) / span));
}
