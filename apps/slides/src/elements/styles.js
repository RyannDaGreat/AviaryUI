/**
 * Shape style presets and conversions for the Format pane's Style section: quick styles, shadow presets, fill type
 * changes, and the shadow's distance/angle form. Pure functions and data only.
 */

/** One-click styles: fill, line, shadow and the text colour that reads on them (theme slots, so they follow the theme). */
export const QUICK_STYLES = [
  ...["accent1", "accent2", "accent3", "accent4"].map(a => ({name: `Solid ${a.slice(-1)}`, fill: {type: "solid", color: a}, stroke: null, shadow: null, textColor: "background"})),
  ...["accent1", "accent2"].map(a => ({name: `Subtle ${a.slice(-1)}`, fill: {type: "solid", color: `${a}/20`}, stroke: {color: a, width: 2, dash: "solid"}, shadow: null, textColor: "text"})),
  {name: "Outline", fill: {type: "none"}, stroke: {color: "accent1", width: 3, dash: "solid"}, shadow: null, textColor: "text"},
  {name: "Outline text", fill: {type: "none"}, stroke: {color: "text", width: 2, dash: "solid"}, shadow: null, textColor: "text"},
  {name: "Gradient 1", fill: {type: "gradient", angle: 135, stops: [{pos: 0, color: "accent1"}, {pos: 1, color: "accent5"}]}, stroke: null,
    shadow: {color: "#000000/30", blur: 24, dx: 0, dy: 8}, textColor: "background"},
  {name: "Gradient 2", fill: {type: "gradient", angle: 135, stops: [{pos: 0, color: "accent2"}, {pos: 1, color: "accent3"}]}, stroke: null,
    shadow: {color: "#000000/30", blur: 24, dx: 0, dy: 8}, textColor: "background"},
  {name: "Card", fill: {type: "solid", color: "surface"}, stroke: {color: "muted/40", width: 1, dash: "solid"}, shadow: {color: "#000000/35", blur: 40, dx: 0, dy: 16}, textColor: "text"},
  {name: "Ink", fill: {type: "solid", color: "text"}, stroke: null, shadow: null, textColor: "background"},
];

/** Shadow presets: value is the preset id, shadow the model value. */
export const SHADOW_PRESETS = [
  {value: "none", label: "None", shadow: null},
  {value: "soft", label: "Soft", shadow: {color: "#000000/30", blur: 24, dx: 0, dy: 8}},
  {value: "lifted", label: "Lifted", shadow: {color: "#000000/40", blur: 40, dx: 0, dy: 18}},
  {value: "hard", label: "Hard", shadow: {color: "#000000/55", blur: 0, dx: 8, dy: 8}},
  {value: "glow", label: "Glow", shadow: {color: "accent1/80", blur: 30, dx: 0, dy: 0}},
];

export const FILL_TYPES = [
  {value: "none", label: "No fill"}, {value: "solid", label: "Solid"}, {value: "gradient", label: "Gradient"},
  {value: "radial", label: "Radial"}, {value: "image", label: "Picture"}, {value: "pattern", label: "Grid"},
];

export const DASHES = ["solid", "dash", "dot", "dashdot", "longdash"];
export const ENDS = ["none", "arrow", "triangle", "oval", "diamond"];

/**
 * Pure function. The id of the shadow preset a shadow equals, "none" for no shadow, or "custom".
 *
 * @example shadowPresetOf(null) // "none"
 * @example shadowPresetOf({color: "#000000/55", blur: 0, dx: 8, dy: 8}) // "hard"
 * @example shadowPresetOf({color: "#000000/55", blur: 3, dx: 8, dy: 8}) // "custom"
 */
export function shadowPresetOf(shadow) {
  if (!shadow) return "none";
  return SHADOW_PRESETS.find(p => p.shadow && JSON.stringify(p.shadow) === JSON.stringify(shadow))?.value ?? "custom";
}

/**
 * Pure function. A shadow's offset as distance and angle (degrees clockwise from the right, so 90 is straight down).
 *
 * @example shadowPolar({dx: 0, dy: 8}) // {distance: 8, angle: 90}
 * @example shadowPolar({dx: -5, dy: 0}) // {distance: 5, angle: 180}
 */
