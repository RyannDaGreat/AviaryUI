/**
 * Armour overlays for the digger penguin: one 24 x 30 image per armour item (`armor:<key>`), transparent except the piece, aligned to the idle pose.
 * Head pieces sit on the head and leave the eye and beak free; body pieces cover the front of the chest (the near flipper stays visible behind the back);
 * leg pieces are a band around the hips (the orange feet stay visible, so run frames still read). Each set has a look (shape and decoration) in SET_LOOKS.
 */
import {PixelArt, shade} from "./pixel.js";
import {BODY, HEAD, CANVAS} from "./penguin_body.js";
import {cog, flame, flameColors} from "./obj_kit.js";

const OUTLINE_SHADE = -0.62;
const CHEST_ROWS = [14, 23], HIP_ROWS = [24, 27];  // body-piece rows and leg-piece rows
const CHEST_FRONT_X = 10;  // body pieces start here so the near flipper shows behind
const BAND_PERIOD = 3;  // rows per carapace band
const GOLD = "#ffd23a";

/** Pure function. A palette {m, d, l, x, o} from an icon palette [main, dark, light]. @example armorPalette(["#d98a4e", "#a85f2c", "#f0a874"]).m // "#d98a4e" */
export const armorPalette = ([m, d, l]) => ({m, d, l, x: shade(d, -0.3), o: shade(d, OUTLINE_SHADE)});

/**
 * Pure function. Half width of an ellipse at pixel row y (0 when the row is outside it).
 *
 * @example ellipseHalfWidth(10, 5, 5, 10) // 4.97 (cy 10, ry 5, rx 5, row 10: nearly the full 5)
 * @example ellipseHalfWidth(10, 5, 5, 20) // 0
 */
export function ellipseHalfWidth(cy, ry, rx, y) {
  const t = (y + 0.5 - cy) / ry;
  return Math.abs(t) >= 1 ? 0 : rx * Math.sqrt(1 - t * t);
}

/**
 * Command. Fill the rows y0..y1 of an ellipse (clipped to xMin <= x <= xMax), every pixel coloured by `paint(x, y, edge)`; `edge` is -1 on the left rim, 1 on the right rim, 0 inside.
 */
function ellipseRows(a, e, y0, y1, xMin, paint, xMax = Infinity) {
  for (let y = y0; y <= y1; y++) {
    const hw = ellipseHalfWidth(e.cy, e.ry, e.rx, y);
    if (hw <= 0) continue;
    const left = Math.round(e.cx - hw), right = Math.round(e.cx + hw) - 1;
    for (let x = Math.max(left, xMin); x <= Math.min(right, xMax); x++) a.px(x, y, paint(x, y, x === left ? -1 : x === right ? 1 : 0));
  }
}

/** Pure function. The standard rim shading of a piece: light on the left rim and top row, dark on the right rim. */
const rimPaint = (P, topRow) => (x, y, edge) => (edge < 0 || y === topRow ? P.l : edge > 0 ? P.d : P.m);

/** Command. Outline a finished piece in its dark colour. */
function finishPiece(a, P) {
  return a.outline(P.o);
}

// ---------------------------------------------------------------- head pieces
const DOME_CX = HEAD.cx, DOME_RX = HEAD.rx + 0.4, DOME_BASE = 7;  // helmet domes sit on the head: centre column, half width, last row

/** Command. A dome over the top of the head from row `top` to DOME_BASE. */
function dome(a, P, top = 1) {
  const e = {cx: DOME_CX, cy: DOME_BASE, rx: DOME_RX, ry: DOME_BASE - top + 0.5};
  ellipseRows(a, e, top, DOME_BASE, 0, rimPaint(P, top));
  a.rect(Math.round(DOME_CX - DOME_RX), DOME_BASE, Math.round(DOME_RX * 2) - 1, 1, P.d);
}

const FACE_X = 13;  // pieces that cover the back of the head stop at this column so the eye and cheek stay free

