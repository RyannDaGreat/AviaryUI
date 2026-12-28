/**
 * Painters for crystals, altars and shrines: heart crystal, star crystal, altar, sovereign altar, warden brazier, shrine obelisk, sunstone fountain.
 * These are lit objects: glow colours (`def.c[1]` or the tile colour) are bright and not outlined.
 */
import {pal, palOf, palFrom, finish, slab, ball, flame, flameColors, paintWithin, curve, path, dots, shade, mix} from "./obj_kit.js";

const ROCK = pal("#7b8290", "#5a6070", "#969dab");
const WATER_SAP = ["#ffd870", "#fff2b0", "#ffffff"];  // fountain liquid: body, bright, spark
const FOUNTAIN_RAYS = 8;  // rays around the sunstone
const FOUNTAIN_ARC_STEPS = 10;  // line segments in one sap arc

/** Command. Small rocks around the foot of a crystal, from x0 to x1 on the bottom rows. */
function rockBase(a, x0, x1, y) {
  for (let x = x0; x < x1; x += 5) ball(a, x + 2, y - (x % 3), 3.2, 2.6, ROCK);
}

/** Command. Heart crystal, 2 x 2: a faceted red heart over a small pile of rocks. */
function heartCrystal(a, def) {
  const P = palOf(def);
  rockBase(a, 3, 28, 29);
  a.circle(11, 11, 6, P.m).circle(21, 11, 6, P.m).poly([[5, 13], [27, 13], [16, 26]], P.m).rect(8, 11, 16, 4, P.m);
  paintWithin(a, t => {
    t.poly([[16, 7], [3, 9], [3, 17], [16, 27]], P.l);
    t.poly([[16, 12], [30, 9], [30, 17], [16, 27]], P.d);
    t.poly([[16, 7], [16, 27], [14, 24], [14, 12]], P.m).circle(9, 9, 2.6, "#ffd0d4").px(8, 8, "#ffffff").px(9, 8, "#ffffff");
    t.line(16, 8, 16, 26, P.x);
  });
  finish(a, P);
}

/** Command. Star crystal, 2 x 2: three tall blue prisms with light and dark faces and a four-point glint on top. */
function starCrystal(a, def) {
  const P = palOf(def);
  rockBase(a, 3, 28, 29);
  const prism = (x0, x1, top, bottom) => {
    const mid = (x0 + x1) / 2;
    a.poly([[x0, top + 6], [mid, top], [x1, top + 6], [x1, bottom], [x0, bottom]], P.m);
    a.poly([[x0, top + 6], [mid, top], [mid, bottom], [x0, bottom]], P.l);
    a.poly([[mid, top], [x1, top + 6], [x1, bottom], [mid, bottom]], P.d);
    a.rect(Math.round(mid) - 1, top + 6, 1, bottom - top - 8, mix(P.l, P.m, 0.5));
  };
  prism(12, 20, 2, 26); prism(4, 11, 10, 27); prism(21, 28, 12, 27);
  a.px(8, 6, "#ffffff").px(8, 5, P.l).px(8, 7, P.l).px(7, 6, P.l).px(9, 6, P.l);
  finish(a, P);
}

/** Command. Altar, 3 x 2: three stone layers with glowing runes, two small corner posts with lit gems and a pale flame in the middle. */
function altar(a, def) {
  const S = palFrom(def.c[0]), glow = pal(def.c[1], shade(def.c[1], -0.4), "#ffffff");
  slab(a, 1, 23, 46, 8, S);
  slab(a, 5, 14, 38, 9, S);
  slab(a, 2, 10, 44, 4, S);
  a.rect(3, 10, 42, 1, S.l);
  for (const x of [4, 40]) { slab(a, x, 3, 4, 7, S); a.rect(x + 1, 4, 2, 2, glow.m).px(x + 1, 4, "#ffffff"); }
  for (const x of [11, 23, 35]) a.rect(x, 17, 3, 1, glow.m).rect(x + 1, 17, 1, 4, glow.m).px(x, 20, glow.m);
  a.line(8, 26, 14, 26, S.x).line(34, 28, 40, 28, S.x).px(24, 26, S.x);
  finish(a, S);
  flame(a, 24, 0, 11, 4, flameColors(def.c[1]));
  a.rect(11, 17, 3, 1, glow.l).rect(23, 17, 3, 1, glow.l).rect(35, 17, 3, 1, glow.l);
}

/** Command. A curved horn: a thick line through a control point, light on top. */
function horn(a, from, ctrl, to, P) {
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t, x = Math.round(u * u * from[0] + 2 * u * t * ctrl[0] + t * t * to[0]), y = Math.round(u * u * from[1] + 2 * u * t * ctrl[1] + t * t * to[1]), w = Math.round(4 - 3 * t);
    a.rect(x - Math.floor(w / 2), y, w, 3, P.m).px(x - Math.floor(w / 2), y, P.l);
  }
}

