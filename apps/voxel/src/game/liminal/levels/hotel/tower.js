/**
 * A switchback stair tower: two flights and two landings per storey, stacked. Used for the atrium's stair run along its west wall and for the
 * boiler rooms' service stair. The steps float (nothing is filled under them), so the flights above never press down on the flights below:
 * there are always more than two blocks of headroom.
 *
 * Plan (x across 5 columns, z along 6 rows, entry at the north end z0), one storey, B = the storey's floor y:
 *   row z0       landing at y = B (all five columns): the way in from the north, and the way out of the storey below;
 *   rows z0 + 1..z0 + 4  lane A (columns 0..1): four steps climbing south, step cells at y = B + 1 .. B + 4;
 *   row z0 + 5   middle landing at y = B + 4 (all five columns);
 *   rows z0 + 5..z0 + 2  lane B (columns 3..4): four steps climbing north, step cells at y = B + 5 .. B + 8;
 *   row z0 + 1   (columns 3..4) a flat floor at y = B + 8, which meets the next storey's landing row;
 *   column 2     a divider wall on rows z0 + 1 .. z0 + 4, so nobody walks across the stair from one lane to the other.
 * Closed towers also have walls on the west (x - 1), east (x + 5) and south (z0 + 6) sides, full height.
 */
import {B} from "../../frame.js";
import {STOREY} from "./plan.js";

/** Columns and rows of the footprint (not counting the walls), and the steps in a flight. */
export const TOWER = {cols: 5, rows: 6, steps: 4};

/**
 * Command. Draws the part of a tower inside the column, from the floor of storey `k0` up to the floor of storey `k1`.
 *
 * @param {object} c - the column
 * @param {{x: number, z0: number, y0: number, storeys: number, block: string, stair: string, wall?: string, walled?: boolean}} s -
 *   `x` the west column, `z0` the entry row, `y0` the floor y of the first storey, `storeys` how many, `block` the landing and divider block key,
 *   `stair` the stair family key (`<stair>_stair_n`), `wall` the wall block key (default `block`), `walled` whether the three outer walls are drawn
 */
export function drawTower(c, s) {
  const {x, z0, y0, storeys} = s, {cols, steps} = TOWER, top = y0 + storeys * STOREY;
  if (!c.hits(x - 1, z0, x + cols, z0 + TOWER.rows)) return;
  const block = B(s.block), wall = B(s.wall ?? s.block), stairS = B(`${s.stair}_stair_s`), stairN = B(`${s.stair}_stair_n`);
  const xb = x + cols - 1; // east column
  for (let i = 0; i < storeys; i++) {
    const y = y0 + i * STOREY;
    c.box(x, y, z0, xb, y, z0, block); // the landing the storey starts on
    for (let t = 0; t < steps; t++) {
      c.box(x, y + 1 + t, z0 + 1 + t, x + 1, y + 1 + t, z0 + 1 + t, stairS); // lane A, climbing south
      c.box(xb - 1, y + steps + 1 + t, z0 + steps + 1 - t, xb, y + steps + 1 + t, z0 + steps + 1 - t, stairN); // lane B, climbing north
    }
    c.box(x, y + steps, z0 + steps + 1, xb, y + steps, z0 + steps + 1, block); // the middle landing
    c.box(xb - 1, y + STOREY, z0 + 1, xb, y + STOREY, z0 + 1, block); // the flat floor at the top of lane B
    c.box(x + 2, y + 1, z0 + 1, x + 2, y + STOREY, z0 + steps, wall); // the divider
  }
  c.box(x, top, z0, xb, top, z0, block); // the top landing
  if (s.walled) {
    c.box(x - 1, y0 + 1, z0 + 1, x - 1, top, z0 + TOWER.rows, wall);
    c.box(x + cols, y0 + 1, z0, x + cols, top, z0 + TOWER.rows, wall);
    c.box(x - 1, y0 + 1, z0 + TOWER.rows, x + cols, top, z0 + TOWER.rows, wall);
  }
}
