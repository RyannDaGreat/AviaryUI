/**
 * The way a person walks from the lane to their bed: through the door, down the hall round the furniture, through the doorway of the partition into their bedroom, to the bed. Cell by cell over the
 * house's own design (homes.js), so the walk never cuts through a partition wall the way a straight line from the door to the bed does. The one place that knows a house's walkable cells.
 */
import {lotDesign, homeFrame} from "./homepaint.js";
import {routeOver, cellKey} from "./meals/grid.js";
import {doorOf} from "./paint.js";

/**
 * Pure function. The cells of a house a person may step on, as a predicate over [u, v]: inside the walls, not on a partition wall, not on furniture or a bed (the hall's own furniture is the hall plan's `blocked`,
 * the benches of the table count as furniture while `seatsOpen` is false).
 *
 * @param {{W: number, D: number, walls: number[][], items: object[], hallRows: number, hall: {blocked: Set<string>, seats: Array<{u: number, v: number}>}}} d - the house design (lotDesign)
 * @param {boolean} seatsOpen - whether a person may step over a seat of the table
 * @returns {(u: number, v: number) => boolean}
 * @example openCells(lotDesign({x0: 0, z0: 0, x1: 8, z1: 8, face: "s", home: {people: [{id: 1, age: 30, slot: 0, partner: null}], tier: 1}}), false)(4, 1) // true (the cell inside the door)
 */
export function openCells(d, seatsOpen) {
  const shut = new Set(d.walls.map(cellKey)), partV = d.hallRows + 1;
  for (const k of d.hall.blocked) shut.add(k);
  if (!seatsOpen) for (const s of d.hall.seats) shut.add(cellKey([s.u, s.v]));
  for (const it of d.items) { // the bedrooms' furniture and every bed (the hall's own furniture is in hall.blocked)
    if (it.t === "mb") for (let u = it.u0; u <= it.u1; u++) for (let v = it.v0; v <= it.v1; v++) shut.add(cellKey([u, v]));
    else if (it.v > partV) shut.add(cellKey([it.u, it.v]));
  }
  return (u, v) => u >= 1 && u <= d.W - 2 && v >= 1 && v <= d.D - 2 && !shut.has(cellKey([u, v]));
}

/**
 * Query. The waypoints of a person's walk from the lane outside their house to the bed place `slot`: the lane cell, the door, the cell inside, the cells of the way through the hall and the bedroom
 * doorway, and the lie-down spot last. Reads the house design only. When the design leaves no way to the bed the walk ends inside the door and says so once (`unreached`).
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, home?: object}} lot - a house lot
 * @param {number} slot - the sim's bed slot (index into the design's `slots`; a slot nobody of the household sleeps in lies at the first bed, as paint.js bedSlots)
 * @returns {number[][]} cell centres [[x, z], ...], the lie spot last
 * @example houseBedRoute({x0: 0, z0: 0, x1: 8, z1: 8, face: "s", home: {people: [{id: 1, age: 30, slot: 0, partner: null}], tier: 1}}, 0).at(-1) // the bed's lie spot, [x, z]
 */
export function houseBedRoute(lot, slot) {
  const d = lotDesign(lot), fr = homeFrame(lot, d.W, d.D), {door, out} = doorOf(lot), centre = c => [c[0] + 0.5, c[1] + 0.5];
  const s = d.slots[slot] ?? d.slots.find(Boolean), bed = [Math.floor(s.lie[0]), Math.floor(s.lie[1])], start = [d.doorU, 1];
  const own = d.items.find(it => it.t === "mb" && bed[0] >= it.u0 && bed[0] <= it.u1 && bed[1] >= it.v0 && bed[1] <= it.v1); // the sleeper's own bed is walked onto from its foot: all its cells are open to them
  const inside = [door[0] + (door[0] - out[0]), door[1] + (door[1] - out[1])];
  const onBed = (it, u, v) => !!it && u >= it.u0 && u <= it.u1 && v >= it.v0 && v <= it.v1, beds = d.items.filter(it => it.t === "mb");
  const through = (seatsOpen, bedsOpen) => { const open = openCells(d, seatsOpen); return (u, v) => open(u, v) || (u === bed[0] && v === bed[1]) || onBed(own, u, v) || (bedsOpen && beds.some(it => onBed(it, u, v))); }; // (the bed cell itself is open: a crib is furniture, not an `mb` bed)
  // the way round the furniture first; then over the benches; last, over the other beds of the room (a room of several beds with no free column is one floor of beds: the sleeper steps across the others)
  const cells = routeOver(through(false, false), start, bed) ?? routeOver(through(true, false), start, bed) ?? routeOver(through(true, true), start, bed);
  if (!cells) return unreached(lot, slot, [centre(out), centre(door), centre(inside)]);
  const onOwn = ([u, v]) => onBed(own, u, v), standing = cells.slice(1, -1).filter(c => !onOwn(c)); // (the last cell is the bed's own: a bunk, a crib or a day bed) // the walk ends at the foot of the bed, the lie spot is on it
  return [centre(out), centre(door), centre(inside), ...standing.map(([u, v]) => fr.world(u + 0.5, v + 0.5)), fr.world(s.lie[0], s.lie[1])];
}

const told = new Set();
/**
 * Command. A bed no walk reaches (a house design with the bed walled in): said once in plain words, and the sleeper lies down inside the door. Marks the bed as told (module state), so the line comes once per bed, not per frame.
 *
 * @param {{x0: number, z0: number}} lot @param {number} slot @param {number[][]} wayIn - the walk as far as the cell inside the door
 * @returns {number[][]} wayIn, with the lie spot at its end (the last cell)
 */
function unreached(lot, slot, wayIn) {
  const key = `${lot.x0},${lot.z0},${slot}`;
  if (!told.has(key)) { told.add(key); console.warn(`houseBedRoute: no way from the door to bed ${slot} of the house at ${lot.x0},${lot.z0}; the sleeper lies down inside the door`); }
  return wayIn;
}
