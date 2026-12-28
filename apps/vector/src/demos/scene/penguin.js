/**
 * "Pebble", the Penguin Suite mascot, and friends: an original chibi penguin drawn once in its own coordinates
 * (feet on the origin, 200 units tall, facing the viewer) and posed by parameters. Also a back view and a fluffy chick.
 *
 * Construction: head circle r 52 centred 146 above the feet, a pear-shaped body 140 wide; a heart-shaped cream face
 * mask, gold ear patches, a small beak below the eye line, flippers hinged at the shoulders.
 */
import {ellipse, path, solid, linear, radial, NONE} from "../../doc/model.js";
import {fromD} from "../../doc/pathdata.js";
import {mul, rotateAbout, translate, transformSubpaths} from "../../doc/geom.js";
import {P, G, place, smooth} from "./kit.js";
import {PENGUIN as C, SHADOW} from "./palette.js";

export const HEAD = {cx: 0, cy: -146, r: 52};   // head circle (construction)
export const HEIGHT = 196;                       // feet to crown
const SHOULDER = {x: 50, y: -104};               // flipper hinge (right side; left is mirrored)
const RIM_SHIFT = {x: 3.2, y: 2.6};                  // how far the body copy moves to cut the rim-light crescent
const BELLY_SHADE_SHIFT = 9;                     // width of the shaded band on the belly's shadow side

const BODY_D = "M0 -196C30 -196 52 -176 52 -146C52 -128 49 -118 53 -106C65 -82 72 -52 68 -28C64 -8 40 2 0 2" +
  "C-40 2 -64 -8 -68 -28C-72 -52 -65 -82 -53 -106C-49 -118 -52 -128 -52 -146C-52 -176 -30 -196 0 -196Z";
const BELLY_D = "M0 -116C32 -116 54 -82 54 -48C54 -18 32 -4 0 -4C-32 -4 -54 -18 -54 -48C-54 -82 -32 -116 0 -116Z";
const FACE_D = "M0 -168C6 -181 19 -187 30 -181C42 -174 45 -154 41 -139C37 -124 22 -114 0 -112" +
  "C-22 -114 -37 -124 -41 -139C-45 -154 -42 -174 -30 -181C-19 -187 -6 -181 0 -168Z";
const EAR_D = "M43 -142C50 -134 52 -119 47 -109C43 -102 35 -103 35 -109C39 -117 43 -128 43 -142Z";
const FLIPPER_D = "M48 -110C62 -106 77 -80 83 -50C85 -39 78 -35 72 -42C64 -56 56 -78 49 -92Z";
const FOOT_D = "M6 -2C9 -9 29 -11 36 -5C41 -1 39 6 30 7C21 8 9 7 6 2Z";
const BEAK_D = "M-8.5 -143C-4 -148 4 -148 8.5 -143C6.5 -136 2.5 -131 0 -130C-2.5 -131 -6.5 -136 -8.5 -143Z";
const BEAK_UPPER_D = "M-8.5 -144C-4 -149 4 -149 8.5 -144C6 -140 2.5 -138 0 -138C-2.5 -138 -6 -140 -8.5 -144Z";
const BEAK_LOWER_D = "M-6 -138C-2 -137 2 -137 6 -138C4.5 -133 2 -129 0 -129C-2 -129 -4.5 -133 -6 -138Z";
const MOUTH_D = "M-6.5 -139.5C-2 -138 2 -138 6.5 -139.5C5 -136 2 -134 0 -134C-2 -134 -5 -136 -6.5 -139.5Z";

const INK = linear([[0, C.inkLight], [0.45, C.ink], [1, "#121829"]], 70);
const NO_STROKE = {stroke: NONE};
const EAR_PAINT = linear([[0, C.gold, 0], [0.3, C.gold], [1, C.goldDeep]], 90);

/**
 * Pure function. The matrix that mirrors local art left↔right.
 *
 * Examples:
 *     >>> MIRROR
 *     [-1, 0, 0, 1, 0, 0]
 */
