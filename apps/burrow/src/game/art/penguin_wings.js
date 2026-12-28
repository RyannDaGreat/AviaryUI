/**
 * Wings for the digger penguin: two flap frames (0 up, 1 down) per wings item, `wings:<key>_0` and `_1`, on a 32 x 30 canvas.
 * The scene draws wings behind the body with the same pivot as the body (canvas x = 12, bottom row), so the body centre is column 12 here and the wings
 * hang from the back shoulder at (SHOULDER_X, SHOULDER_Y). Only the 12 px left of the pivot are free behind the body, so the wing is one fan
 * of feathers (or one membrane or plate set) that reaches up and back, or hangs down and back.
 */
import {PixelArt, shade, mix} from "./pixel.js";
import {hash2} from "../rng.js";
import {flame, flameColors, cog} from "./obj_kit.js";

export const WING_CANVAS = {w: 32, h: 30};
const SHOULDER_X = 6, SHOULDER_Y = 16;  // where the wings start, on the back of the body
const OUTLINE_SHADE = -0.6;
const TONE_MIX = 0.6;  // how far the second feather tone moves from the main toward the light colour
const DEG = Math.PI / 180;

/** Pure function. A palette {m, d, l, o} from an icon palette [main, dark, light]. @example wingPalette(["#ffffff", "#808080", "#ffffff"]).d // "#808080" */
export const wingPalette = ([m, d, l]) => ({m, d, l, o: shade(d, OUTLINE_SHADE)});

/**
 * Pure function. Points of one feather: a tapered blade from (x, y) along `angle` degrees (screen angle: 0 right, 90 down, 180 left, -90 up).
 *
 * @example featherPoints(0, 0, 0, 10, 4).length // 7
 */
export function featherPoints(x, y, angle, len, width) {
  const t = angle * DEG, dx = Math.cos(t), dy = Math.sin(t), nx = -dy, ny = dx, at = (k, side) => [x + dx * len * k + nx * side * width / 2, y + dy * len * k + ny * side * width / 2];
  return [at(0, 0.3), at(0.5, 1), at(0.88, 0.8), at(1, 0), at(0.88, -0.8), at(0.5, -1), at(0, -0.3)];
}

/** Command. One feather: a filled blade of colour `c` inside a dark outline, so feathers that overlap show as separate bands. */
function feather(a, x, y, angle, len, width, c, edge) {
  a.poly(featherPoints(x, y, angle, len + 1, width + 2), edge);
  a.poly(featherPoints(x, y, angle, len, width), c);
}

/**
 * Pure function. The feathers of a fan: `count` feathers spread from angle `from` to `to`, length from `minLen` (first) to `maxLen` (last).
 *
 * @example fanFeathers({from: 0, to: 90, count: 3, minLen: 6, maxLen: 10}) // [{angle: 0, len: 6}, {angle: 45, len: 8}, {angle: 90, len: 10}]
 */
export function fanFeathers({from, to, count, minLen, maxLen}) {
  return Array.from({length: count}, (_, i) => {
    const k = count === 1 ? 0 : i / (count - 1);
    return {angle: from + (to - from) * k, len: minLen + (maxLen - minLen) * k};
  });
}

/** Pure function. Fan layout for a frame: wing up (frame 0, feathers reach up and back) or down (frame 1, feathers hang down and back). @example wingFan(0).from // -172 */
export function wingFan(frame) {
  return frame === 0 ? {from: -172, to: -100, count: 5, minLen: 6, maxLen: 14} : {from: 172, to: 118, count: 5, minLen: 6, maxLen: 12};
}

const TIPS = {
  round() {},
  shard(a, x, y, angle, P) { const t = angle * DEG; a.poly([[x + Math.cos(t) * 1, y + Math.sin(t) * 1 - 1], [x + Math.cos(t) * 4, y + Math.sin(t) * 4], [x + 1, y + 1]], "#ffffff"); },
  flame(a, x, y) { flame(a, x, y - 3, 4, 1.4, flameColors("#ff8a3a")); },
  ragged(a, x, y, angle, P, seed) { for (let k = 0; k < 4; k++) a.px(x + (hash2(k, 1, seed) % 5) - 2, y + (hash2(k, 2, seed) % 5) - 2, k % 2 ? P.l : "#ffffff"); },
};

/** Command. A fan of feathers in one wing, longest first so the short inner ones lie on top; feathers alternate between two tones. `tip` names a decoration at each feather end (TIPS). */
function featherWing(a, fan, root, P, {width, tip = "round", seed = 0}) {
  const list = fanFeathers(fan).reverse(), light = mix(P.m, P.l, TONE_MIX);
  list.forEach((f, i) => feather(a, root.x, root.y, f.angle, f.len, width, i % 2 ? light : P.m, P.o));
  for (const f of list) {
    const x = Math.round(root.x + Math.cos(f.angle * DEG) * f.len), y = Math.round(root.y + Math.sin(f.angle * DEG) * f.len);
    TIPS[tip](a, x, y, f.angle, P, seed + Math.round(f.angle));
  }
}

