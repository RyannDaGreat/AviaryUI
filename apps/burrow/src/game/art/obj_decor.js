/**
 * Painters for decor with four looks (tile state 0..3): banner, painting, statue, vase, trophy and boss trophy.
 * Looks match the style items in data/items/furniture.js (blue, green and gold banners; frost, dune and deep paintings; penguin, jelly and star statues; gold, green and rose vases).
 */
import {PixelArt, pal, palOf, palFrom, finish, board, slab, ball, cog, flame, flameColors, erase, dots, shade, mix} from "./obj_kit.js";

const GOLD = pal("#e8c050", "#a8802a", "#fff0a0");
const BANNER_CLOTH = [null, "#4a7ac8", "#5aa050", "#e0b840"];  // state 0 uses the tile colour
const BANNER_TRIM = ["#e8d070", "#e8f0f8", "#ece4b0", "#8a5a2a"];
const PICTURE_W = 40, PICTURE_H = 24;  // the canvas of a painting, inside its frame
const STAR_POINTS = 5, STAR_INNER = 0.42;  // a star statue: five points, inner radius as a share of the outer one
const VASE_COLORS = [null, "#e8c050", "#4aa060", "#e0709a"];  // state 0 uses the tile colour
const VASE_PROFILE = [[6, 4], [7, 4], [8, 2.6], [9, 2.6], [10, 2.6], [11, 3], [12, 4], [13, 5], [14, 6], [15, 6.6], [16, 7], [17, 7], [18, 7], [19, 7], [20, 7], [21, 6.6], [22, 6.2], [23, 5.6], [24, 5], [25, 4.4], [26, 3.8], [27, 3.4], [28, 3.4], [29, 4.4], [30, 4.8], [31, 4.8]];  // [row, half width] from lip to foot

/** Command. Banner, 1 x 3: a rod with knobs, a hanging cloth with a swallowtail end, trim bands and a diamond emblem. Four colours by state. */
function banner(a, def, state) {
  const cloth = palFrom(BANNER_CLOTH[state] ?? def.c[0]), trim = BANNER_TRIM[state], wood = pal("#8a5a32", "#5c3b22", "#b0804a");
  a.poly([[3, 2], [13, 2], [13, 41], [8, 36], [3, 41]], cloth.m);
  a.rect(3, 2, 2, 38, cloth.l).rect(11, 2, 2, 38, cloth.d).poly([[3, 39], [5, 39], [5, 40], [3, 41]], cloth.l);
  a.rect(3, 4, 10, 2, trim).rect(3, 30, 10, 1, trim);
  a.poly([[8, 10], [12, 17], [8, 24], [4, 17]], trim).poly([[8, 12], [10, 17], [8, 22], [6, 17]], cloth.d).px(8, 17, trim);
  board(a, 1, 0, 14, 3, wood);
  a.rect(0, 0, 2, 3, GOLD.m).rect(14, 0, 2, 3, GOLD.m);
  finish(a, cloth);
}

/** Pure function. Sky, sun, two hill colours and a tree/accent colour per painting style. @example PAINTING_SCENES[1].sky // "#cfe4f4" */
export const PAINTING_SCENES = [
  {sky: null, sun: "#ffe890", far: "#5a9a4a", near: "#7ac05a", accent: "#3a7a30", sunX: 33},
  {sky: "#cfe4f4", sun: "#f4faff", far: "#aac0d8", near: "#f4f8fc", accent: "#2f6a5a", sunX: 10},
  {sky: "#f0c070", sun: "#e8523a", far: "#d9a050", near: "#e8c070", accent: "#a8662a", sunX: 20},
  {sky: "#161a30", sun: null, far: "#2a3050", near: "#1c2038", accent: "#5fd4ff", sunX: 0},
];