/** Command. The back of the head and neck covered: used by hoods and cowls. */
function backCover(a, P) {
  ellipseRows(a, {...HEAD}, DOME_BASE + 1, 14, 0, (x, y, edge) => (edge < 0 ? P.l : x > 10 ? P.d : P.m), FACE_X);
  a.rect(8, 13, 5, 2, P.d);
}

const HEAD_SHAPES = {
  hood(a, P) { dome(a, P, 2); backCover(a, P); a.rect(14, 6, 5, 1, P.d); },
  cap(a, P) { dome(a, P, 3); a.rect(15, 7, 5, 1, P.d).rect(15, 6, 4, 1, P.m); },
  helm(a, P) { dome(a, P, 2); a.rect(7, 6, 12, 1, P.d); ellipseRows(a, {...HEAD}, 8, 12, 0, (x, y, edge) => (edge < 0 ? P.l : P.m), 9); a.px(9, 10, P.d); },
  circlet(a, P) { a.rect(7, 5, 11, 2, P.m).rect(7, 5, 11, 1, P.l).rect(7, 6, 11, 1, P.d); a.rect(6, 6, 1, 2, P.d); },
  visor(a, P) { dome(a, P, 2); a.rect(7, 6, 12, 1, P.d); a.poly([[14, 7], [19, 7], [19, 10], [15, 10]], P.m).rect(14, 7, 5, 1, P.l).rect(15, 8, 4, 1, "#e8f4ff").rect(15, 10, 4, 1, P.d); ellipseRows(a, {...HEAD}, 8, 12, 0, (x, y, edge) => (edge < 0 ? P.l : P.m), 9); },
  cowl(a, P) { dome(a, P, 3); backCover(a, P); a.poly([[7, 4], [10, 0], [14, 3]], P.m).line(10, 1, 10, 4, P.l); a.rect(14, 6, 5, 1, P.x); },
  mask(a, P) { dome(a, P, 3); a.rect(7, 6, 12, 1, P.d); a.rect(14, 11, 5, 3, P.l).rect(14, 11, 1, 3, P.m).rect(17, 13, 2, 1, P.d).px(16, 12, P.x); ellipseRows(a, {...HEAD}, 8, 11, 0, (x, y, edge) => (edge < 0 ? P.l : P.m), 9); },
};

/** Command. A small leaf cluster on a head piece. */
const leafDeco = a => { a.rect(10, 0, 3, 2, "#52b043").px(10, 0, "#8ee070").rect(13, 1, 2, 1, "#2f7a30").px(12, 2, "#2f7a30"); };

const HEAD_DECOS = {
  none() {},
  leaf: leafDeco,
  rivet(a, P) { a.px(9, 4, P.l).px(16, 4, P.l); a.rect(11, 2, 3, 1, P.l); },
  crest(a, P) { a.poly([[9, 3], [12, 0], [14, 3]], P.d).rect(12, 0, 2, 4, P.m).px(12, 0, P.l); },
  gem(a) { a.rect(16, 4, 2, 2, "#7ae8ff").px(16, 4, "#ffffff"); a.rect(10, 4, 2, 1, "#7ae8ff"); },
  plume(a) { a.poly([[8, 3], [4, 1], [6, 0], [11, 2]], GOLD).line(5, 1, 8, 2, "#fff0a0"); },
  horns(a, P) { a.poly([[7, 4], [4, 1], [5, 0], [9, 3]], P.l).poly([[15, 4], [18, 1], [18, 0], [13, 3]], P.m); },
  star(a) { a.px(17, 4, "#ffffff").px(16, 4, "#b8e0ff").px(18, 4, "#b8e0ff").px(17, 3, "#b8e0ff").px(17, 5, "#b8e0ff"); },
  antenna(a, P) { a.line(10, 3, 8, 1, P.d).line(13, 3, 15, 1, P.d).rect(7, 0, 2, 2, "#ffe890").rect(15, 0, 2, 2, "#ffe890"); },
  ice(a) { a.poly([[8, 4], [7, 1], [10, 3]], "#d8f8ff").poly([[11, 3], [12, 0], [14, 3]], "#ffffff").poly([[14, 4], [17, 1], [17, 5]], "#9ee8ff"); },
  gear(a) { cog(a, 12, 2, 2.4, 6, {m: "#e6b25c", d: "#a8832e", l: "#f6d18c", x: "#6a4a1a"}); },
  flame(a) { flame(a, 12, 0, 6, 2.4, flameColors("#ff7a3a"), -1); },
  crown(a) { a.poly([[7, 4], [7, 1], [9, 3], [11, 0], [13, 3], [15, 1], [17, 4]], "#e0c8ff").rect(7, 3, 10, 1, "#b08aff").px(11, 1, "#ffffff"); },
};