/** Command. An insect wing: a long translucent ellipse tilted along `angle` with dark veins and a bright edge. */
function membrane(a, root, angle, len, width, P) {
  const t = angle * DEG, cx = root.x + Math.cos(t) * len / 2, cy = root.y + Math.sin(t) * len / 2, n = Math.ceil(len);
  for (let i = 0; i <= n; i++) {
    const k = i / n, r = Math.sin(Math.PI * Math.pow(k, 0.7)) * width / 2, px = root.x + Math.cos(t) * len * k, py = root.y + Math.sin(t) * len * k;
    a.ellipse(px, py, Math.max(0.6, r), Math.max(0.6, r), mix(P.m, "#ffffff", 0.25));
  }
  a.line(root.x, root.y, Math.round(root.x + Math.cos(t) * len), Math.round(root.y + Math.sin(t) * len), P.d);
  for (const k of [0.35, 0.6, 0.8]) {
    const px = root.x + Math.cos(t) * len * k, py = root.y + Math.sin(t) * len * k;
    a.line(Math.round(px), Math.round(py), Math.round(px - Math.sin(t) * width * 0.4), Math.round(py + Math.cos(t) * width * 0.4), P.d);
    a.line(Math.round(px), Math.round(py), Math.round(px + Math.sin(t) * width * 0.4), Math.round(py - Math.cos(t) * width * 0.4), P.d);
  }
}

/** Command. A clockwork wing: hinged brass plates in a fan, rivets, and a small cog at the root. */
function plates(a, fan, root, P) {
  for (const f of fanFeathers(fan).reverse()) {
    const pts = featherPoints(root.x, root.y, f.angle, f.len, 5.2);
    a.poly([pts[0], pts[1], pts[5], pts[6]].concat([[pts[3][0], pts[3][1]]]), P.m);
    a.poly([pts[1], pts[2], pts[3], pts[4], pts[5]], P.m);
    a.line(Math.round(pts[1][0]), Math.round(pts[1][1]), Math.round(pts[3][0]), Math.round(pts[3][1]), P.l);
    a.line(Math.round(pts[5][0]), Math.round(pts[5][1]), Math.round(pts[3][0]), Math.round(pts[3][1]), P.d);
    a.px(Math.round(root.x + Math.cos(f.angle * DEG) * f.len * 0.7), Math.round(root.y + Math.sin(f.angle * DEG) * f.len * 0.7), "#fff0c0");
  }
}

/** Pure function. How each wings item is drawn, by item key: wing kind, feather width, tip style. */
export const WING_LOOKS = {
  finch_wings: {kind: "feather", width: 6, tip: "round"},
  galewings: {kind: "feather", width: 4.4, tip: "round", longer: 2},
  honeycomb_wings: {kind: "membrane"},
  rimeplume_wings: {kind: "feather", width: 5.6, tip: "shard"},
  clockwork_wings: {kind: "plates"},
  phoenix_wings: {kind: "feather", width: 6, tip: "flame"},
  voidpinions: {kind: "feather", width: 5, tip: "ragged"},
};

/** Command. Paint one wing (near or far) of an item in a frame. */
function paintWing(a, look, fan, root, P, key) {
  const longer = look.longer ?? 0, bigFan = {...fan, maxLen: fan.maxLen + longer};
  if (look.kind === "membrane") {
    const f = fanFeathers({...fan, count: 2});
    f.forEach(({angle, len}, i) => membrane(a, root, angle, len + 2 + (1 - i) * 2, 6 - i, P));
  } else if (look.kind === "plates") plates(a, fan, root, P);
  else featherWing(a, bigFan, root, P, {width: look.width, tip: look.tip, seed: key.length});
}

/**
 * Query (draws a new image). One flap frame of a wings item.
 *
 * @param {{key: string, icon: {c: string[]}}} item a wings item from data/items.js
 * @param {0 | 1} frame 0 wings raised, 1 wings lowered
 * @returns {PixelArt} 32 x 30 RGBA, body centre at column 12
 */
export function drawWings(item, frame) {
  const look = WING_LOOKS[item.key];
  if (!look) throw new Error(`no wing look for item ${item.key}`);
  const P = wingPalette(item.icon.c), a = new PixelArt(WING_CANVAS.w, WING_CANVAS.h), root = {x: SHOULDER_X, y: SHOULDER_Y};
  paintWing(a, look, wingFan(frame), root, P, item.key);
  a.outline(P.o);
  if (look.kind === "plates") cog(a, root.x, root.y, 2.6, 6, {m: "#e6b25c", d: "#a8832e", l: "#f6d18c", x: "#6a4a1a"});
  return a;
}