export function shadowPolar(shadow) {
  const dx = shadow?.dx ?? 0, dy = shadow?.dy ?? 0;
  const angle = Math.round((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360 * 10) / 10;
  return {distance: Math.round(Math.hypot(dx, dy) * 100) / 100, angle};
}

/**
 * Pure function. A shadow with its offset set from distance and angle.
 *
 * @example withPolar({color: "#000000", blur: 4, dx: 0, dy: 0}, 10, 90) // {color: "#000000", blur: 4, dx: 0, dy: 10}
 */
export function withPolar(shadow, distance, angle) {
  const a = angle * Math.PI / 180, r = v => Math.round(v * 100) / 100 + 0;
  return {...shadow, dx: r(Math.cos(a) * distance), dy: r(Math.sin(a) * distance)};
}

/**
 * Pure function. The main colour of a fill (solid colour, first gradient stop, pattern colour), or null.
 *
 * @example fillColor({type: "gradient", stops: [{pos: 0, color: "accent2"}]}) // "accent2"
 * @example fillColor({type: "none"}) // null
 */
export function fillColor(fill) {
  if (!fill) return null;
  if (fill.type === "solid" || fill.type === "pattern") return fill.color;
  if (fill.stops?.length) return fill.stops[0].color;
  return null;
}

/**
 * Pure function. A fill turned into another type, keeping its colours where the new type has them (an image fill is
 * made by the caller, from a picked file).
 *
 * @param {object|null} fill
 * @param {"none"|"solid"|"gradient"|"radial"|"pattern"} type
 * @returns {object}
 *
 * @example fillOfType({type: "solid", color: "accent2"}, "gradient") // {type: "gradient", angle: 90, stops: [{pos: 0, color: "accent2"}, {pos: 1, color: "accent2/30"}]}
 * @example fillOfType({type: "gradient", angle: 45, stops: [{pos: 0, color: "a"}, {pos: 1, color: "b"}]}, "radial") // {type: "radial", cx: 50, cy: 50, stops: [{pos: 0, color: "a"}, {pos: 1, color: "b"}]}
 * @example fillOfType(null, "solid") // {type: "solid", color: "accent1"}
 */
export function fillOfType(fill, type) {
  const color = fillColor(fill) ?? "accent1";
  const stops = fill?.stops ?? [{pos: 0, color}, {pos: 1, color: `${color.split("/")[0]}/30`}];
  switch (type) {
    case "none": return {type: "none"};
    case "solid": return {type: "solid", color};
    case "gradient": return {type: "gradient", angle: fill?.angle ?? 90, stops};
    case "radial": return {type: "radial", cx: fill?.cx ?? 50, cy: fill?.cy ?? 50, stops};
    case "pattern": return {type: "pattern", pattern: "grid", color, spacing: fill?.spacing ?? 40};
    default: throw new Error(`Cannot turn a fill into "${type}" here`);
  }
}

/**
 * Pure function. Gradient stops with one colour changed, a middle stop added (3 stops) or the middle one removed.
 *
 * @example withStops([{pos: 0, color: "a"}, {pos: 1, color: "b"}], "add") // [{pos: 0, color: "a"}, {pos: 0.5, color: "a"}, {pos: 1, color: "b"}]
 * @example withStops([{pos: 0, color: "a"}, {pos: 0.5, color: "m"}, {pos: 1, color: "b"}], "remove") // [{pos: 0, color: "a"}, {pos: 1, color: "b"}]
 * @example withStops([{pos: 0, color: "a"}, {pos: 1, color: "b"}], "color", 1, "c") // [{pos: 0, color: "a"}, {pos: 1, color: "c"}]
 */
export function withStops(stops, op, index, color) {
  if (op === "add") return [stops[0], {pos: 0.5, color: stops[0].color}, stops.at(-1)];
  if (op === "remove") return [stops[0], stops.at(-1)];
  return stops.map((s, i) => (i === index ? {...s, color} : s));
}
