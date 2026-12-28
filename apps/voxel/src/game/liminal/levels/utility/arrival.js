/**
 * The arrival corridor: a short concrete corridor on the arrival storey. At its west end stands a heavy steel door (the portal back to the
 * Maintenance Chasm sits in it); its east end opens on the parking deck. Drawn over the lattice. A Command (writes through the column).
 */
import {FLOORS, ARRIVAL, ARRIVAL_STOREY} from "./terrain.js";

/** Free rows inside the corridor, and the rows of its shell above the floor (the free rows plus the roof). */
const HEIGHT = 4, SHELL = HEIGHT + 1;
/** The z range of the door and the corridor's free width (the shell walls stand on both sides of it). */
const DOOR_Z = [-1, 1];
/** Spacing of the ceiling lights along the corridor (blocks), and the first one's distance from the door. */
const LIGHT_EVERY = 4, LIGHT_FROM = 3;

/**
 * Query. The portal of the heavy door: the cells where it stands.
 *
 * @example portalCells().x // -53
 */
export const portalCells = () => ({x: ARRIVAL.x0, z0: DOOR_Z[0], z1: DOOR_Z[1], y0: FLOORS[ARRIVAL_STOREY] + 1, y1: FLOORS[ARRIVAL_STOREY] + 3});

/** Command. Draws the corridor into the column. */
export function drawArrival(c, ids) {
  const F = FLOORS[ARRIVAL_STOREY], {x0, x1, z0, z1} = ARRIVAL, p = portalCells();
  c.box(x0, F + 1, z0, x1, F + SHELL, z1, ids.conc); // the shell
  c.box(x0 + 1, F + 1, DOOR_Z[0], x1, F + HEIGHT, DOOR_Z[1], 0); // the corridor, open at its east end
  c.box(p.x, p.y0, p.z0, p.x, p.y1, p.z1, ids.portal);
  c.box(p.x, p.y1 + 1, p.z0, p.x, F + HEIGHT, p.z1, ids.plate); // the door's lintel
  c.box(x0 + 1, F, DOOR_Z[0], x0 + 1, F, DOOR_Z[1], ids.stripe); // a hazard-striped threshold
  for (let x = x0 + LIGHT_FROM; x < x1; x += LIGHT_EVERY) c.box(x, F + SHELL, 0, x, F + SHELL, 0, x === x0 + LIGHT_FROM + LIGHT_EVERY ? ids.fluoroDead : ids.fluoro);
  c.set(x1 - 1, F + HEIGHT, DOOR_Z[0], ids.exitX);
}