/** Command. The picture inside a painting frame, drawn on its own w x h canvas: sky, sun, two layers of hills. */
function paintScene(w, h, s, def) {
  const a = new PixelArt(w, h), horizon = Math.round(h * 0.62);
  a.fill(s.sky ?? def.c[1]);
  if (s.sky) for (let r = 0; r < h / 2; r += 3) a.rect(0, r, w, 1, mix(s.sky, "#ffffff", 0.08));
  if (s.sun) a.circle(s.sunX, 6, 3.4, s.sun).circle(s.sunX - 1, 5, 1.6, mix(s.sun, "#ffffff", 0.5));
  a.ellipse(12, horizon + 5, 20, 9, s.far).ellipse(34, horizon + 6, 18, 8, s.far);
  a.ellipse(20, horizon + 9, 24, 8, s.near).ellipse(36, horizon + 10, 14, 6, shade(s.near, -0.1));
  a.rect(0, horizon + 8, w, h - horizon - 8, s.near);
  return a;
}

/** Command. Small scene objects for each painting state (a tree, a snowy pine, a cactus, glowing mushrooms) at (x, y). */
function paintingFeature(a, x, y, state) {
  const FOLIAGE = ["#2f7a30", "#2f6a5a", "#4f9a4a"];
  if (state === 0) { a.rect(x + 7, y + 11, 2, 6, "#6a4222"); a.circle(x + 8, y + 9, 4.2, FOLIAGE[0]).circle(x + 7, y + 8, 2.4, "#4f9a3a"); }
  if (state === 1) { a.poly([[x + 8, y + 3], [x + 12, y + 10], [x + 4, y + 10]], FOLIAGE[1]).poly([[x + 8, y + 7], [x + 13, y + 15], [x + 3, y + 15]], FOLIAGE[1]).rect(x + 7, y + 15, 2, 3, "#5c3b22").rect(x + 7, y + 4, 2, 1, "#ffffff").rect(x + 5, y + 8, 3, 1, "#ffffff"); }
  if (state === 2) { a.rect(x + 7, y + 6, 3, 11, "#4f9a4a").rect(x + 4, y + 9, 3, 2, "#4f9a4a").rect(x + 4, y + 7, 2, 3, "#4f9a4a").rect(x + 7, y + 6, 1, 11, "#74c068"); }
  if (state === 3) for (const [dx, dy, r] of [[3, 15, 3], [10, 12, 4.4], [17, 16, 2.6]]) { a.rect(x + dx - 1, y + dy, 2, 6, "#cfd8ff"); a.ellipse(x + dx, y + dy, r, r * 0.7, "#5fd4ff"); a.px(x + dx - 1, y + dy - 1, "#ffffff"); }
}

/** Command. Painting, 3 x 2: a wood frame with a gold inner line around one of four scenes (meadow, frost, dunes, deep cave). */
function painting(a, def, state) {
  const P = palFrom(def.c[0]), scene = PAINTING_SCENES[state];
  board(a, 1, 1, 46, 30, P);
  const picture = paintScene(PICTURE_W, PICTURE_H, scene, def);
  paintingFeature(picture, 16, 3, state);
  if (state === 3) dots(picture, 0, 0, PICTURE_W, 14, "#8aa0ff", 6, 9);
  a.blit(picture, 4, 4).frame(3, 3, PICTURE_W + 2, PICTURE_H + 2, GOLD.m).px(3, 3, GOLD.l);
  finish(a, P);
}

/** Command. A stone figure for statue state 0: a robed digger with a pickaxe leaning on its shoulder. */
function statueFigure(a, S) {
  a.poly([[11, 17], [21, 17], [24, 36], [8, 36]], S.m).poly([[11, 17], [16, 17], [15, 36], [8, 36]], S.l).poly([[17, 17], [21, 17], [24, 36], [18, 36]], S.d);
  ball(a, 16, 11, 5, 5, S);
  a.rect(11, 9, 10, 2, S.d).rect(13, 12, 6, 1, S.x);
  a.rect(25, 9, 2, 27, S.d).rect(25, 9, 1, 27, S.m).poly([[19, 7], [27, 5], [32, 9], [27, 8]], S.l);
}