const MIRROR = [-1, 0, 0, 1, 0, 0];

/**
 * Pure function. The local x shift of the rim-light cut for light from the world's "left" or "right", undoing a mirror.
 *
 * Examples:
 *     >>> rimShiftX("left", false, 4)
 *     4
 *     >>> rimShiftX("left", true, 4)
 *     -4
 */
export function rimShiftX(light, flip, amount) {
  return amount * (light === "left" ? 1 : -1) * (flip ? -1 : 1);
}

/**
 * Near-pure function (new ids). A soft contact shadow under a character, multiplied onto the snow.
 *
 * Examples:
 *     >>> groundShadow(60).blend
 *     "multiply"
 */
export function groundShadow(rx, alpha = 0.4) {
  return ellipse(0, 1, rx, rx * 0.16, {name: "Contact shadow", fill: radial([[0, SHADOW, alpha], [0.6, SHADOW, alpha * 0.6], [1, SHADOW, 0]]), stroke: NONE, blend: "multiply", blur: 2});
}

/**
 * Near-pure function (new ids). A rim of light on one edge of a shape: the shape clips (shape XOR shifted shape),
 * leaving a crescent on the side opposite the shift. Exercises clipping groups and evenodd compound paths.
 *
 * Args:
 *     d (string): the shape's path data
 *     dx, dy (number): shift of the copy; the crescent appears on the opposite side
 *     paint (Paint), props (object): the crescent's fill and extra style (blend, opacity, blur)
 *
 * Examples:
 *     >>> rimLight("M0 0H10V10H0Z", 2, 0, solid("#fff")).clip
 *     true
 */
export function rimLight(d, dx, dy, paint, props = {}) {
  const shape = fromD(d);
  const {name = "Rim light", ...style} = props;
  const crescent = path([...shape, ...transformSubpaths(shape, translate(dx, dy))], {name: "Crescent", stroke: NONE, fill: paint, fillRule: "evenodd", ...style});
  return G(name, [path(shape, {name: "Mask", stroke: NONE}), crescent], {clip: true});
}

/**
 * Near-pure function (new ids). Pebble's eyes for one expression, looking (lookX, lookY) units off centre.
 *
 * Args:
 *     expression (string): "open" | "happy" (^ ^) | "closed" (content, ‿ ‿)
 *
 * Examples:
 *     >>> eyes("open", 0, 0).children.length
 *     2
 */
export function eyes(expression, lookX = 0, lookY = 0) {
  /** Near-pure function (new node ids). One eye for side -1 (left) or 1 (right), in the current expression. */
  const one = side => {
    const x = side * 17, y = -152;
    if (expression === "happy") return P(`M${x - 6} ${y + 3}Q${x} ${y - 7} ${x + 6} ${y + 3}`, {name: "Eye", fill: NONE, stroke: solid(C.eye), strokeWidth: 3.4, cap: "round"});
    if (expression === "closed") return P(`M${x - 6} ${y - 1}Q${x} ${y + 6} ${x + 6} ${y - 1}`, {name: "Eye", fill: NONE, stroke: solid(C.eye), strokeWidth: 3.2, cap: "round"});
    const ex = x + lookX, ey = y + lookY;
    return G("Eye", [
      ellipse(ex, ey, 6.6, 8.4, {name: "Pupil", fill: radial([[0, "#2a3350"], [1, C.eye]], 0.4, 0.35, 0.6), ...NO_STROKE}),
      ellipse(ex + 2.2, ey - 3.2, 2.5, 2.8, {name: "Glint", fill: solid("#ffffff"), ...NO_STROKE}),
      ellipse(ex - 2.4, ey + 3.4, 1.1, 1.1, {name: "Glint small", fill: solid("#ffffff", 0.8), ...NO_STROKE}),
    ]);
  };
  return G("Eyes", [one(-1), one(1)]);
}

