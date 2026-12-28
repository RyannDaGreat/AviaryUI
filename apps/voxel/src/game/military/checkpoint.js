/**
 * The abandoned checkpoint: a road crossed by a boom barrier between two guard huts, sandbag walls and razor wire at the sides, a wrecked jeep, a
 * footlocker and an ammo crate in the huts. The road runs along local v (north-south); the plan turns to fit the road.
 */
import {building, idOf, makePlan, sandbagWall} from "./build.js";

/** Pad radius and plan half size. */
const PAD = 12, REACH = 17;
/** Natural kind grid: a 144 block cell, the chance a cell holds one, and how far (blocks) the planner looks for a road to stand on. */
export const CHECKPOINT_GRID = {cell: 144, margin: 20, chance: 0.5, tries: 12, salt: 7830, roadReach: 90};

/** Command. Draws the checkpoint. */
function drawCheckpoint(f, b, {L, pal}) {
  f.fill(-9, L + 1, -8, 9, L + 7, 8, 0, id => id !== 0);
  f.fill(-2, L, -8, 2, L, 8, idOf("concrete_dark")); // the road surface (over the real road)
  for (const side of [-1, 1]) {
    building(f, L, {u0: side * 7 - 1, v0: -3, u1: side * 7 + 1, v1: 0, h: 3, wall: pal.wall, floor: pal.floor, roof: pal.roof, doors: [{side: side < 0 ? "e" : "w", at: -1}]});
    f.set(side * 7, L + 1, -2, idOf("footlocker"));
    sandbagWall(f, L, pal, side * 4, 3, side * 8, 3); sandbagWall(f, L, pal, side * 4, -6, side * 8, -6);
    for (let u = 3; u <= 8; u++) f.set(side * u, L + 1, 5, idOf("razor_wire"));
  }
  // the boom barrier: two posts and a beam raised half way (a wrecked, stuck barrier)
  f.fill(-3, L + 1, 1, -3, L + 3, 1, idOf("iron_plate")); f.fill(3, L + 1, 1, 3, L + 2, 1, idOf("iron_plate"));
  for (let u = -2; u <= 2; u++) f.set(u, L + 2 + (u > 0 ? 1 : 0), 1, idOf("fence"));
  f.set(-6, L + 1, 6, idOf("ammo_crate"));
  f.set(0, L + 3, -3, idOf("lantern"));
}

/** Query. The plan of a checkpoint. @param {object} gen @param {{x: number, z: number, L: number, rot?: number, palette: string}} site */
export const planCheckpoint = (gen, {x, z, L, rot = 0, palette}) => makePlan(gen, {
  kind: "checkpoint", name: "Checkpoint", x, z, L, rot, reach: REACH, pad: PAD, palette, draw: drawCheckpoint,
  vehicles: [{kind: "jeep", u: 5, v: 8, face: 3}],
});