/** Command. Paint a head piece: shape, then decoration, then outline. */
function paintHead(a, P, [shape, deco]) {
  HEAD_SHAPES[shape](a, P);
  HEAD_DECOS[deco ?? "none"](a, P);
  finishPiece(a, P);
}

// ---------------------------------------------------------------- body pieces
/** Command. Fill the chest rows of the body ellipse, front part only, coloured by `paint(x, y, edge)`. */
const front = (a, P, paint) => ellipseRows(a, BODY, CHEST_ROWS[0], CHEST_ROWS[1], CHEST_FRONT_X, paint);

const BODY_SHAPES = {
  jerkin(a, P) { front(a, P, rimPaint(P, CHEST_ROWS[0])); a.rect(CHEST_FRONT_X, 21, 10, 2, P.x).rect(17, 21, 2, 2, GOLD); },
  mail(a, P) { front(a, P, (x, y, edge) => (edge > 0 ? P.d : (x + y) % 2 ? P.m : P.d)); a.rect(CHEST_FRONT_X, 14, 10, 1, P.l); a.rect(CHEST_FRONT_X, 22, 10, 1, P.x); },
  plate(a, P) { front(a, P, rimPaint(P, CHEST_ROWS[0])); a.rect(15, 15, 1, 8, P.d).rect(12, 17, 1, 1, P.l).rect(18, 17, 1, 1, P.l); a.ellipse(9, 15, 3.2, 2.6, P.m).ellipse(8.5, 14.5, 2, 1.4, P.l).rect(6, 17, 6, 1, P.d); a.rect(CHEST_FRONT_X, 22, 10, 1, P.x); },
  robe(a, P) { front(a, P, rimPaint(P, CHEST_ROWS[0])); a.line(11, 14, 19, 22, P.l).line(11, 15, 19, 23, P.d); a.rect(CHEST_FRONT_X, 22, 10, 2, P.l).rect(CHEST_FRONT_X, 23, 10, 1, P.d); },
  carapace(a, P) { front(a, P, (x, y, edge) => ((y - CHEST_ROWS[0]) % BAND_PERIOD === BAND_PERIOD - 1 ? P.x : edge < 0 ? P.l : edge > 0 ? P.d : P.m)); a.ellipse(9, 15, 3, 2.4, P.m).ellipse(8.5, 14.5, 1.6, 1.2, P.l); },
  coat(a, P) { front(a, P, rimPaint(P, CHEST_ROWS[0])); a.rect(CHEST_FRONT_X, 14, 10, 2, "#f4f8ff").rect(CHEST_FRONT_X, 16, 10, 1, "#c8d8e8"); a.px(15, 18, P.x).px(15, 21, P.x); a.rect(CHEST_FRONT_X, 22, 10, 1, "#f4f8ff"); },
};

const BODY_DECOS = {
  none() {},
  leaf(a) { a.px(13, 17, "#52b043").px(14, 18, "#52b043").px(16, 19, "#8ee070").px(12, 19, "#2f7a30"); },
  gear(a) { cog(a, 15, 18, 3, 6, {m: "#e6b25c", d: "#a8832e", l: "#f6d18c", x: "#6a4a1a"}); },
  flame(a) { flame(a, 14, 17, 7, 2.6, flameColors("#ff7a3a")); a.rect(CHEST_FRONT_X, 23, 10, 1, "#ff7a3a"); },
  gem(a) { a.poly([[15, 16], [17, 18], [15, 21], [13, 18]], "#b08aff").px(15, 17, "#ffffff"); },
};

