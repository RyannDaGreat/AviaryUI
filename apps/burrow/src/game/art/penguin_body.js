/**
 * The digger penguin body: one parametric side-view painter (idle, run, jump, fall) plus front view (climb), swim and dead painters.
 * Everything is drawn on the 24 x 30 player canvas (PLAYER_SPRITE), facing right, feet on the bottom row, centre column x = 12.
 * Shapes: black-blue back and flippers, white belly and cheek, orange beak and feet, a white eye patch with a pupil and a glint, a yellow-black head tuft.
 */
import {PixelArt, shade, mix} from "./pixel.js";
import {ball} from "./shapes.js";

export const CANVAS = {w: 24, h: 30};
export const CENTER_X = 12;  // body centre column: the scene pivots the sprite here
export const FLOOR_Y = CANVAS.h - 1;  // last row; feet rest on it

export const COLORS = {
  back: {m: "#27304c", d: "#161c30", l: "#4a5a86"},
  flipper: {m: "#34426a", d: "#1c243e", l: "#4c5e90"},
  belly: {m: "#f1f4fa", d: "#bcc6dc", l: "#ffffff"},
  beak: {m: "#ff9a2a", d: "#cc5f18", l: "#ffc566"},
  feet: {m: "#ff9a2a", d: "#cc5f18", l: "#ffc566"},
  crest: {m: "#ffd84a", d: "#d49c1c", l: "#fff0a0"},
  eye: "#0c1020", glint: "#ffffff", outline: "#0b101e", blush: "#ff9aa8",
};

const HEAD_PALETTE = {...COLORS.back, l: mix(COLORS.back.m, COLORS.back.l, 0.55)};  // a softer highlight so the head does not show a bright patch
export const BODY = {cx: 11.5, cy: 18, rx: 7.6, ry: 10};  // side-view torso ellipse at rest
export const HEAD = {cx: 12.5, cy: 9.5, rx: 6.6, ry: 6.4};  // side-view head ellipse at rest
const SHOULDER = {x: 10, y: 15};  // where the near flipper is attached at rest
const FOOT_W = 5, FOOT_H = 2;
const IDLE_FOOT_X = [6, 12];  // left x of the rear and front foot at rest

/**
 * Pure function. The four corners of a tapered limb: from (x, y) for `len` px along `angle` (degrees: 0 hangs down, 90 points forward, 180 up).
 *
 * @example limbPoints(0, 0, 0, 8, 4, 2) // [[2, 0], [-2, 0], [-1, 8], [1, 8]]
 */
export function limbPoints(x, y, angle, len, baseW, tipW) {
  const t = (angle * Math.PI) / 180, dx = Math.sin(t), dy = Math.cos(t), nx = Math.cos(t), ny = -Math.sin(t);
  const tipX = x + dx * len, tipY = y + dy * len;
  return [[x + (nx * baseW) / 2, y + (ny * baseW) / 2], [x - (nx * baseW) / 2, y - (ny * baseW) / 2], [tipX - (nx * tipW) / 2, tipY - (ny * tipW) / 2], [tipX + (nx * tipW) / 2, tipY + (ny * tipW) / 2]];
}

/** Command. A flipper: an outlined, tapered limb with a light leading edge. `P` is a {m, d, l} palette. */
export function flipper(a, x, y, angle, len, P, baseW = 4, tipW = 2) {
  a.poly(limbPoints(x, y, angle, len + 1, baseW + 2, tipW + 2), COLORS.outline);
  const pts = limbPoints(x, y, angle, len, baseW, tipW);
  a.poly(pts, P.m);
  a.line(Math.round(pts[0][0]), Math.round(pts[0][1]), Math.round(pts[3][0]), Math.round(pts[3][1]), P.l);
  a.line(Math.round(pts[1][0]), Math.round(pts[1][1]), Math.round(pts[2][0]), Math.round(pts[2][1]), P.d);
  return a;
}

