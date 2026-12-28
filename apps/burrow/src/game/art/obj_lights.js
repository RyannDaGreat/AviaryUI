/**
 * Painters for light objects: torches, candle, lanterns, chandelier, floor lamp, campfire. Each takes (a, def, state) and draws into `a`.
 * Flames are not outlined and use bright colours, so a lit object reads as lit even before the renderer's light shader adds its glow.
 */
import {pal, finish, post, flame, flameColors, shade, dots} from "./obj_kit.js";

const WOOD_LIGHT = 0.3, WOOD_DARK = -0.3;  // wood tones around a torch handle colour

/** Command. Wall torch: a wrapped head on a short handle with a flame in the colour of `def.c[0]`. */
function torch(a, def) {
  const P = pal(def.c[1], shade(def.c[1], WOOD_DARK), shade(def.c[1], WOOD_LIGHT));
  post(a, 7, 10, 2, 6, P);
  a.rect(6, 8, 4, 3, P.d).rect(6, 8, 4, 1, P.m).rect(6, 10, 4, 1, P.x);
  finish(a, P);
  const colors = flameColors(def.c[0]);
  flame(a, 8, 0, 10, 3.2, colors, 1);
  a.px(7, 8, colors[0]).px(8, 8, colors[0]);
}

/** Command. Candle on a small gold dish. */
function candle(a, def) {
  const wax = pal(def.c[0], shade(def.c[0], -0.3), "#ffffff"), dish = pal(def.c[1], shade(def.c[1], -0.4), shade(def.c[1], 0.4));
  a.rect(5, 14, 6, 2, dish.m).rect(5, 14, 6, 1, dish.l).rect(5, 15, 6, 1, dish.d).rect(6, 13, 4, 1, dish.m);
  post(a, 7, 8, 3, 6, wax);
  a.px(9, 9, wax.d).px(9, 10, wax.d);  // a drip
  a.px(8, 7, "#3a2a1a");  // wick
  finish(a, dish);
  flame(a, 8.5, 1, 6, 2, flameColors("#ffb347"));
}

/** Command. Hanging lantern, 1 x 2 tiles: chain, cap, a glass cage with a lit core, base. Glass colour is `def.c[0]`, the frame `def.c[1]`. */
function lantern(a, def) {
  const F = pal(def.c[1], shade(def.c[1], -0.4), shade(def.c[1], 0.4)), glow = flameColors(def.c[0]);
  for (let y = 0; y < 6; y += 2) a.rect(7, y, 2, 1, F.l).rect(8, y + 1, 1, 1, F.d);
  a.poly([[5, 9], [10, 9], [12, 7], [3, 7]], F.m).rect(3, 7, 10, 1, F.l);
  a.rect(3, 9, 10, 15, glow[0]).rect(5, 10, 6, 13, glow[1]).ellipse(8, 17, 2.4, 4.4, glow[2]);
  a.rect(3, 9, 1, 15, F.m).rect(12, 9, 1, 15, F.d).rect(7, 9, 2, 15, F.d);  // frame bars
  a.rect(7, 9, 1, 15, shade(def.c[0], -0.05));
  a.rect(3, 24, 10, 3, F.m).rect(3, 24, 10, 1, F.l).rect(3, 26, 10, 1, F.d);
  a.poly([[4, 27], [12, 27], [8, 30]], F.d);
  finish(a, F);
}

/** Command. Floor lamp, 1 x 3 tiles: a lit shade on a thin pole with a round base. */
function floorLamp(a, def) {
  const F = pal(def.c[1], shade(def.c[1], -0.4), shade(def.c[1], 0.4)), glow = flameColors(def.c[0]);
  a.rect(7, 18, 2, 27, F.m).rect(7, 18, 1, 27, F.l);
  a.rect(4, 44, 8, 3, F.m).rect(4, 44, 8, 1, F.l).rect(4, 46, 8, 1, F.d).rect(6, 43, 4, 1, F.d);
  a.poly([[5, 6], [11, 6], [14, 17], [2, 17]], glow[0]).poly([[6, 7], [10, 7], [12, 15], [4, 15]], glow[1]).ellipse(8, 12, 2, 3, glow[2]);
  a.rect(5, 5, 6, 1, F.m).rect(7, 3, 2, 2, F.d);
  a.rect(2, 17, 12, 1, F.d).rect(2, 16, 1, 1, glow[1]);
  finish(a, F);
  a.rect(3, 18, 10, 1, glow[2]);  // light spilling from under the shade
}

