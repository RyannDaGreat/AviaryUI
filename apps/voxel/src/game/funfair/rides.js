/**
 * The moving parts of a funfair as block lists and controllers: the drop tower's ring, the swing ship's hull and the cabins of the observation wheel (all with seats
 * that carry the rider, see furniture/sit.js sitInAssembly). The block lists are pure; runtime.js makes the assemblies from them. The wheel, the carousel and the
 * bumper cars come from themepark/rides.js (the wheel takes a radius and a spin).
 *
 * Every seat is a chair block of the furniture catalog (a rider right-clicks it to sit). While a ride moves the seats hold their rider (`belted`): movement keys
 * do not stand a belted rider up (player.js asks `seat.belted()`); at the end of the cycle the belts open and a key press stands the rider up.
 */
import {ID} from "../blocks.js";
import {quatFromAxisAngle} from "../assembly/math.js";
import {towerAt, shipAt, TOWER, SHIP} from "./cycle.js";

/** Radius of the tower ring (cells either side of the mast's middle) and the cells between the mast and the ring's inner edge. */
export const RING = {outer: 6, inner: 4};
/** Seats on each side of the tower ring, as offsets along the side from its middle. */
const RING_SEATS = [-3, 0, 3];

/** Block list builder: `put(x, y, z, id)` and `fill(x0, y0, z0, x1, y1, z1, id)` (inclusive corners); later writes win. */
function cells() {
  const map = new Map();
  const put = (x, y, z, id) => map.set(`${x},${y},${z}`, [x, y, z, id]);
  const fill = (x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
  return {put, fill, list: () => [...map.values()]};
}

/** Pure function. A plaster block of a colour key. @example plasterOf("red") === ID.plaster_red // true */
export const plasterOf = key => ID[`plaster_${key}`];

/** Pure function. The chair block a ride seats its riders on, in a colour (red, blue, green). @example seatBlock("blue") === ID.chair_cushion_blue // true */
export const seatBlock = colour => ID[`chair_cushion_${colour}`];

/**
 * Pure function. The ring of the drop tower: a square ring of cells (RING.inner to RING.outer away from the mast's middle, so the mast's 5 by 5 stands inside),
 * a trim colour at the rim with a fence, twelve seats facing out (three on each side) and a light under the floor at every corner. Layer y = 0 is the floor.
 *
 * @param {{main: string, trim: string, accent: string}} colours - plaster colour keys
 * @returns {number[][]} [x, y, z, id] cells
 * @example towerRingBlocks({main: "red", trim: "white", accent: "yellow"}).filter(b => b[3] === ID.chair_cushion_red).length // 12
 */
export function towerRingBlocks({main, trim, accent}) {
  const {put, list} = cells(), {inner, outer} = RING, seats = new Map();
  for (const [sx, sz, ax, az] of [[1, 0, 0, 1], [-1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0]]) for (const off of RING_SEATS) {
    seats.set(`${sx * (outer - 1) + ax * off},${sz * (outer - 1) + az * off}`, [sx, sz]);
  }
  for (let z = -outer; z <= outer; z++) for (let x = -outer; x <= outer; x++) {
    const d = Math.max(Math.abs(x), Math.abs(z));
    if (d < inner) continue;
    put(x, 0, z, d === outer ? plasterOf(trim) : plasterOf(main));
    const behindSeat = [...seats].some(([key, [sx, sz]]) => { const [cx, cz] = key.split(",").map(Number); return cx + sx === x && cz + sz === z; });
    if (d === outer && !behindSeat) put(x, 1, z, ID.fence); // the rim's fence opens behind each seat, so a rider sees out
  }
  for (const key of seats.keys()) { const [x, z] = key.split(",").map(Number); put(x, 1, z, seatBlock("red")); }
  for (const [x, z] of [[outer, outer], [-outer, outer], [outer, -outer], [-outer, -outer]]) put(x, -1, z, plasterOf(accent));
  return list();
}

/**
 * Pure function. The hull of the swing ship, long along x (cells -10..10) and 7 wide (z -3..3): a deck that rises toward bow and stern, planked sides with a trim
 * stripe, ten seats in two rows, a post with a lantern at each end, and two arms up to the pivot. The pivot is the point (0.5, ARM_HEIGHT + 1.5, 0.5) in local
 * coordinates (cells are corner coordinates: the middle of cell 0 along x and the middle of the hull along z), the axis runs along z.
 *
 * @param {{main: string, trim: string, accent: string}} colours
 * @returns {number[][]} [x, y, z, id] cells
 * @example shipHullBlocks({main: "red", trim: "white", accent: "yellow"}).filter(b => b[3] === ID.chair_cushion_blue).length // 10
 */
export function shipHullBlocks({main, trim, accent}) {
  const {put, fill, list} = cells(), main_ = plasterOf(main);
  for (let x = -SHIP_HALF; x <= SHIP_HALF; x++) {
    const rise = deckRise(x);
    for (let z = -3; z <= 3; z++) {
      put(x, rise, z, Math.abs(z) === 3 ? plasterOf(trim) : plasterOf(main)); // one layer thick: it follows the circle round the pivot
      if (Math.abs(z) === 3 && Math.abs(x) > GANGWAY) put(x, rise + 1, z, ID.fence); // the rim's fence opens at the middle: the way in from the ground
    }
  }
  for (const x of SHIP_SEATS) for (const z of [-1, 1]) put(x, deckRise(x) + 1, z, seatBlock("blue"));
  for (const x of [-SHIP_HALF, SHIP_HALF]) { fill(x, deckRise(x) + 1, 0, x, deckRise(x) + 4, 0, ID.oak_log); put(x, deckRise(x) + 5, 0, ID.lantern); }
  for (const z of [-4, 4]) { fill(0, 1, z, 0, ARM_HEIGHT, z, ID.oak_log); put(0, ARM_HEIGHT + 1, z, plasterOf(accent)); }
  return list();
}
/** Height of the ship hull's lowest layer over the ground top (blocks): the first air block. The hull is a crescent round the pivot, so it never swings lower than this (tests/funfair.mjs). */
export const SHIP_BASE = 1;
/** Cells of the ship's hull either side of its middle, the x of its seats, and the height of the arms' top over the deck at the middle (the pivot). */
export const SHIP_HALF = 10, SHIP_SEATS = [-6, -3, 0, 3, 6], ARM_HEIGHT = 12;
/**
 * Pure function. The height of the deck's layer at cell x along the hull: the hull is a crescent that follows the circle round the pivot (radius ARM_HEIGHT + 1.5), so the
 * ends do not dip below the middle's lowest point as the ship swings; the hull is one layer thick.
 *
 * @example deckRise(0) // 0
 * @example deckRise(10) // 4
 */
export const deckRise = x => Math.round(PIVOT_RADIUS - Math.sqrt(PIVOT_RADIUS ** 2 - x * x));
/** Cells either side of the hull's middle where its rim has no fence (the way in: a rider steps up one block from the ground onto the deck, or clicks a seat from outside). */
const GANGWAY = 1;
/** Distance from the pivot down to the hull's lowest layer at the middle (blocks). */
const PIVOT_RADIUS = ARM_HEIGHT + 1.5;

/**
 * Pure function. A cabin of the observation wheel: a 3 by 3 floor, fenced sides and a roof, a hanger, and a seat at the back; the open side (+z) is where you step in.
 * The floor is the layer y = 0 and the hanger ends at y = 6 (as the Ferris wheel's gondola, so the same controller hangs it).
 *
 * @param {string} colour - plaster colour key
 * @returns {number[][]} [x, y, z, id] cells
 * @example cabinBlocks("teal").filter(b => b[3] === ID.chair_cushion_green).length // 1
 */
export function cabinBlocks(colour) {
  const {put, fill, list} = cells(), c = plasterOf(colour);
  fill(-1, 0, -1, 1, 0, 1, c);
  for (const x of [-1, 1]) fill(x, 1, -1, x, 2, 1, ID.fence);
  fill(-1, 1, -1, 1, 2, -1, ID.fence);
  put(0, 1, -1, seatBlock("green"));
  fill(-1, 3, -1, 1, 3, 1, ID.plaster_white);
  put(0, 3, 0, ID.fairy_warm);
  fill(0, 4, 0, 0, 5, 0, ID.fence);
  return list();
}

/** Seconds on the world clock (the same on every machine, like the Ferris wheel's turn). */
export const clockSeconds = (now = Date.now) => now() / 1000;

/** Controller of the tower ring: it rides the cycle of cycle.js on the world clock, up and down the mast whose middle cell is `at` (x, y of the bottom, z). */
export class TowerController {
  /** @param {number[]} at - [x, y, z] the ring's position at the bottom @param {() => number} [now] - wall clock in ms */
  constructor(at, now = Date.now) { this.at = at; this.now = now; }

  /** Query. The cycle's state now: {height, phase, belted}. */
  state() { return towerAt(TOWER, clockSeconds(this.now)); }

  /** Command. Puts the ring where the clock says. */
  update(dt, asm) { void dt; asm.pos = [this.at[0], this.at[1] + this.state().height, this.at[2]]; }
}

/**
 * Controller of the swing ship: the hull hangs from the pivot (a point at `pivot` in the world, the hull's own pivot point at `ARM_HEIGHT` over its deck) and swings about
 * the z axis by the angle of the cycle.
 */
export class ShipController {
  /** @param {number[]} pivot - world [x, y, z] of the axle @param {() => number} [now] */
  constructor(pivot, now = Date.now) { this.pivot = pivot; this.now = now; }

  /** Query. The cycle's state now: {angle, phase, belted}. */
  state() { return shipAt(SHIP, clockSeconds(this.now)); }

  /** Query. The assembly's position and quaternion for a swing angle: the hull's pivot point stays at the axle. */
  poseFor(angle) {
    const quat = quatFromAxisAngle([0, 0, 1], angle), c = Math.cos(angle), s = Math.sin(angle), local = [SHIP_PIVOT[0], SHIP_PIVOT[1]];
    return {quat, pos: [this.pivot[0] - (c * local[0] - s * local[1]), this.pivot[1] - (s * local[0] + c * local[1]), this.pivot[2] - SHIP_PIVOT[2]]};
  }

  /** Command. Puts the hull where the clock says. */
  update(dt, asm) { void dt; const {pos, quat} = this.poseFor(this.state().angle); asm.pos = pos; asm.quat = quat; }
}
/** The ship's pivot in the hull's local coordinates: the middle of cell 0 along x, the middle of the arms' end blocks (ARM_HEIGHT + 1.5), the middle of cell 0 along z. */
export const SHIP_PIVOT = [0.5, ARM_HEIGHT + 1.5, 0.5];
