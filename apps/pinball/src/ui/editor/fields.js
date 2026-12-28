/*
  What the inspector shows for each part type: one row per tunable property.
  A field: {key, label, kind: "number" | "bool" | "color" | "choice" | "text", min?, max?, step?, choices?: [{value, label}], when?(part)}.
  Number fields carry no limits unless a collider or a file format needs one (the comment says which).
*/

const LAYERS = [{value: 0, label: "Playfield"}, {value: 1, label: "Raised"}, {value: 2, label: "Both"}];
const LIGHT_SHAPES = ["circle", "diamond", "arrow", "star", "rect"].map(value => ({value, label: value}));
const LIGHT_STARTS = ["off", "on", "blink", "fast", "pulse"].map(value => ({value, label: value}));
const WALL_STYLES = ["metal", "rubber", "wood", "glass"].map(value => ({value, label: value}));
const DECOR_KINDS = ["text", "circle", "box", "poly"].map(value => ({value, label: value}));
const SIDES = [{value: "left", label: "Left"}, {value: "right", label: "Right"}];
const SLING_SIDES = [{value: 1, label: "One side"}, {value: -1, label: "Other side"}];
const GATE_DIRS = [{value: 1, label: "One way"}, {value: -1, label: "Other way"}];

const num = (key, label, extra = {}) => ({key, label, kind: "number", step: 1, ...extra});
const bool = (key, label, extra = {}) => ({key, label, kind: "bool", ...extra});
const color = (key, label, extra = {}) => ({key, label, kind: "color", ...extra});
const choice = (key, label, choices, extra = {}) => ({key, label, kind: "choice", choices, ...extra});
const text = (key, label, extra = {}) => ({key, label, kind: "text", ...extra});
const layer = () => choice("layer", "Layer", LAYERS);
const points = () => num("points", "Points", {step: 10});
const bounce = (key = "restitution", label = "Bounce") => num(key, label, {step: 0.05, min: 0});  // below 0 the ball would sink into the part

/** Fields per part type, in the order the inspector lists them (the id row is added by the inspector). */
export const PART_FIELDS = {
  wall: [bool("smooth", "Curve"), bool("closed", "Closed"), choice("style", "Style", WALL_STYLES), bounce(), num("friction", "Friction", {step: 0.01, min: 0}), bool("visible", "Visible"), layer()],
  post: [num("r", "Radius", {min: 1}), bounce(), layer()],  // radius 0 would divide by zero in the collider
  bumper: [num("r", "Radius", {min: 1}), num("kick", "Kick speed", {step: 20, min: 0}), points(), color("color", "Colour"), layer()],
  sling: [choice("side", "Kicks", SLING_SIDES), num("kick", "Kick speed", {step: 20, min: 0}), points(), bounce(), num("depth", "Depth", {min: 1}), layer()],
  target: [points(), color("color", "Colour"), bounce(), layer()],
  drop: [text("group", "Bank"), points(), color("color", "Colour"), bounce(), layer()],
  spinner: [num("length", "Length", {min: 1}), num("angle", "Angle"), points(), layer()],
  rollover: [num("r", "Radius", {min: 1}), points(), layer()],
  saucer: [num("r", "Radius", {min: 1}), num("angle", "Kick angle"), num("power", "Kick speed", {step: 50, min: 0}), num("hold", "Hold ms", {step: 50, min: 0}), points(), layer()],
  magnet: [num("r", "Range", {min: 1}), num("strength", "Strength", {step: 100}), bool("always", "Always on"), layer()],
  gate: [choice("dir", "Direction", GATE_DIRS), layer()],
  flipper: [choice("side", "Side", SIDES), num("length", "Length", {min: 1}), num("baseR", "Base radius", {min: 1}), num("tipR", "Tip radius", {min: 1}), num("rest", "Rest angle"), num("up", "Raised angle"), num("speed", "Swing speed", {step: 1, min: 0}), bounce("bounce", "Bounce"), bounce("friction", "Friction"), layer()],
  plunger: [num("width", "Width", {min: 1}), num("travel", "Travel", {min: 1}), num("power", "Power", {step: 0.1, min: 0})],
  light: [choice("shape", "Shape", LIGHT_SHAPES), num("size", "Size", {min: 1}), color("color", "Colour"), num("rotate", "Rotate"), text("text", "Label"), choice("start", "Starts", LIGHT_STARTS)],
  ramp: [num("width", "Width", {min: 1}), num("height", "Height", {min: 0}), bool("wire", "Wire rails"), bool("smooth", "Curve"), color("color", "Colour")],
  decor: [
    choice("kind", "Kind", DECOR_KINDS),
    text("text", "Text", {when: part => part.kind === "text"}), num("size", "Size", {min: 1, when: part => part.kind === "text"}),
    num("r", "Radius", {min: 1, when: part => part.kind === "circle"}),
    num("w", "Width", {min: 1, when: part => part.kind === "box"}), num("h", "Height", {min: 1, when: part => part.kind === "box"}),
    bool("fill", "Filled", {when: part => part.kind !== "text"}),
    color("color", "Colour"), num("alpha", "Opacity", {step: 0.05, min: 0}), num("rotate", "Rotate", {when: part => part.kind !== "poly"}),
  ],
};

/**
 * Pure function. The fields to show for a part.
 * @example visibleFields({type: "decor", kind: "circle"}).map(f => f.key) // ["kind", "r", "fill", "color", "alpha", "rotate"]
 * @example visibleFields({type: "post"}).map(f => f.key) // ["r", "restitution", "layer"]
 */
export const visibleFields = part => PART_FIELDS[part.type].filter(field => !field.when || field.when(part));

/** The table-level fields (the TABLE tab). */
export const TABLE_FIELDS = [
  text("name", "Name"), text("tagline", "Tagline"), text("author", "Author"),
  num("width", "Width", {step: 10, min: 1}), num("height", "Height", {step: 10, min: 1}),  // a size of 0 gives an empty canvas
  num("slope", "Slope degrees", {step: 0.5, min: 0}), num("mirrorAxis", "Mirror line x", {step: 1, placeholder: "middle"}), num("ball", "Ball radius", {min: 1}), num("balls", "Balls per game", {min: 1}), num("ballSave", "Ball save seconds", {min: 0}),
];
