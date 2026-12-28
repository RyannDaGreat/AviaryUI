/**
 * The catwalk across the chasm: a four-wide steel grating from the gallery's terrace to the slab's door opening, 140 blocks of it hanging over a drop of
 * two hundred. Rails on both sides, a concrete tread every few blocks (so it is not all see-through), a lamp on a post every twenty.
 * A Command (writes blocks through the column).
 */
import {B} from "../../frame.js";
import {PLATEAU as P, CHASM_SLAB} from "./terrain.js";

/** The catwalk's x range (4 wide), and its z range: from the terrace's rail to the slab face. */
export const CATWALK = {x: [-2, 1], z: [54, CHASM_SLAB.z0 - 1]};
/** Spacing (blocks) of the solid treads and of the lamps. */
const TREAD = 5, LAMP = 20;

/** Command. Draws the part of the catwalk inside the column. */
export function drawCatwalk(c) {
  const {x: [xa, xb], z: [za, zb]} = CATWALK;
  if (!c.hits(xa - 2, za, xb + 2, zb)) return;
  const grate = B("iron_grating"), tread = B("concrete_panel"), rail = B("lim_rail_z"), lamp = B("lim_fluoro_dim"), post = B("lim_stop_post"), beam = B("iron_plate");
  for (let z = za; z <= zb; z++) {
    c.box(xa, P, z, xb, P, z, z % TREAD === 0 ? tread : grate);
    c.set(xa - 1, P + 1, z, rail); c.set(xb + 1, P + 1, z, rail);
    if (z % TREAD === 0) c.box(xa, P - 1, z, xb, P - 1, z, beam); // a cross beam under every tread
    if (z % LAMP === 0) { c.set(xa - 1, P + 1, z, post); c.set(xa - 1, P + 2, z, post); c.set(xa - 1, P + 3, z, lamp); }
  }
  c.box(xa + 1, P - 1, za, xb - 1, P - 1, zb, beam); // a keel along the middle
}