/**
 * Near-pure function (new ids). Pebble, posed, facing the viewer.
 *
 * Args:
 *     o.x, o.y (number): where the feet stand, in the parent's coordinates
 *     o.s (number): scale (1 = 196 units tall)
 *     o.flip (boolean): mirror
 *     o.lean (deg): whole-body tilt about the feet
 *     o.tilt (deg): head tilt (face features rotate about the head centre)
 *     o.lookX, o.lookY (number): face shift (looking up = negative lookY) and pupil direction
 *     o.flipL, o.flipR (deg): flipper angles (negative lifts the flipper outward)
 *     o.expression: "open" | "happy" | "closed";  o.beakOpen: chirping
 *     o.rim (number): rim-light strength 0..1;  o.light: "left" | "right" side the rim light comes from;  o.name (string)
 *
 * Returns:
 *     Node (group)
 *
 * Examples:
 *     >>> penguin({x: 100, y: 500, s: 0.8, name: "Pebble"}).name
 *     "Pebble"
 */
export function penguin(o = {}) {
  const {x = 0, y = 0, s = 1, flip = false, lean = 0, tilt = 0, lookX = 0, lookY = 0, flipL = 0, flipR = 0,
    expression = "open", beakOpen = false, rim = 0.7, light = "left", name = "Penguin", shadow = true} = o;
  const rimX = rimShiftX(light, flip, RIM_SHIFT.x);
  const faceShift = translate(lookX * 0.6, lookY * 0.9);
  /** Near-pure function (new node id). The flipper for side -1 (left, mirrored) or 1 (right), swung by `angle` degrees about the shoulder. */
  const flipper = (side, angle) => {
    const hinge = side * SHOULDER.x;
    const m = mul(rotateAbout(side * angle, hinge, SHOULDER.y), side < 0 ? MIRROR : [1, 0, 0, 1, 0, 0]);
    return P(FLIPPER_D, {name: side < 0 ? "Flipper L" : "Flipper R", fill: linear([C.inkLight, C.ink], 90), m});
  };
  const beak = beakOpen
    ? G("Beak", [P(MOUTH_D, {name: "Mouth", fill: solid("#7a2836")}), P(BEAK_LOWER_D, {name: "Lower beak", fill: linear([C.beak, C.beakDeep], 90), m: translate(0, 2.5)}),
      P(BEAK_UPPER_D, {name: "Upper beak", fill: linear([C.beak, C.beakDeep], 90)})])
    : P(BEAK_D, {name: "Beak", fill: linear([[0, "#ffc27a"], [0.5, C.beak], [1, C.beakDeep]], 90)});
  const face = G("Face", [
    P(FACE_D, {name: "Face mask", fill: radial([[0, "#fffaf0"], [0.7, C.cream], [1, "#e9e4dc"]], 0.5, 0.35, 0.65)}),
    ellipse(-28, -136, 7.5, 4.4, {name: "Blush L", fill: solid(C.blush, 0.55), ...NO_STROKE, blur: 1.6}),
    ellipse(28, -136, 7.5, 4.4, {name: "Blush R", fill: solid(C.blush, 0.55), ...NO_STROKE, blur: 1.6}),
    eyes(expression, lookX * 0.5, lookY * 0.35),
    beak,
  ], {m: mul(rotateAbout(tilt, HEAD.cx, HEAD.cy), faceShift)});
  const parts = [
    ...(shadow ? [groundShadow(64)] : []),
    G("Feet", [P(FOOT_D, {name: "Foot R", fill: linear([C.feet, C.beakDeep], 90)}), P(FOOT_D, {name: "Foot L", fill: linear([C.feet, C.beakDeep], 90), m: MIRROR})]),
    P(BODY_D, {name: "Body", fill: INK}),
    ...(rim > 0 ? [rimLight(BODY_D, rimX, RIM_SHIFT.y, solid(C.rim, rim), {blur: 0.8})] : []),
    P(BELLY_D, {name: "Belly", fill: linear([[0, "#ffe9b8"], [0.28, C.cream], [0.8, C.cream], [1, C.creamShade]], 90)}),
    rimLight(BELLY_D, -BELLY_SHADE_SHIFT, -3, solid(C.creamShade, 0.85), {name: "Belly shade", blend: "multiply", blur: 2}),
    P(EAR_D, {name: "Ear patch R", fill: EAR_PAINT}),
    P(EAR_D, {name: "Ear patch L", fill: EAR_PAINT, m: MIRROR}),
    face,
    flipper(-1, flipL),
    flipper(1, flipR),
  ];
  return G(name, parts, {m: mul(place(x, y, s, flip), rotateAbout(lean, 0, 0))});
}