/** Command. A webbed foot: a flat orange pad with three toe notches pointing right; `lift` raises it off the floor. `dir` is 1 for right-pointing toes. */
export function foot(a, x, lift = 0, dir = 1) {
  const y = FLOOR_Y - FOOT_H + 1 - lift, P = COLORS.feet;
  a.rect(x, y, FOOT_W, FOOT_H, P.m).rect(x, y, FOOT_W, 1, P.l);
  const tipX = dir > 0 ? x + FOOT_W : x - 1;
  a.px(tipX, y + 1, P.m).px(tipX, y, P.l);
  a.px(x + (dir > 0 ? 3 : 1), y + 1, P.d).px(x + (dir > 0 ? 1 : 3), y + 1, P.d);
  return a;
}

/** Command. The head tuft: two black feathers with a short yellow streak, swept back a little. `x` is the head centre, `y` the row where the feathers start. */
export function tuft(a, x, y, lean = 0) {
  const Y = COLORS.crest, B = COLORS.back;
  a.poly([[x - 4, y + 1], [x - 3 - lean, y - 3], [x - 1, y + 1]], B.m).poly([[x - 1, y + 1], [x - lean, y - 4], [x + 2, y + 1]], B.m);
  a.px(x - 3 - lean, y - 2, Y.l).px(x - 3, y - 1, Y.m).px(x - lean, y - 3, Y.l).px(x, y - 2, Y.m).px(x, y - 1, Y.d);
  return a;
}

/** Command. The eye on the side of the head: a white patch, a dark pupil looking forward and a glint. `mode`: "open", "closed", "wide" or "dead". */
export function eyeSide(a, x, y, mode = "open") {
  if (mode === "closed") { a.rect(x, y + 1, 3, 1, COLORS.eye).px(x, y, COLORS.eye); return a; }
  if (mode === "dead") { a.line(x, y, x + 2, y + 2, COLORS.eye).line(x + 2, y, x, y + 2, COLORS.eye); return a; }
  a.rect(x, y, 3, mode === "wide" ? 4 : 3, "#ffffff").rect(x + 1, y + 1, 2, mode === "wide" ? 3 : 2, COLORS.eye).px(x + 1, y + 1, COLORS.glint);
  return a;
}

/** Command. The beak: a two-tone wedge on the right of the head. `open` px of gap between upper and lower. */
export function beak(a, x, y, open = 0) {
  const P = COLORS.beak;
  a.poly([[x, y - 1], [x + 5, y + 1 - (open ? 1 : 0)], [x, y + 1.5]], P.m);
  a.rect(x, y - 1, 4, 1, P.l);
  a.poly([[x, y + 1.5], [x + 4, y + 1 + open], [x, y + 3 + open]], P.d);
  if (open) a.rect(x, y + 1, 4, open, "#7a2a10");
  return a;
}

/**
 * Command. Draw the side-view penguin (facing right).
 *
 * @param {PixelArt} a 24 x 30 canvas
 * @param {object} o pose: dy (px the body sinks), stretch (px the body grows taller), headDx and headDy (head offset), near and far ({angle, len}: flippers),
 *   feet ([[x, lift], [x, lift]]: rear and front foot), eye ("open" | "closed" | "wide" | "dead"), beakOpen (px), lean (tuft lean), belly (px the belly grows wider)
 */