/** Command. A stone penguin for statue state 1: round body, belly, flippers, head, a small beak. */
function statuePenguin(a, S) {
  ball(a, 16, 25, 8, 12, S);
  a.ellipse(17, 27, 5, 9, S.l).ellipse(17.5, 28, 3.4, 7, mix(S.l, "#ffffff", 0.3));
  a.ellipse(8, 25, 2.2, 7, S.d).ellipse(24, 25, 2.2, 7, S.d);
  ball(a, 16, 11, 6, 5.6, S);
  a.poly([[21, 11], [26, 12], [21, 14]], S.l).px(18, 9, S.x).px(19, 9, S.x);
  a.rect(10, 36, 5, 1, S.d).rect(18, 36, 5, 1, S.d);
}

/** Command. A stone jelly for statue state 2: a dome with a flat base, two eyes, a small smirk and a curl on top. */
function statueJelly(a, S) {
  a.ellipse(16, 28, 10, 9, S.d).ellipse(15.5, 27.5, 9, 8.2, S.m).rect(6, 28, 20, 8, S.m).rect(6, 28, 3, 8, S.l).rect(23, 28, 3, 8, S.d);
  a.ellipse(12, 21, 3.4, 2.4, S.l);
  a.rect(11, 26, 2, 3, S.x).rect(19, 26, 2, 3, S.x).line(13, 31, 15, 32, S.x).line(15, 32, 19, 31, S.x).px(20, 30, S.x);
  ball(a, 16, 16, 2.6, 2.6, S);
}

/** Command. A stone star for statue state 3: a five-point star with light and dark facets on a short column. */
function statueStar(a, S) {
  const cx = 16, cy = 17, outer = 12, inner = outer * STAR_INNER, tip = i => [cx + Math.cos(-Math.PI / 2 + i * Math.PI * 2 / STAR_POINTS) * outer, cy + Math.sin(-Math.PI / 2 + i * Math.PI * 2 / STAR_POINTS) * outer];
  const valley = i => [cx + Math.cos(-Math.PI / 2 + (i + 0.5) * Math.PI * 2 / STAR_POINTS) * inner, cy + Math.sin(-Math.PI / 2 + (i + 0.5) * Math.PI * 2 / STAR_POINTS) * inner];
  a.rect(14, 28, 4, 8, S.d).rect(14, 28, 1, 8, S.m);
  for (let i = 0; i < STAR_POINTS; i++) {
    a.poly([[cx, cy], valley((i + STAR_POINTS - 1) % STAR_POINTS), tip(i)], S.l);  // left facet of each point
    a.poly([[cx, cy], tip(i), valley(i)], S.d);  // right facet
  }
}

/** Command. Statue, 2 x 3: a stone plinth with a figure: a digger (state 0), a penguin, a jelly or a star. */
function statue(a, def, state) {
  const S = palOf(def);
  [statueFigure, statuePenguin, statueJelly, statueStar][state](a, S);
  slab(a, 6, 36, 20, 4, S);
  slab(a, 3, 40, 26, 7, S);
  a.rect(3, 40, 26, 1, S.l);
  finish(a, S);
}

/** Command. Vase, 1 x 2: a lipped neck, a round belly and a foot; a trim band and a diamond. Colours by state: blue, gold, green, rose. */
function vase(a, def, state) {
  const V = palFrom(VASE_COLORS[state] ?? def.c[0]), trim = state === 1 ? GOLD.d : def.c[1];
  for (const [y, hw] of VASE_PROFILE) {
    const x0 = Math.round(8 - hw), w = Math.round(hw * 2);
    a.rect(x0, y, w, 1, V.m).rect(x0, y, Math.min(2, w), 1, V.l).rect(x0 + w - 2, y, 2, 1, V.d);
  }
  a.rect(5, 13, 6, 1, trim).rect(3, 26, 10, 1, trim).rect(3, 22, 10, 1, V.d);
  a.poly([[8, 17], [10, 19], [8, 21], [6, 19]], trim);
  a.rect(5, 6, 6, 1, state === 1 ? GOLD.l : def.c[1]);
  finish(a, V);
}