/** Command. Sovereign altar, 4 x 3: three dark steps, a tapering pillar with a glowing violet orb, two curved horns and glowing runes. */
function sovereignAltar(a, def) {
  const S = pal(def.c[0], shade(def.c[0], -0.5), shade(def.c[0], 0.5)), G = pal(def.c[1], shade(def.c[1], -0.45), "#ffffff");
  slab(a, 1, 40, 62, 7, S); slab(a, 6, 33, 52, 8, S); slab(a, 12, 25, 40, 9, S);
  a.poly([[26, 9], [37, 9], [41, 26], [22, 26]], S.m).poly([[26, 9], [31, 9], [31, 26], [22, 26]], S.l).poly([[32, 9], [37, 9], [41, 26], [32, 26]], S.d);
  horn(a, [14, 26], [4, 22], [6, 5], S);
  horn(a, [50, 26], [60, 22], [58, 5], S);
  for (const x of [20, 31, 43]) a.poly([[x, 35], [x + 2, 37], [x, 39], [x - 2, 37]], G.m).px(x, 37, "#ffffff");
  a.rect(31, 12, 2, 11, G.m).poly([[32, 15], [35, 18], [32, 21], [29, 18]], G.m).px(32, 18, "#ffffff");
  finish(a, S);
  ball(a, 31.5, 5, 4.4, 4.4, G);
  a.px(30, 3, "#ffffff");
  dots(a, 2, 2, 60, 22, G.l, 5, 17);
}

/** Command. Warden brazier, 2 x 3: a dark iron bowl on a column and a wide foot, with three big flames and rising embers. */
function wardenBrazier(a, def) {
  const P = pal(def.c[0], shade(def.c[0], -0.45), shade(def.c[0], 0.4)), fire = flameColors(def.c[1]);
  slab(a, 6, 42, 20, 5, P);
  slab(a, 12, 30, 8, 12, P);
  a.rect(10, 38, 12, 2, P.d).rect(10, 38, 12, 1, P.l);
  a.poly([[2, 19], [30, 19], [25, 30], [7, 30]], P.m).poly([[2, 19], [10, 19], [10, 30], [7, 30]], P.l).poly([[22, 19], [30, 19], [25, 30], [22, 30]], P.d);
  a.ellipse(16, 19, 14, 2.6, P.l).ellipse(16, 19.5, 12, 1.8, P.x);
  a.rect(8, 23, 16, 1, P.d);
  finish(a, P);
  flame(a, 16, 0, 22, 7, fire, 2); flame(a, 8, 6, 14, 4.5, fire, -1); flame(a, 24, 7, 13, 4, fire, 1);
  dots(a, 5, 0, 22, 8, fire[1], 5, 4);
}

/** Command. Shrine obelisk, 3 x 5: two stone steps, a tall tapering shaft with glowing rune marks and a gem inset, and a pyramid tip glowing at the top. */
function shrineObelisk(a, def) {
  const S = palFrom(def.c[0]), G = pal(def.c[1], shade(def.c[1], -0.45), "#ffffff");
  slab(a, 2, 72, 44, 7, S); slab(a, 7, 65, 34, 8, S);
  a.poly([[14, 66], [34, 66], [30, 14], [18, 14]], S.m).poly([[14, 66], [24, 66], [24, 14], [18, 14]], S.l).poly([[24, 66], [34, 66], [30, 14], [24, 14]], S.d);
  a.poly([[18, 14], [30, 14], [24, 2]], S.m).poly([[18, 14], [24, 14], [24, 2]], S.l).poly([[24, 14], [30, 14], [24, 2]], S.d);
  finish(a, S);
  for (let y = 20; y < 62; y += 9) {
    a.rect(20, y, 3, 1, G.m).rect(21, y, 1, 4, G.m).px(20, y + 3, G.m);
    a.rect(26, y + 4, 3, 1, G.m).px(28, y + 5, G.m).px(26, y + 6, G.m);
  }
  a.poly([[24, 33], [27, 37], [24, 41], [21, 37]], G.m).px(24, 37, "#ffffff");
  a.px(24, 3, G.m).px(24, 4, "#ffffff").px(23, 6, G.m).px(24, 7, G.l).px(25, 6, G.m);
}

/** Command. Sunstone fountain, 2 x 3: a gold basin on a column, a glowing sun gem with rays on top, golden sap falling in two arcs. */
function sunstoneFountain(a, def) {
  const S = palOf(def);
  slab(a, 2, 40, 28, 7, S); slab(a, 4, 35, 24, 6, S);
  a.ellipse(16, 36, 11, 2, WATER_SAP[0]).ellipse(16, 36, 8, 1.2, WATER_SAP[1]);
  slab(a, 13, 24, 6, 12, S);
  slab(a, 9, 21, 14, 4, S);
  ball(a, 16, 11, 6.5, 6.5, pal("#ffd23a", "#c87a10", "#fff08a"));
  finish(a, S);
  for (let i = 0; i < FOUNTAIN_RAYS; i++) {
    const t = i * Math.PI * 2 / FOUNTAIN_RAYS, c = i % 2 ? WATER_SAP[0] : WATER_SAP[1];
    a.line(Math.round(16 + Math.cos(t) * 9), Math.round(11 + Math.sin(t) * 9), Math.round(16 + Math.cos(t) * 11.5), Math.round(11 + Math.sin(t) * 11.5), c);
  }
  a.circle(14, 9, 1.6, "#ffffff");
  for (const mirrorX of [false, true]) {
    const pts = curve([14, 17], [3, 18], [5, 35], FOUNTAIN_ARC_STEPS).map(([x, y]) => [mirrorX ? a.w - 1 - x : x, y]);
    path(a, pts, WATER_SAP[1]);
    path(a, pts.map(([x, y]) => [x + (mirrorX ? -1 : 1), y]), WATER_SAP[0]);
  }
}

export const ALTAR_PAINTERS = {heartcrystal: heartCrystal, starcrystal: starCrystal, altar, sovereign_altar: sovereignAltar, warden_brazier: wardenBrazier, shrine_obelisk: shrineObelisk, sunstone_fountain: sunstoneFountain};