export function sidePenguin(a, o = {}) {
  const {dy = 0, stretch = 0, headDx = 0, headDy = 0, near = {angle: 6, len: 8}, far = {angle: -14, len: 8}, feet = [[IDLE_FOOT_X[0], 0], [IDLE_FOOT_X[1], 0]], eye = "open", beakOpen = 0, lean = 0, belly = 0} = o;
  const body = {...BODY, cy: BODY.cy + dy - stretch / 2, ry: BODY.ry + stretch / 2}, head = {...HEAD, cx: HEAD.cx + headDx, cy: HEAD.cy + dy + headDy - stretch};
  const sh = {x: SHOULDER.x, y: SHOULDER.y + dy - stretch / 2};
  flipper(a, sh.x + 4, sh.y, far.angle, far.len, {m: shade(COLORS.flipper.m, -0.25), d: COLORS.back.d, l: COLORS.flipper.m});
  a.poly([[4, body.cy + 2], [1, body.cy + 7], [6, body.cy + 8]], COLORS.back.d);  // tail
  foot(a, feet[0][0], feet[0][1]);
  ball(a, body.cx, body.cy, body.rx, body.ry, COLORS.back);
  ball(a, head.cx, head.cy, head.rx, head.ry, HEAD_PALETTE);
  ball(a, body.cx + 3, body.cy + 2, 5 + belly / 2, body.ry - 2, COLORS.belly);
  a.rect(Math.round(head.cx + 2), Math.round(head.cy + 4), 4, 4, COLORS.belly.m);
  a.ellipse(head.cx + 3.6, head.cy + 3.8, 3.2, 2.6, COLORS.belly.m).px(Math.round(head.cx + 2), Math.round(head.cy + 2), COLORS.belly.l);
  beak(a, Math.round(head.cx + 6), Math.round(head.cy + 2), beakOpen);
  eyeSide(a, Math.round(head.cx + 2), Math.round(head.cy - 2), eye);
  a.px(Math.round(head.cx + 6), Math.round(head.cy + 4), COLORS.blush);
  tuft(a, Math.round(head.cx), Math.round(head.cy - head.ry + 1), lean);
  foot(a, feet[1][0], feet[1][1]);
  flipper(a, sh.x, sh.y, near.angle, near.len, COLORS.flipper);
  a.outline(COLORS.outline);
  return a;
}

/** Command. Draw the front-view penguin used for climbing: both eyes, a small beak, belly in the middle, flippers up or down, feet one above the other. */
export function frontPenguin(a, o = {}) {
  const {leftUp = true, dy = 0} = o, cx = CENTER_X;
  const raised = {angle: 200, len: 9}, lowered = {angle: 28, len: 8};
  flipper(a, cx - 6, 14 + dy, leftUp ? -raised.angle : -lowered.angle, leftUp ? raised.len : lowered.len, COLORS.flipper);
  flipper(a, cx + 6, 14 + dy, leftUp ? lowered.angle : raised.angle, leftUp ? lowered.len : raised.len, COLORS.flipper);
  foot(a, cx - 6, leftUp ? 0 : 2); foot(a, cx + 1, leftUp ? 2 : 0);
  ball(a, cx, 18 + dy, 7.4, 10, COLORS.back);
  ball(a, cx, 9.5 + dy, 6.8, 6.4, COLORS.back);
  ball(a, cx, 20 + dy, 4.8, 8, COLORS.belly);
  a.ellipse(cx, 11 + dy, 5, 3.6, COLORS.belly.m);
  for (const x of [cx - 4, cx + 2]) { a.rect(x, 7 + dy, 3, 3, "#ffffff").rect(x + (x < cx ? 1 : 0), 8 + dy, 2, 2, COLORS.eye).px(x + (x < cx ? 1 : 0), 8 + dy, COLORS.glint); }
  a.poly([[cx - 2, 11 + dy], [cx + 2, 11 + dy], [cx, 14 + dy]], COLORS.beak.m).rect(cx - 2, 11 + dy, 4, 1, COLORS.beak.l);
  tuft(a, cx, 4 + dy, 0);
  a.outline(COLORS.outline);
  return a;
}

/** Command. Draw the swimming penguin (facing right, belly down, drawn on the upright 24 x 30 canvas): a torpedo body, paddling flipper and trailing feet. `phase` 0..3. */
export function swimPenguin(a, phase) {
  const stroke = [20, 55, 95, 60][phase], feetUp = phase % 2, cy = 15;
  const footY = (up) => cy + 6 - up * 2;
  for (const [x, up] of [[1, feetUp], [3, 1 - feetUp]]) a.rect(x, footY(up), 4, 2, COLORS.feet.m).px(x, footY(up), COLORS.feet.l).px(x - 1, footY(up) + 1, COLORS.feet.d);
  a.poly([[2, cy - 1], [0, cy + 2], [4, cy + 3]], COLORS.back.d);
  ball(a, 10.5, cy, 10.4, 6.4, COLORS.back);
  ball(a, 18, cy - 1.6, 5.2, 5, HEAD_PALETTE);
  a.ellipse(10, cy + 3.4, 8.6, 3.2, COLORS.belly.m).ellipse(9, cy + 2.6, 5, 1.4, COLORS.belly.l);
  a.ellipse(20.5, cy + 1.6, 2.8, 2.4, COLORS.belly.m);
  beak(a, 22, cy, phase === 2 ? 1 : 0);
  eyeSide(a, 18, cy - 4, "open");
  tuft(a, 17, cy - 4, 1);
  flipper(a, 11, cy + 1, -90 - stroke, 8, COLORS.flipper);
  a.outline(COLORS.outline);
  return a;
}