/** Pure function. The boss emblem index of a trophy tile and state: `trophy` holds emblems 0..3, `trophy_b` 4..6. @example trophyEmblem("trophy_b", 1) // 5 */
export const trophyEmblem = (key, state) => (key === "trophy_b" ? 4 : 0) + state;

/** Emblems on trophy plaques, each (a) => draws on a 32 x 32 image: eye, burrowing maw, bee, frozen heart, cog, flame, crown, plain cup. */
const EMBLEMS = [
  a => { a.ellipse(16, 16, 9, 5, GOLD.m).ellipse(16, 16, 8, 4, "#fff0b8").circle(16, 16, 3.6, "#c8602a").circle(16, 16, 1.8, "#2a1a10").px(14, 14, "#ffffff"); },
  a => { a.circle(16, 16, 9, GOLD.m).circle(16, 16, 6.4, "#2a1a10"); for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; a.poly([[16 + Math.cos(t - 0.3) * 6.6, 16 + Math.sin(t - 0.3) * 6.6], [16 + Math.cos(t + 0.3) * 6.6, 16 + Math.sin(t + 0.3) * 6.6], [16 + Math.cos(t) * 2.6, 16 + Math.sin(t) * 2.6]], "#fff0b8"); } },
  a => { a.ellipse(11, 11, 4, 6, "#f4ecc8").ellipse(21, 11, 4, 6, "#f4ecc8").ellipse(16, 17, 4, 7, GOLD.m); for (const y of [14, 18, 22]) a.rect(12, y, 8, 2, "#3a2a10"); a.px(15, 11, "#2a1a10").px(17, 11, "#2a1a10"); },
  a => { const I = pal("#9ee8ff", "#477f96", "#ffffff"); a.circle(12, 13, 5, I.m).circle(20, 13, 5, I.m).poly([[7, 15], [25, 15], [16, 25]], I.m); a.poly([[16, 12], [16, 25], [7, 15]], I.l).poly([[16, 12], [25, 15], [16, 25]], I.d).px(11, 11, "#ffffff"); },
  a => { cog(a, 16, 16, 7, 8, GOLD); },
  a => { flame(a, 16, 5, 19, 6.5, flameColors("#ff7a3a"), 2); },
  a => { const V = pal("#b08aff", "#5a3a9a", "#e0c8ff"); a.poly([[6, 22], [6, 10], [11, 15], [16, 8], [21, 15], [26, 10], [26, 22]], GOLD.m).rect(6, 20, 20, 4, GOLD.d).rect(6, 20, 20, 1, GOLD.l).px(16, 12, V.l).px(11, 18, V.m).px(21, 18, V.m).px(16, 22, V.l); },
  a => { a.poly([[9, 8], [23, 8], [21, 17], [11, 17]], GOLD.m).rect(9, 8, 14, 1, GOLD.l).rect(14, 17, 4, 5, GOLD.d).rect(10, 22, 12, 3, GOLD.m).rect(10, 22, 12, 1, GOLD.l).rect(6, 10, 3, 5, GOLD.d).rect(23, 10, 3, 5, GOLD.d); },  // a plain cup (the unused fourth `trophy_b` state)
];

/** Command. Trophy, 2 x 2: a wood plaque with a gold border and a boss emblem. `trophy` states 0..3 and `trophy_b` states 0..2 pick the emblem. */
function trophy(a, def, state) {
  const P = pal("#8a5a32", "#4a2e18", "#b0804a");
  board(a, 3, 2, 26, 28, P);
  for (const [x, y] of [[3, 2], [28, 2], [3, 29], [28, 29]]) erase(a, x, y);  // rounded corners
  a.frame(5, 4, 22, 24, def.c[0]);
  a.rect(6, 5, 20, 22, "#2a1a14");
  EMBLEMS[trophyEmblem(def.key, state)](a);
  finish(a, P);
}

export const DECOR_PAINTERS = {banner, painting, statue, vase, trophy};