/**
 * Near-pure function (new ids). Pebble seen from behind: ink back, flippers, heels and a little tail.
 *
 * Examples:
 *     >>> penguinBack({name: "Stargazer"}).name
 *     "Stargazer"
 */
export function penguinBack(o = {}) {
  const {x = 0, y = 0, s = 1, flip = false, lean = 0, flipL = 0, flipR = 0, rim = 0.7, light = "left", name = "Penguin (back)", shadow = true} = o;
  const rimX = rimShiftX(light, flip, RIM_SHIFT.x);
  /** Near-pure function (new node id). The back view's flipper for side -1 (left, mirrored) or 1 (right), swung by `angle` degrees about the shoulder. */
  const flipper = (side, angle) => P(FLIPPER_D, {name: side < 0 ? "Flipper L" : "Flipper R", fill: linear(["#2a3556", "#161c2e"], 90),
    m: mul(rotateAbout(side * angle, side * SHOULDER.x, SHOULDER.y), side < 0 ? MIRROR : [1, 0, 0, 1, 0, 0])});
  const parts = [
    ...(shadow ? [groundShadow(64)] : []),
    G("Feet", [P("M10 -1C14 -6 28 -6 31 -1C33 3 28 5 20 5C13 5 9 3 10 -1Z", {name: "Heel R", fill: solid(C.beakDeep)}),
      P("M10 -1C14 -6 28 -6 31 -1C33 3 28 5 20 5C13 5 9 3 10 -1Z", {name: "Heel L", fill: solid(C.beakDeep), m: MIRROR})]),
    P(BODY_D, {name: "Back", fill: linear([[0, "#2c3962"], [0.5, C.ink], [1, "#10162a"]], 80)}),
    ...(rim > 0 ? [rimLight(BODY_D, rimX, RIM_SHIFT.y, solid(C.rim, rim), {blur: 0.8})] : []),
    P("M-9 -4C-5 6 5 6 9 -4C4 -2 -4 -2 -9 -4Z", {name: "Tail", fill: solid("#10162a")}),
    flipper(-1, flipL),
    flipper(1, flipR),
  ];
  return G(name, parts, {m: mul(place(x, y, s, flip), rotateAbout(lean, 0, 0))});
}

/**
 * Pure function. Points around an ellipse with a scalloped (fluffy) radius, for smooth().
 *
 * Args:
 *     cx, cy, rx, ry (number): ellipse;  bumps (int): tufts round the edge;  depth (number): tuft depth as a fraction
 *
 * Examples:
 *     >>> fluffPoints(0, 0, 10, 10, 8, 0.1).length
 *     48
 */
