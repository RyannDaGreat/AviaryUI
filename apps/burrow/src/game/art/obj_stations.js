/**
 * Painters for crafting stations: workbench, furnace, anvil, alchemy bench, sawmill, loom, cogwright, ember forge, arcane desk.
 * Each takes (a, def, state) and draws into `a`; tiles keep one pixel of margin so the outline fits.
 */
import {pal, palOf, palFrom, finish, board, slab, ball, flame, flameColors, cog, gem, dots, shade, mix, rnd} from "./obj_kit.js";

const STONE = pal("#8a909c", "#5a6070", "#b4bac6");
const IRON = pal("#9a9fa8", "#5a5f68", "#c8ccd4");
const BRASS = pal("#d6a84c", "#8a6a2a", "#f6d98c");
const BRICK_W = 8, BRICK_H = 4;  // px of one brick in stone bodies

/** Command. A brick wall block: mortar background with offset rows of bricks, light on the top edge of each brick. */
function bricks(a, x, y, w, h, P, seed) {
  a.rect(x, y, w, h, P.x);
  for (let row = 0; row * BRICK_H < h; row++) {
    const off = (row % 2) * (BRICK_W / 2);
    for (let bx = -BRICK_W; bx < w; bx += BRICK_W) {
      const x0 = Math.max(x, x + bx + off), x1 = Math.min(x + w, x + bx + off + BRICK_W - 1), y0 = y + row * BRICK_H, tone = rnd(bx, row, seed);
      if (x1 <= x0) continue;
      const body = tone < 0.3 ? P.d : tone > 0.7 ? P.l : P.m;
      a.rect(x0, y0 + 1, x1 - x0, Math.min(BRICK_H - 1, y + h - y0 - 1), body);
      a.rect(x0, y0 + 1, x1 - x0, 1, tone > 0.7 ? mix(P.l, "#ffffff", 0.3) : P.l);
    }
  }
}

/** Command. Workbench, 2 x 1: thick plank top, two legs with a lower brace, a hammer and a saw on top. */
function workbench(a, def) {
  const P = palOf(def), M = IRON;
  a.rect(3, 9, 3, 7, P.d).rect(3, 9, 1, 7, P.m).rect(26, 9, 3, 7, P.d).rect(26, 9, 1, 7, P.m);
  a.rect(6, 12, 20, 2, P.x).rect(6, 12, 20, 1, P.d);
  board(a, 1, 5, 30, 5, P, 0);
  a.rect(2, 9, 28, 1, P.x);
  a.rect(6, 3, 5, 2, M.m).rect(6, 3, 5, 1, M.l).rect(11, 4, 8, 1, P.d);  // hammer: head and handle
  a.rect(22, 3, 7, 2, M.m).rect(22, 3, 7, 1, M.l);  // saw blade
  for (let x = 22; x < 29; x += 2) a.px(x, 5, M.d);
  finish(a, P);
}

/** Command. Furnace, 3 x 2: stone-brick body, a chimney, an arched mouth glowing orange with coals inside. */
function furnace(a, def) {
  const P = pal(def.c[0], shade(def.c[0], -0.38), shade(def.c[0], 0.3)), hot = flameColors(def.c[1]);
  bricks(a, 34, 1, 10, 10, P, 3);
  slab(a, 33, 0, 12, 2, P);
  bricks(a, 2, 8, 44, 23, P, 4);
  a.rect(2, 8, 44, 2, P.l).rect(2, 29, 44, 2, P.d);
  a.rect(13, 14, 22, 17, P.x).ellipse(24, 16, 11, 4, P.x);
  a.rect(15, 16, 18, 15, hot[0]).ellipse(24, 17, 9, 3, hot[0]);
  a.rect(17, 20, 14, 11, hot[1]).ellipse(24, 21, 7, 3, hot[1]);
  a.ellipse(24, 28, 5, 3, hot[2]);
  dots(a, 16, 24, 17, 6, "#ffb347", 7, 3);
  a.rect(13, 30, 22, 1, P.x);
  finish(a, P);
}

/** Command. Anvil, 2 x 1: a long horn on the left, a flat face, a narrow waist and a wide foot, with a light edge on top. */
function anvil(a, def) {
  const P = pal(def.c[0], def.c[1], shade(def.c[0], 0.35));
  a.poly([[1, 4], [9, 4], [9, 8], [5, 6]], P.m);
  slab(a, 7, 3, 22, 5, P);
  a.rect(8, 3, 20, 1, mix(P.l, "#ffffff", 0.4));
  a.poly([[11, 8], [24, 8], [22, 11], [13, 11]], P.d).rect(11, 8, 6, 3, P.m);
  slab(a, 8, 11, 18, 4, P);
  a.rect(8, 11, 18, 1, P.l);
  a.rect(25, 3, 3, 1, P.l).rect(27, 5, 2, 2, P.d);
  finish(a, P);
}