/** Command. Chandelier, 3 x 3 tiles: a chain, a hub, curved arms and four candles with flames. */
function chandelier(a, def) {
  const F = pal(def.c[1], shade(def.c[1], -0.4), shade(def.c[1], 0.4)), fl = flameColors(def.c[0]);
  for (let y = 0; y < 10; y += 2) a.rect(23, y, 2, 1, F.l).rect(24, y + 1, 1, 1, F.d);
  a.rect(22, 9, 4, 4, F.m).rect(22, 9, 2, 4, F.l).rect(23, 12, 2, 28, F.m).rect(23, 12, 1, 28, F.l);
  a.circle(24, 38, 3, F.m).rect(23, 40, 2, 3, F.d);
  const arm = (sign) => {
    a.line(24, 30, 24 + sign * 8, 33, F.d).line(24 + sign * 8, 33, 24 + sign * 16, 31, F.d).line(24 + sign * 16, 31, 24 + sign * 18, 25, F.d);
    a.line(24, 29, 24 + sign * 8, 32, F.m).line(24 + sign * 8, 32, 24 + sign * 16, 30, F.m).line(24 + sign * 16, 30, 24 + sign * 18, 24, F.m);
    a.line(24, 28, 24 + sign * 8, 31, F.l).line(24 + sign * 8, 31, 24 + sign * 16, 29, F.l);
  };
  arm(-1); arm(1);
  const candles = [[6, 22], [42, 22], [16, 27], [32, 27]];
  for (const [x, y] of candles) {
    a.rect(x - 2, y + 3, 5, 2, F.m).rect(x - 2, y + 3, 5, 1, F.l);
    a.rect(x - 1, y - 3, 3, 6, "#fff0d8").rect(x - 1, y - 3, 1, 6, "#ffffff").rect(x + 1, y - 3, 1, 6, "#d8c8a8");
    a.px(x, y - 4, "#3a2a1a");
  }
  finish(a, F);
  for (const [x, y] of candles) flame(a, x + 0.5, y - 10, 6, 2, fl);
}

/** Command. Campfire, 3 x 2 tiles: ring of stones, two crossed logs, glowing coals and three flames. */
function campfire(a, def) {
  const L = pal("#7a5232", "#4a3018", "#a07048"), S = pal("#8a8f9c", "#5a5f6c", "#b4b9c4"), fl = flameColors(def.c[0]);
  for (let i = 0; i < 6; i++) a.ellipse(7 + i * 7, 29, 4, 2.6, S.m).ellipse(6 + i * 7, 28, 2.4, 1.4, S.l).rect(9 + i * 7, 30, 3, 1, S.d);
  a.line(8, 27, 38, 20, L.d).line(8, 26, 38, 19, L.m).line(8, 25, 38, 18, L.m).line(8, 24, 38, 17, L.l);
  a.line(10, 20, 40, 27, L.d).line(10, 19, 40, 26, L.m).line(10, 18, 40, 25, L.m).line(10, 17, 40, 24, L.l);
  a.circle(39, 19, 2, L.l).circle(40, 27, 2, L.l).circle(9, 26, 2, L.l).circle(9, 19, 2, L.l);
  finish(a, L);
  flame(a, 17, 10, 16, 5, fl); flame(a, 31, 11, 15, 5, fl); flame(a, 24, 0, 24, 7, fl);
  dots(a, 14, 24, 20, 3, "#ffd070", 8, 5);
  dots(a, 14, 25, 20, 3, "#ff5a1a", 8, 6);
}

export const LIGHT_PAINTERS = {torch, candle, lantern, floor_lamp: floorLamp, chandelier, campfire};