export function fluffPoints(cx, cy, rx, ry, bumps, depth) {
  const SAMPLES = 6;  // points per tuft: enough for Catmull-Rom to round each tuft
  return Array.from({length: bumps * SAMPLES}, (_, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / (bumps * SAMPLES), k = 1 - depth + depth * Math.abs(Math.sin(i * Math.PI / SAMPLES + Math.PI / 2));
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
}

/**
 * Near-pure function (new ids). A fluffy grey chick, about 112 units tall, dark cap and white face.
 *
 * Examples:
 *     >>> chick({name: "Chick"}).children.length > 5
 *     true
 */
export function chick(o = {}) {
  const {x = 0, y = 0, s = 1, flip = false, lean = 0, lookX = 0, lookY = 0, expression = "open", name = "Chick", shadow = true, rim = 0.6, light = "left"} = o;
  const bodyD = smooth(fluffPoints(0, -44, 42, 44, 12, 0.08), true);
  const headD = smooth(fluffPoints(0, -88, 30, 27, 10, 0.07), true);
  const f = translate(lookX * 0.5, lookY * 0.7);
  /** Near-pure function (new node ids). One chick eye for side -1 (left) or 1 (right): pupil and glint when open, a closed arc otherwise. */
  const eye = side => expression === "open"
    ? G("Eye", [ellipse(side * 10 + lookX * 0.4, -88 + lookY * 0.3, 5, 6.2, {name: "Pupil", fill: solid(C.eye), ...NO_STROKE}),
      ellipse(side * 10 + 1.8 + lookX * 0.4, -90.4 + lookY * 0.3, 1.9, 2.1, {name: "Glint", fill: solid("#ffffff"), ...NO_STROKE})])
    : P(`M${side * 10 - 4.5} -87Q${side * 10} -92 ${side * 10 + 4.5} -87`, {name: "Eye", fill: NONE, stroke: solid(C.eye), strokeWidth: 2.6, cap: "round"});
  return G(name, [
    ...(shadow ? [groundShadow(40)] : []),
    P("M4 -2C6 -7 18 -8 22 -3C24 0 22 4 16 4C10 5 5 4 4 0Z", {name: "Foot R", fill: solid("#d9917a")}),
    P("M4 -2C6 -7 18 -8 22 -3C24 0 22 4 16 4C10 5 5 4 4 0Z", {name: "Foot L", fill: solid("#d9917a"), m: MIRROR}),
    P(bodyD, {name: "Down", fill: radial([[0, C.chickLight], [0.55, C.chick], [1, "#9298ad"]], 0.42, 0.35, 0.7)}),
    ...(rim > 0 ? [rimLight(bodyD, rimShiftX(light, flip, 3.5), 2.5, solid(C.rim, rim), {blur: 0.8})] : []),
    P("M-34 -60C-44 -54 -48 -38 -43 -28C-40 -24 -36 -28 -35 -34C-34 -42 -33 -52 -34 -60Z", {name: "Wing L", fill: solid("#8f95ab")}),
    P("M-34 -60C-44 -54 -48 -38 -43 -28C-40 -24 -36 -28 -35 -34C-34 -42 -33 -52 -34 -60Z", {name: "Wing R", fill: solid("#8f95ab"), m: MIRROR}),
    P(headD, {name: "Cap", fill: linear([C.chickDark, "#2c3046"], 90)}),
    G("Face", [
      P("M0 -96C4 -103 13 -105 19 -100C25 -95 25 -84 19 -78C13 -72 5 -73 0 -76C-5 -73 -13 -72 -19 -78C-25 -84 -25 -95 -19 -100C-13 -105 -4 -103 0 -96Z",
        {name: "Face mask", fill: radial([[0, "#ffffff"], [1, "#e6e8ef"]], 0.5, 0.4, 0.6)}),
      ellipse(-16, -79, 4.6, 2.8, {name: "Blush L", fill: solid(C.blush, 0.5), ...NO_STROKE, blur: 1.2}),
      ellipse(16, -79, 4.6, 2.8, {name: "Blush R", fill: solid(C.blush, 0.5), ...NO_STROKE, blur: 1.2}),
      eye(-1), eye(1),
      P("M-4 -82C-2 -84.5 2 -84.5 4 -82C3 -78.5 1 -77 0 -77C-1 -77 -3 -78.5 -4 -82Z", {name: "Beak", fill: solid("#3a3a4a")}),
    ], {m: f}),
  ], {m: mul(place(x, y, s, flip), rotateAbout(lean, 0, 0))});
}