/** Command. Alchemy bench, 2 x 1: a dark wood table with a round flask, a tall vial and a bubbling beaker. Liquid colour is `def.c[1]`. */
function alchemyBench(a, def) {
  const P = palFrom(def.c[0]), glass = pal("#cfe8f0", "#7aa0b0", "#ffffff"), L = pal(def.c[1], shade(def.c[1], -0.4), shade(def.c[1], 0.5));
  a.rect(3, 11, 3, 5, P.d).rect(26, 11, 3, 5, P.d).rect(3, 11, 1, 5, P.m).rect(26, 11, 1, 5, P.m);
  board(a, 1, 9, 30, 3, P);
  ball(a, 8, 5, 3.4, 3.4, L);  // round flask
  a.rect(7, 0, 3, 3, glass.m).rect(7, 0, 1, 3, glass.l).rect(6, 0, 5, 1, glass.d);
  a.rect(15, 1, 3, 8, "#d8a0e8").rect(15, 1, 1, 8, "#f4d0ff").rect(17, 1, 1, 8, "#9a64b0").rect(15, 0, 3, 1, glass.d);  // tall vial
  a.rect(22, 3, 6, 6, glass.m).rect(22, 3, 1, 6, glass.l).rect(27, 3, 1, 6, glass.d).rect(22, 3, 6, 1, glass.d);  // beaker
  a.rect(23, 5, 4, 4, L.m).rect(23, 5, 4, 1, L.l);
  a.px(24, 2, L.l).px(26, 1, L.l).px(25, 0, L.l);  // bubbles
  finish(a, P);
}

/** Command. Sawmill, 3 x 3: a round saw blade half sunk in a table, a log on a carriage, a frame post and a crank wheel. */
function sawmill(a, def) {
  const P = palFrom(def.c[0]), M = pal(def.c[1], shade(def.c[1], -0.4), shade(def.c[1], 0.4));
  a.rect(37, 6, 5, 26, P.m).rect(37, 6, 2, 26, P.l).rect(41, 6, 1, 26, P.d).rect(30, 6, 12, 4, P.d).rect(30, 6, 12, 1, P.l);
  a.rect(4, 33, 4, 15, P.d).rect(40, 33, 4, 15, P.d).rect(4, 33, 1, 15, P.m).rect(40, 33, 1, 15, P.m);
  a.rect(8, 40, 32, 3, P.x).rect(8, 40, 32, 1, P.d);
  board(a, 1, 29, 46, 5, P);
  cog(a, 14, 20, 9, 12, M);
  a.rect(2, 28, 26, 2, P.l);
  a.ellipse(34, 22, 6, 5, P.d).ellipse(33, 21, 5, 4, P.m).ellipse(32, 20, 2.5, 2, P.l);  // log end
  a.rect(18, 25, 18, 1, P.x);
  dots(a, 3, 44, 12, 4, P.l, 6, 4);
  a.circle(45, 18, 2, M.m).px(45, 18, M.l).line(45, 20, 45, 28, M.d);  // crank
  finish(a, P);
}

/** Command. Loom, 3 x 2: two posts, a top and a bottom beam, cream warp threads, striped cloth woven at the bottom and a shuttle. */
function loom(a, def) {
  const P = palFrom(def.c[0]), T = pal(def.c[1], shade(def.c[1], -0.3), shade(def.c[1], 0.3));
  a.rect(4, 2, 4, 30, P.m).rect(4, 2, 1, 30, P.l).rect(7, 2, 1, 30, P.d).rect(40, 2, 4, 30, P.m).rect(40, 2, 1, 30, P.l).rect(43, 2, 1, 30, P.d);
  board(a, 2, 1, 44, 5, P);
  board(a, 6, 25, 36, 4, P);
  for (let x = 9; x < 40; x += 2) a.rect(x, 6, 1, 19, T.m).px(x, 6, T.l);
  const stripes = ["#c84a52", "#e8d0a0", "#4a7ac8", "#e8d0a0", "#c84a52"];
  stripes.forEach((c, i) => a.rect(9, 15 + i * 2, 30, 2, c));
  a.rect(9, 15, 30, 1, "#ffffff55");
  a.rect(12, 12, 10, 2, P.d).rect(12, 12, 10, 1, P.l).px(11, 13, P.m).px(22, 13, P.m);  // shuttle
  a.rect(2, 29, 44, 2, P.d);
  finish(a, P);
}