/** Command. Paint a body piece: shape, decoration, outline. */
function paintBody(a, P, [shape, deco]) {
  BODY_SHAPES[shape](a, P);
  BODY_DECOS[deco ?? "none"](a, P);
  finishPiece(a, P);
}

// ---------------------------------------------------------------- leg pieces
/** Command. Fill the hip rows of the body ellipse, full width, coloured by `paint(x, y, edge)`. */
const hips = (a, P, paint) => ellipseRows(a, BODY, HIP_ROWS[0], HIP_ROWS[1], 0, paint);

const LEG_SHAPES = {
  wrap(a, P) { hips(a, P, (x, y, edge) => (y === HIP_ROWS[0] ? P.l : y === HIP_ROWS[1] ? P.d : edge > 0 ? P.d : P.m)); a.px(8, 26, P.x).px(14, 25, P.x); },
  plates(a, P) { hips(a, P, (x, y, edge) => (y === HIP_ROWS[0] ? P.l : y === HIP_ROWS[1] ? P.x : x % 4 === 0 ? P.d : edge > 0 ? P.d : P.m)); a.px(6, 25, P.l).px(10, 25, P.l).px(14, 25, P.l); },
  segments(a, P) { hips(a, P, (x, y, edge) => ((y + (x >> 1)) % 2 ? P.d : edge < 0 ? P.l : P.m)); },
};

/** Command. Paint a leg piece: a band around the hips in a shape. */
function paintLegs(a, P, [shape]) {
  LEG_SHAPES[shape](a, P);
  finishPiece(a, P);
}

/** Pure function. Look of each armour set: [shape, decoration] for the head, body and legs pieces, by item `set`. @example SET_LOOKS.copper.head // ["cap", "rivet"] */
export const SET_LOOKS = {
  hazel: {head: ["hood", "leaf"], body: ["jerkin", "leaf"], legs: ["wrap"]},
  copper: {head: ["cap", "rivet"], body: ["mail"], legs: ["plates"]},
  ferrite: {head: ["helm", "crest"], body: ["plate"], legs: ["plates"]},
  silvane: {head: ["circlet", "gem"], body: ["robe"], legs: ["wrap"]},
  aurel: {head: ["visor", "plume"], body: ["plate"], legs: ["plates"]},
  gloom: {head: ["cowl"], body: ["mail"], legs: ["plates"]},
  chitin: {head: ["mask", "horns"], body: ["carapace"], legs: ["segments"]},
  comet: {head: ["hood", "star"], body: ["robe"], legs: ["wrap"]},
  hivesteel: {head: ["helm", "antenna"], body: ["plate"], legs: ["plates"]},
  rimesteel: {head: ["helm", "ice"], body: ["coat"], legs: ["plates"]},
  cogmetal: {head: ["helm", "gear"], body: ["plate", "gear"], legs: ["plates"]},
  emberite: {head: ["cowl", "flame"], body: ["robe", "flame"], legs: ["plates"]},
  null: {head: ["helm", "crown"], body: ["plate", "gem"], legs: ["plates"]},
};

const PAINTERS = {head: paintHead, body: paintBody, legs: paintLegs};

/**
 * Query (draws a new image). The overlay for one armour item on the 24 x 30 player canvas.
 *
 * @param {{key: string, set: string, slot: "head" | "body" | "legs", icon: {c: string[]}}} item an armour item from data/items.js
 * @returns {PixelArt} 24 x 30 RGBA, transparent except the piece
 */
export function drawArmorPiece(item) {
  const look = SET_LOOKS[item.set];
  if (!look) throw new Error(`no armour look for set "${item.set}" (item ${item.key})`);
  const painter = PAINTERS[item.slot];
  if (!painter) throw new Error(`unknown armour slot "${item.slot}" (item ${item.key})`);
  const a = new PixelArt(CANVAS.w, CANVAS.h);
  painter(a, armorPalette(item.icon.c), look[item.slot]);
  return a;
}

