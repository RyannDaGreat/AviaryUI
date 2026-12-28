/**
 * The steam workshop: a red brick factory hall with amber windows, two tall chimneys that vent steam, brass and copper gears turning on its face,
 * pistons pumping along its flank, a conveyor with crates between the hall and a dock, a riveted boiler, and a mooring mast with an airship tied
 * to it. Gnome workers stand about. Layout in a frame with the hall's front toward -v.
 */
import {ID} from "../../../blocks.js";
import {slabId, ladderId} from "../../kit.js";
import {planFixed} from "../vaults/shared.js";
import {airshipBoxes} from "../../../finds/shipdata.js";

/** The hall: half width, depth, wall height (blocks above the floor). */
const HALL_HALF = 8, HALL_DEPTH = 11, WALL = 8;
/** Chimneys: u positions, v, height above the clerestory roof. Each stands over a forge of the hall (drawHall puts forges at u = -6 and 6, v = 9) and draws on it. */
const CHIMNEYS = [-6, 6], CHIMNEY_V = 9, CHIMNEY_HEIGHT = 7;
/** Gears on the face of the hall: [u, y above ground, radius, turns per second (signs alternate so neighbours mesh)]. COPPER tints the teeth. */
const GEARS = [[-5, 6.5, 1.6, 0.7], [0, 7.2, 2.1, -0.52], [5, 6.5, 1.6, 0.7]], COPPER = "#b8703a";
/** Pistons along the east flank: v positions, and their housing height in blocks. */
const PISTON_VS = [2, 5, 8], PISTON_AT = 11, HOUSING = 2;
/** The conveyor: where its start is on the west side (u, v), its length and the dock at its end. */
const BELT = {u: -13, v: 3, len: 9, crates: 4, rate: 1.1}, DOCK_V = 6;
/** The mooring mast: position, height, and the airship's scale and offset above its top. */
const MAST = {u: 13, v: 17, height: 18}, SHIP_SCALE = 0.9, SHIP_LIFT = 4;
/** Blocks from the airship's middle down to the underside of its gondola at SHIP_SCALE (the model reaches 2.9 below its middle). */
const SHIP_BELOW = 2.7;
const REACH = 26, LEVEL = [-16, -6, 17, 21];

/** Pure function. The axis name for a prop whose axis points along local v (out of the hall's face), given the frame's rotation. @example faceAxis(0) // "z" */
const faceAxis = rot => rot % 2 === 0 ? "z" : "x";

/** Command. The hall: floor, brick walls with a base of basalt, amber windows, a door gap, a slab roof with a clerestory, and the inside. */
function drawHall(f, L) {
  const top = L + WALL;
  f.fill(-HALL_HALF, L, 0, HALL_HALF, L, HALL_DEPTH, ID.slate_tile);
  for (let y = L + 1; y <= top; y++) {
    const wall = y - L <= 2 ? ID.basalt_brick : ID.red_brick;
    f.fill(-HALL_HALF, y, 0, HALL_HALF, y, 0, wall); f.fill(-HALL_HALF, y, HALL_DEPTH, HALL_HALF, y, HALL_DEPTH, wall);
    f.fill(-HALL_HALF, y, 0, -HALL_HALF, y, HALL_DEPTH, wall); f.fill(HALL_HALF, y, 0, HALL_HALF, y, HALL_DEPTH, wall);
    f.fill(-HALL_HALF + 1, y, 1, HALL_HALF - 1, y, HALL_DEPTH - 1, 0);
  }
  for (const u of [-HALL_HALF, -4, 0, 4, HALL_HALF]) for (let y = L + 1; y <= top; y++) if (u !== 0 || y > L + 4) f.set(u, y, 0, ID.pillar);
  for (const u of [-6, -2, 2, 6]) f.fill(u, L + 4, 0, u + 1, L + 5, 0, ID.glass_amber);
  f.fill(-1, L + 1, 0, 1, L + 4, 0, 0); // the big door opening
  for (const v of [2, 5, 8]) for (const side of [-1, 1]) f.fill(side * HALL_HALF, L + 4, v, side * HALL_HALF, L + 5, v, ID.glass_amber);
  f.fill(-HALL_HALF - 1, top + 1, -1, HALL_HALF + 1, top + 1, HALL_DEPTH + 1, slabId("slate_tile"));
  f.fill(-HALL_HALF + 2, top + 2, 2, HALL_HALF - 2, top + 3, HALL_DEPTH - 2, ID.red_brick); f.fill(-HALL_HALF + 3, top + 2, 3, HALL_HALF - 3, top + 3, HALL_DEPTH - 3, 0);
  f.fill(-HALL_HALF + 2, top + 4, 2, HALL_HALF - 2, top + 4, HALL_DEPTH - 2, slabId("slate_tile"));
  for (const u of [-5, 0, 5]) f.set(u, top + 3, 2, ID.glass_amber);
  // inside: benches, forge, kiln, barrels, hanging lamps
  for (const u of [-6, -4, 4, 6]) f.set(u, L + 1, 3, ID.workbench);
  f.set(-6, L + 1, 9, ID.forge); f.set(-4, L + 1, 9, ID.kiln); f.set(6, L + 1, 9, ID.forge); f.set(4, L + 1, 9, ID.kiln);
  for (const u of [-7, 7]) { f.set(u, L + 1, 6, ID.barrel); f.set(u, L + 2, 6, ID.crate); }
  for (const [u, v] of [[-3, 5], [3, 5], [0, 8]]) { f.set(u, top, v, ID.rope); f.set(u, top - 1, v, ID.lantern); }
  f.spawn("gnome", -2, L + 1, 4); f.spawn("gnome", 3, L + 1, 6);
}

