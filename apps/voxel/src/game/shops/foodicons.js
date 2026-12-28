/**
 * Food icons of the shops' goods (16 x 16 pixel art), by item key. They join the table of `food()` in icons.js; icons.js adds the outline.
 * Each painter takes the item's colour `ic.c1` and paints one shape: sweets on a stick or in a wrapper, a jar, a pie, a tart, a fish, a sausage, a mug, a cup.
 */
import {hex, lighten, darken} from "../textures/color.js";

const STICK = [206, 176, 130], GLASS = [214, 232, 240], LID = [150, 104, 60], CRUST = [196, 140, 74], PLATE = [226, 220, 206], STEAM = [236, 240, 244];
const WHITE = [255, 255, 255], MUG = [168, 120, 74], CUP = [232, 226, 214], SKIN = [150, 104, 70];

/** Command. A round sweet on a short stick, with a shine. */
function lollipop(p, ic) {
  const c = hex(ic.c1);
  p.line(8, 9, 8, 14, STICK);
  p.ellipse(8, 6, 5, 5, (nd, dx, dy) => nd > 0.78 ? darken(c, 0.25) : nd > 0.34 && nd < 0.5 ? lighten(c, 0.3) : dx < -1 && dy < -1 ? lighten(c, 0.5) : c);
}

/** Command. A clear crystal on a short string. */
function rockCandy(p, ic) {
  const c = hex(ic.c1);
  p.rect(5, 6, 6, 7, c); p.rect(6, 4, 4, 2, lighten(c, 0.3)); p.rect(5, 6, 2, 7, lighten(c, 0.5)); p.rect(10, 6, 1, 7, darken(c, 0.2));
  p.line(8, 1, 8, 4, STICK); p.set(7, 8, WHITE); p.set(7, 9, WHITE);
}

/** Command. A drop of amber with a bright edge. */
function honeyDrop(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(8, 10, 4.5, 4.5, (nd, dx, dy) => nd > 0.75 ? darken(c, 0.3) : dx < -1 && dy < 0 ? lighten(c, 0.5) : c);
  p.rect(7, 4, 2, 3, c); p.set(7, 3, lighten(c, 0.3));
}

/** Command. A wrapped sweet: a lump between two twisted ends. */
function toffee(p, ic) {
  const c = hex(ic.c1);
  p.rect(5, 6, 6, 5, c); p.rect(5, 6, 6, 1, lighten(c, 0.3)); p.rect(5, 10, 6, 1, darken(c, 0.3));
  for (const [x0, x1] of [[1, 4], [11, 14]]) { p.rect(x0, 5, 4, 2, PLATE); p.rect(x0, 10, 4, 2, PLATE); p.line(x0, 7, x1, 9, PLATE); }
}

/** Command. A glass jar of honey with a cork lid. */
function jar(p, ic) {
  const c = hex(ic.c1);
  p.rect(4, 5, 8, 9, GLASS); p.rect(5, 7, 6, 6, c); p.rect(5, 7, 2, 6, lighten(c, 0.35)); p.rect(10, 7, 1, 6, darken(c, 0.25)); p.rect(4, 3, 8, 2, LID); p.rect(4, 3, 8, 1, lighten(LID, 0.3));
}

/** Command. A round pie with a lattice top and steam holes. */
function pie(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(8, 10, 7, 3.4, (nd, dx, dy) => dy > 0 ? darken(CRUST, 0.35) : null);
  p.ellipse(8, 8.5, 7, 4.2, (nd, dx, dy) => nd > 0.7 ? (dy < 0 ? lighten(c, 0.25) : c) : (dx + dy) % 3 === 0 ? darken(c, 0.2) : dx < -1.5 && dy < 0 ? lighten(c, 0.2) : c);
  p.set(8, 7, darken(c, 0.5)); p.set(6, 9, darken(c, 0.5)); p.set(10, 9, darken(c, 0.5));
}

/** Command. A fruit tart: a fluted crust holding bright fruit. */
function tart(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(8, 10, 7, 3.6, (nd, dx, dy) => dy > 0 ? darken(CRUST, 0.35) : null);
  p.ellipse(8, 8.5, 7, 4.2, (nd, dx, dy) => nd > 0.72 ? (dy < 0 ? lighten(CRUST, 0.2) : CRUST) : dx < -1.5 && dy < 0 ? lighten(c, 0.3) : c);
  for (const [x, y] of [[6, 7], [9, 8], [11, 9], [5, 9], [8, 10]]) { p.set(x, y, lighten(c, 0.45)); p.set(x + 1, y, darken(c, 0.25)); }
}

/** Command. A smoked fish seen from the side: oval body, tail, eye, dark stripe. */
function fish(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(7, 8, 6, 3.4, (nd, dx, dy) => nd > 0.8 ? darken(c, 0.3) : dy > 1 ? lighten(c, 0.3) : c);
  p.rect(12, 5, 2, 7, darken(c, 0.15)); p.rect(14, 4, 1, 9, darken(c, 0.15)); p.set(3, 7, [30, 24, 20]);
  p.line(5, 8, 11, 8, darken(c, 0.4));
}

/** Command. A sausage: a long curved link with a tied end and a shine. */
function sausage(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(8, 8, 7, 2.8, (nd, dx, dy) => nd > 0.75 ? darken(c, 0.3) : dy < -0.5 ? lighten(c, 0.35) : c);
  p.set(1, 8, SKIN); p.set(14, 8, SKIN); p.set(0, 7, SKIN); p.set(15, 9, SKIN);
}

/** Command. A mug with a handle and a foam head. */
function mug(p, ic) {
  const c = hex(ic.c1);
  p.rect(3, 5, 8, 9, MUG); p.rect(3, 5, 2, 9, lighten(MUG, 0.25)); p.rect(10, 5, 1, 9, darken(MUG, 0.3));
  p.rect(3, 4, 8, 2, c); p.rect(3, 3, 8, 1, STEAM);
  p.rect(11, 7, 3, 1, MUG); p.rect(13, 7, 1, 5, MUG); p.rect(11, 11, 3, 1, MUG);
}

/** Command. A small cup on a saucer, green tea in it and a curl of steam. */
function cup(p, ic) {
  const c = hex(ic.c1);
  p.rect(3, 7, 8, 6, CUP); p.rect(4, 7, 6, 2, c); p.rect(3, 7, 2, 6, lighten(CUP, 0.2)); p.rect(10, 7, 1, 6, darken(CUP, 0.2));
  p.rect(11, 8, 2, 1, CUP); p.rect(12, 8, 1, 3, CUP); p.rect(11, 10, 2, 1, CUP); p.rect(2, 13, 10, 1, PLATE);
  for (const [x, y] of [[6, 5], [7, 3], [6, 1]]) p.set(x, y, STEAM);
}

/** Command. A bone-shaped biscuit. */
function treat(p, ic) {
  const c = hex(ic.c1);
  p.rect(5, 6, 6, 4, c); p.rect(5, 6, 6, 1, lighten(c, 0.3));
  for (const [x, y] of [[4, 5], [4, 9], [11, 5], [11, 9]]) p.rect(x, y, 2, 2, c);
}

/** Food icon painters by item key (icons.js `food` table). */
export const SHOP_FOOD = {
  lollipop_red: lollipop, lollipop_lime: lollipop, lollipop_blue: lollipop, rock_candy: rockCandy, honey_drop: honeyDrop, toffee,
  honey: jar, meat_pie: pie, fruit_tart: tart, smoked_fish: fish, sausage, cider: mug, herbal_tea: cup, pet_treat: treat,
};
