/**
 * Icon painters of the biomes-and-enemies items (items.js registers the items; icons.js spreads BIOMES2_ICON_PAINTERS into its table).
 * Each painter takes (pixmap, icon hints {c1}, rng) and draws on a clipped 16 x 16 pixmap; icons.js adds the outline.
 */
import {darken, hex, lighten, ramp} from "../textures/color.js";

const WHITE = [255, 255, 255];

/** Command. Key: a round bow, a shaft and two teeth. */
function key(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 0.9);
  p.ellipse(5, 5, 3.4, 3.4, (nd, dx, dy) => nd > 0.55 ? sh[1] : nd < 0.12 ? [30, 24, 36] : dx < 0 && dy < 0 ? sh[4] : sh[3]);
  p.rect(7, 7, 2, 7, sh[3]); p.rect(7, 7, 1, 7, sh[4]); p.rect(8, 7, 1, 7, sh[1]);
  p.rect(9, 11, 3, 2, sh[2]); p.rect(9, 8, 2, 1, sh[2]);
  p.set(4, 3, WHITE);
}

/** Command. Round ring or link: a thick band with a hole. */
function ring(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 0.9);
  p.ellipse(8, 8, 6, 6, (nd, dx, dy) => nd > 0.78 ? sh[1] : nd < 0.34 ? null : dx < 0 && dy < 0 ? sh[4] : sh[3]);
  p.set(4, 4, WHITE);
}

/** Command. A flat page: a pale sheet with a folded corner and lines of ink. */
function page(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 0.8);
  p.rect(3, 2, 10, 12, sh[3]); p.rect(3, 2, 10, 1, sh[4]); p.rect(12, 2, 1, 12, sh[2]); p.rect(3, 13, 10, 1, sh[1]);
  p.rect(10, 2, 3, 3, sh[1]); p.rect(10, 2, 2, 2, sh[4]);
  for (const y of [6, 8, 10]) p.rect(5, y, 6 - (y === 10 ? 2 : 0), 1, darken(c, 0.6));
}

/** Command. Plate scrap: a dented steel shard with a rivet. */
function plate(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  p.ellipse(8, 8, 6, 5, (nd, dx, dy) => nd > 0.75 ? sh[1] : dy < -1 && dx < 1 ? sh[4] : dx > 2 ? sh[2] : sh[3]);
  p.rect(4, 7, 2, 2, sh[0]); p.set(4, 7, sh[4]); p.line(8, 4, 11, 7, sh[0]);
}

/** Command. Chip: a jagged flake with a light facet. */
function chip(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  for (let y = 3; y < 13; y++) { const hw = 5 - Math.abs(y - 7.5) * 0.7; for (let x = Math.round(8 - hw); x <= Math.round(8 + hw); x++) p.set(x, y, x < 8 - hw * 0.3 ? sh[4] : x > 8 + hw * 0.4 ? sh[1] : sh[3]); }
  p.set(6, 5, WHITE); p.set(11, 9, sh[0]);
}

/** Command. Snail shell: a spiral of rings. */
function shell(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  p.ellipse(8, 8, 6.4, 6, (nd, dx, dy) => nd > 0.8 ? sh[1] : Math.floor(Math.hypot(dx, dy) * 1.1) % 2 ? sh[2] : sh[4]);
  p.ellipse(8, 8, 1.4, 1.4, () => sh[0]);
  p.set(5, 5, WHITE);
}

/** Command. Eye: an almond with a bright iris. */
function eye(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  p.ellipse(8, 8, 7, 4, (nd, dx, dy) => nd > 0.8 ? sh[1] : dy > 0 ? sh[2] : sh[4]);
  p.ellipse(8, 8, 2.6, 2.6, (nd, dx, dy) => nd < 0.3 ? [24, 20, 40] : dx < 0 && dy < 0 ? lighten(c, 0.8) : sh[3]);
  p.set(7, 7, WHITE);
}

/** Command. Heart: two lobes and a point, glowing. */
function heart(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  p.ellipse(5.5, 6, 3.6, 3.4, (nd, dx, dy) => nd > 0.7 ? sh[2] : dx < 0 && dy < 0 ? sh[4] : sh[3]);
  p.ellipse(10.5, 6, 3.6, 3.4, (nd, dx, dy) => nd > 0.7 ? sh[1] : dx < 0 && dy < 0 ? sh[3] : sh[2]);
  for (let y = 7; y < 14; y++) { const hw = Math.max(0, 6 - (y - 7) * 0.9); for (let x = Math.round(8 - hw); x <= Math.round(8 + hw); x++) p.set(x, y, x < 8 ? sh[3] : sh[1]); }
  p.set(4, 4, WHITE); p.set(5, 4, lighten(c, 0.8));
}

export const BIOMES2_ICON_PAINTERS = {b2_key: key, b2_ring: ring, b2_page: page, b2_plate: plate, b2_chip: chip, b2_shell: shell, b2_eye: eye, b2_heart: heart};