/**
 * Command. Two brick stacks and the boiler beside the east wall with a pipe to the hall. Everything that smokes is built the way a player builds it:
 * a stack is a brick sleeve round a clear shaft that runs down to a forge, with a Smokestack block on top; the boiler is a tank round a forge
 * with a Boiler Vent on its lid.
 */
function drawStacksAndBoiler(f, L) {
  const top = L + WALL + 4, roof = L + WALL + 1;
  for (const u of CHIMNEYS) {
    f.fill(u - 1, roof, CHIMNEY_V - 1, u + 1, top + CHIMNEY_HEIGHT, CHIMNEY_V + 1, ID.red_brick); // the sleeve, from the hall's roof slab up
    f.fill(u, L + 2, CHIMNEY_V, u, top + CHIMNEY_HEIGHT - 1, CHIMNEY_V, 0); // the shaft, from the top of the forge to the cap
    f.fill(u - 1, top + CHIMNEY_HEIGHT, CHIMNEY_V - 1, u + 1, top + CHIMNEY_HEIGHT, CHIMNEY_V + 1, ID.basalt_brick);
    f.set(u, top + CHIMNEY_HEIGHT, CHIMNEY_V, ID.smokestack);
  }
  // boiler: a riveted tank of dark brick with an ember window, a steam vent, a pipe to the wall
  const bu = HALL_HALF + 4, bv = 8;
  f.fill(bu - 1, L + 1, bv - 1, bu + 1, L + 5, bv + 1, ID.deep_brick);
  f.fill(bu - 2, L + 2, bv, bu - 2, L + 4, bv, ID.deep_brick); f.fill(bu + 2, L + 2, bv, bu + 2, L + 4, bv, ID.deep_brick);
  f.fill(bu, L + 2, bv - 2, bu, L + 3, bv - 2, ID.cage_bars); f.set(bu, L + 2, bv - 1, ID.emberlamp);
  f.fill(bu - 1, L + 6, bv - 1, bu + 1, L + 6, bv + 1, slabId("slate_tile"));
  f.set(bu, L + 1, bv, ID.forge); f.fill(bu, L + 2, bv, bu, L + 5, bv, 0); f.set(bu, L + 6, bv, ID.boiler_vent); // the firebox inside the tank, and the vent on its lid
  f.fill(HALL_HALF + 1, L + 3, bv, bu - 2, L + 3, bv, ID.stone_wall);
}

/** Command. Gears on the hall's face, pistons along the flank, the conveyor and the dock, all moving props. */
function drawMachines(f, L) {
  const axis = faceAxis(f.rot);
  for (const [u, y, r, rate] of GEARS) f.prop("gear", u, L + y, -1.4, {axis, r, rate, teeth: 10, metal: COPPER});
  for (const v of PISTON_VS) {
    f.fill(PISTON_AT, L + 1, v, PISTON_AT, L + HOUSING, v, ID.basalt_brick);
    f.prop("piston", PISTON_AT, L + HOUSING + 1, v, {h: 1.6, period: 2.6});
    f.fill(PISTON_AT, L + 1, v + 1, PISTON_AT, L + 1, v + 1, ID.stone_wall);
  }
  f.prop("belt", BELT.u, L + 1.15, BELT.v, {rot: f.rot, len: BELT.len, crates: BELT.crates, rate: BELT.rate});
  f.fill(BELT.u - 1, L + 1, BELT.v + DOCK_V, BELT.u + 1, L + 2, BELT.v + DOCK_V + 1, ID.crate);
  f.fill(BELT.u, L, BELT.v - 4, BELT.u, L, BELT.v + BELT.len + 4, ID.gravel);
  f.set(BELT.u + 2, L + 1, BELT.v, ID.barrel); f.set(BELT.u - 2, L + 1, BELT.v + 2, ID.barrel);
  f.fill(-HALL_HALF - 5, L, BELT.v - 1, -HALL_HALF, L, BELT.v + 1, ID.gravel);
}

/** Command. The mooring mast: a timber tower with a ladder on its north face and a platform on top, a rope up to an airship (a bobbing, slowly turning prop). */
function drawMast(f, L) {
  const {u, v, height} = MAST, top = L + height;
  f.fill(u, L + 1, v, u, top, v, ID.oak_log);
  for (const du of [-1, 1]) for (const dv of [-1, 1]) f.fill(u + du, L + 1, v + dv, u + du, top, v + dv, ID.oak_log);
  for (let y = L + 4; y <= top; y += 4) for (const [du, dv] of [[-1, 0], [1, 0], [0, 1]]) f.set(u + du, y, v + dv, ID.oak_planks);
  f.fill(u, L + 1, v - 1, u, top + 1, v - 1, ladderId(f.face(0)));
  f.fill(u - 2, top + 1, v - 2, u + 2, top + 1, v + 2, ID.oak_planks); f.set(u, top + 1, v - 1, 0);
  f.set(u - 2, top + 2, v - 2, ID.lantern); f.set(u + 2, top + 2, v + 2, ID.lantern);
  f.fill(u, top + 2, v, u, top + SHIP_LIFT, v, ID.rope);
  f.prop("kinetic", u, top + SHIP_LIFT + SHIP_BELOW, v, {boxes: airshipBoxes(SHIP_SCALE), bob: [0.35, 7], spin: 0.04});
}

/** Command. The steam workshop's drawing in a frame `f` at ground level L. */
function drawWorks(f, b, {L}) {
  drawHall(f, L);
  drawStacksAndBoiler(f, L);
  drawMachines(f, L);
  drawMast(f, L);
}

/** The steam workshop type. */
export const WORKSHOP = {
  key: "workshop", name: "Steam Workshop", weight: 3, reach: REACH, poi: "works",
  plan: (gen, spec) => planFixed(spec, REACH, LEVEL, drawWorks),
};