/** Command. Draw the fallen penguin lying on its back (facing right): white belly up, feet in the air at the left, flippers flopped, crossed eyes. */
export function deadPenguin(a) {
  const cy = 23;
  a.rect(1, cy - 6, 4, 2, COLORS.feet.m).rect(1, cy - 6, 4, 1, COLORS.feet.l).rect(7, cy - 8, 4, 2, COLORS.feet.m).rect(7, cy - 8, 4, 1, COLORS.feet.l);
  a.rect(2, cy - 4, 2, 3, COLORS.back.d).rect(8, cy - 6, 2, 3, COLORS.back.d);
  ball(a, 10.5, cy, 9.6, 5.6, COLORS.back);
  ball(a, 19, cy + 0.6, 4.8, 4.6, HEAD_PALETTE);
  a.ellipse(10.5, cy - 1.4, 8, 3.4, COLORS.belly.m).ellipse(9, cy - 2.4, 4.6, 1.2, COLORS.belly.l);
  a.ellipse(20, cy + 1.4, 2.6, 2.4, COLORS.belly.m);
  a.poly([[22, cy], [26, cy + 1], [22, cy + 2.6]], COLORS.beak.m);
  eyeSide(a, 19, cy - 2, "dead");
  tuft(a, 18, cy - 1, 0);
  flipper(a, 12, cy + 1, 110, 7, COLORS.flipper);
  a.outline(COLORS.outline);
  return a;
}

/** Pure function. Pose parameters for run frame i (0..5): feet swing opposite each other, the head sways and the flippers pump. @example runPose(0).feet[0][0] // 9 */
export function runPose(i) {
  const t = (i / 6) * Math.PI * 2, swing = Math.cos(t), lift = Math.max(0, Math.sin(t)), lift2 = Math.max(0, -Math.sin(t));
  return {
    feet: [[Math.round(IDLE_FOOT_X[0] + 3 * swing), Math.round(lift * 2)], [Math.round(IDLE_FOOT_X[1] - 3 * swing), Math.round(lift2 * 2)]],
    headDx: Math.round(Math.sin(t)),
    near: {angle: Math.round(-40 + 28 * swing), len: 8}, far: {angle: Math.round(-40 - 28 * swing), len: 8}, lean: 1,
  };
}

/** Pure function. Pose parameters for idle frame i (0 or 1): frame 1 sinks one pixel (breathing) with the flippers lifted slightly. @example idlePose(1).dy // 1 */
export function idlePose(i) {
  return i === 0 ? {} : {dy: 1, belly: 1, near: {angle: 10, len: 8}, far: {angle: -10, len: 8}};
}

/** Pure function. Pose for the jump (flippers up, feet tucked, body stretched) and the fall (flippers out, feet dangling, eyes wide). @example airPose("jump").stretch // 2 */
export function airPose(name) {
  return name === "jump"
    ? {stretch: 2, near: {angle: 165, len: 9}, far: {angle: 150, len: 9}, feet: [[6, 3], [12, 2]], eye: "open", beakOpen: 0, lean: 0}
    : {stretch: 0, near: {angle: -125, len: 9}, far: {angle: 125, len: 9}, feet: [[5, 1], [13, 0]], eye: "wide", beakOpen: 1, lean: 2};
}

/** Query (draws a new image). A new empty player canvas. */
export const newCanvas = () => new PixelArt(CANVAS.w, CANVAS.h);