/** Command. Cogwright bench, 3 x 2: a brass table with two meshing cogs, a piston and a pressure dial. */
function cogwright(a, def) {
  const P = pal(def.c[0], def.c[1], shade(def.c[0], 0.4));
  a.rect(4, 23, 4, 9, P.d).rect(40, 23, 4, 9, P.d).rect(4, 23, 1, 9, P.m).rect(40, 23, 1, 9, P.m);
  board(a, 1, 19, 46, 5, P);
  cog(a, 14, 11, 7, 10, BRASS);
  cog(a, 28, 13, 5, 8, IRON);
  a.rect(36, 6, 8, 13, IRON.m).rect(36, 6, 3, 13, IRON.l).rect(43, 6, 1, 13, IRON.d).rect(38, 2, 4, 5, IRON.d).rect(39, 2, 1, 5, IRON.m);
  a.circle(40, 11, 2, "#f4f0e0").px(40, 11, "#c84a52").px(40, 10, "#c84a52");
  a.rect(18, 24, 12, 4, P.d).rect(19, 25, 10, 2, "#3a2a10").px(21, 25, "#ffd070").px(26, 26, "#ffd070");
  finish(a, P);
}

/** Command. Ember forge, 3 x 2: a dark red brick body, an open top with a heap of white-hot coals and flames, a hood and a glowing mouth. */
function emberForge(a, def) {
  const P = pal(def.c[0], shade(def.c[0], -0.45), shade(def.c[0], 0.4)), hot = flameColors(def.c[1]);
  bricks(a, 36, 0, 8, 14, P, 6);
  bricks(a, 2, 14, 44, 17, P, 7);
  slab(a, 0, 11, 48, 4, P);
  a.rect(5, 6, 28, 5, P.x).ellipse(19, 9, 14, 4, hot[0]).ellipse(19, 8, 11, 3, hot[1]).ellipse(19, 8, 6, 2, hot[2]);
  finish(a, P);
  flame(a, 10, 0, 12, 4, hot, 1); flame(a, 20, 0, 14, 5, hot, -1); flame(a, 29, 1, 11, 3.5, hot, 1);
  a.rect(12, 19, 24, 12, P.x).ellipse(24, 20, 12, 3, P.x).rect(14, 22, 20, 9, hot[0]).rect(16, 25, 16, 6, hot[1]).rect(19, 28, 10, 3, hot[2]);
  dots(a, 14, 22, 20, 8, hot[2], 6, 11);
}

/** Command. Arcane desk, 3 x 2: a dark purple desk with a glowing orb on a stand, an open book with lit runes and a rune panel. */
function arcaneDesk(a, def) {
  const P = palFrom(def.c[0]), G = pal(def.c[1], shade(def.c[1], -0.45), shade(def.c[1], 0.5));
  a.rect(4, 15, 4, 17, P.d).rect(40, 15, 4, 17, P.d).rect(4, 15, 1, 17, P.m).rect(40, 15, 1, 17, P.m);
  board(a, 1, 12, 46, 5, P);
  a.rect(8, 17, 32, 6, P.d).rect(8, 17, 32, 1, P.m);
  gem(a, 24, 21, 3, 3, G);
  a.rect(22, 9, 5, 3, P.x).rect(23, 8, 3, 1, P.d);  // orb stand
  ball(a, 24.5, 4.5, 4.5, 4.5, G);
  a.circle(23, 3, 1.3, "#ffffff");
  a.poly([[6, 11], [18, 8], [18, 12]], "#e8e0f0").poly([[18, 8], [30, 11], [18, 12]], "#cfc6dc").line(18, 8, 18, 12, P.x);
  a.px(9, 10, G.m).px(12, 10, G.m).px(21, 10, G.m).px(25, 10, G.m);
  a.rect(36, 6, 8, 6, P.x).rect(37, 7, 6, 4, P.d).px(39, 8, G.l).px(40, 9, G.l).px(38, 9, G.m);
  finish(a, P);
}

export const STATION_PAINTERS = {workbench, furnace, anvil, alchemy_bench: alchemyBench, sawmill, loom, cogwright, ember_forge: emberForge, arcane_desk: arcaneDesk};
