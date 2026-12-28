/**
 * Item icons of the arsenal (16 x 16 pixel art). A weapon's icon is its voxel model seen from the side (models.js); the ammunition is drawn
 * here. Plugs into icons.js as painters by icon kind (`arsenal`, `arsenal_ammo`); icons.js adds the outline.
 */
import {hex, lighten, darken} from "../textures/color.js";
import {paintModel} from "./models.js";

/** Command. A weapon: its model's side view. */
function weapon(p, ic) { paintModel(p, ic.style); }

/** Command. Ammunition, by style: a bundle of bolts, a rocket, a shell, a cell. */
function ammo(p, ic) {
  const c = hex(ic.c1), a = hex(ic.c2), hi = lighten(c, 0.3), lo = darken(c, 0.35);
  if (ic.style === "heavy_bolt") {
    for (const [x, y] of [[2, 4], [4, 7], [6, 10]]) { p.rect(x, y, 9, 1, c); p.rect(x + 9, y, 2, 1, hi); p.rect(x, y - 1, 2, 1, a); p.rect(x, y + 1, 2, 1, a); }
  } else if (ic.style === "seeker_rocket") {
    p.rect(3, 6, 8, 4, c); p.rect(3, 6, 8, 1, hi); p.rect(3, 9, 8, 1, lo); p.rect(11, 7, 2, 2, a); p.set(13, 7, a);
    p.rect(2, 4, 2, 2, lo); p.rect(2, 10, 2, 2, lo); p.rect(1, 7, 2, 2, [255, 200, 90]);
  } else if (ic.style === "cluster_shell") {
    p.rect(4, 3, 8, 10, c); p.rect(4, 3, 8, 1, hi); p.rect(4, 12, 8, 1, lo); p.rect(4, 7, 8, 2, a); p.rect(6, 1, 4, 2, lo);
  } else {
    p.rect(5, 2, 6, 12, c); p.rect(5, 2, 1, 12, hi); p.rect(10, 2, 1, 12, lo); p.rect(6, 4, 4, 8, a); p.rect(7, 1, 2, 1, lo); p.rect(7, 6, 2, 4, lighten(a, 0.5));
  }
}

/** Painters by icon kind, merged into icons.js PAINTERS. */
export const ARSENAL_ICON_PAINTERS = {arsenal: weapon, arsenal_ammo: ammo};
