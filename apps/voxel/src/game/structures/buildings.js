/**
 * Small buildings and props drawn through a local frame (see kit.js): gabled houses, wells, lamp posts, farm plots and
 * market stalls. Local north is -v, the front of every building is the v = 0 side, and every drawing function is a Command
 * that writes blocks into the frame's column. The ground level is passed as L: the floor is at y = L, rooms start at L + 1.
 */
import {ID} from "../blocks.js";
import {stairId, torchId, ladderId} from "./kit.js";
import {furnishHouse} from "../furniture/interiors.js";
import {paneKeyOf} from "../shapes/materials.js";
import {kindOf, partsOf} from "../multiblock/define.js";

/** Wall heights a house may have (rooms are this many blocks tall). */
export const HOUSE_HEIGHTS = [3, 4];
/** Roof overhang past the walls, in blocks (front, back and sides). */
const EAVE = 1;
/** Plaster wall colours for gnome houses. */
/** Door kind of a house that names none. */
export const DEFAULT_DOOR = "door_oak";
export const PLASTERS = ["plaster_white", "plaster_yellow", "plaster_orange", "plaster_pink", "plaster_teal", "plaster_blue", "plaster_green"];

/**
 * Command. Draws a gabled house. The ridge runs along v; the door is in the v = 0 wall at u = 0 and faces local north.
 *
 * @param {object} f - frame (kit.makeFrame)
 * @param {object} s - spec: L ground y, hw half width (width = 2hw + 1), d depth, H wall height, wall/beam/floor block keys, door kind key (default door_oak),
 *   roof family key, variant 0 home, 1 workshop, 2 library, flowers bool, chimney bool, spawn count, noEave -1 or 1 (the side, in local u, that gets no eave), noBackEave bool (no eave over the back wall)
 *
 * @example drawHouse(frame, {L: 60, hw: 2, d: 5, H: 3, wall: "plaster_white", beam: "oak_log", floor: "oak_planks", roof: "shingle_red", variant: 0})
 */
export function drawHouse(f, s) {
  const {L, hw, d, H} = s;
  const wall = ID[s.wall], beam = ID[s.beam], floor = ID[s.floor];
  // floor and walls
  f.fill(-hw, L, 0, hw, L, d - 1, floor);
  f.fill(-hw, L + 1, 0, hw, L + H, 0, wall);
  f.fill(-hw, L + 1, d - 1, hw, L + H, d - 1, wall);
  f.fill(-hw, L + 1, 0, -hw, L + H, d - 1, wall);
  f.fill(hw, L + 1, 0, hw, L + H, d - 1, wall);
  f.fill(-hw + 1, L + 1, 1, hw - 1, L + H + hw + 1, d - 2, 0);
  for (const [u, v] of [[-hw, 0], [hw, 0], [-hw, d - 1], [hw, d - 1]]) f.fill(u, L + 1, v, u, L + H, v, beam);
  // timber band under the roof, and a stone plinth row at the bottom is the floor itself
  f.fill(-hw, L + H, 0, hw, L + H, 0, beam); f.fill(-hw, L + H, d - 1, hw, L + H, d - 1, beam);
  f.fill(-hw, L + H, 0, -hw, L + H, d - 1, beam); f.fill(hw, L + H, 0, hw, L + H, d - 1, beam);
  // roof: stairs climbing to the ridge, full blocks on the ridge
  const end = d - 1 + (s.noBackEave ? 0 : EAVE); // last row of the roof along v
  for (let j = hw + EAVE; j >= 0; j--) {
    const y = L + H + (hw + EAVE - j);
    if (j === 0) f.fill(0, y, -EAVE, 0, y, end, ID[s.roof]);
    else {
      const bare = j === hw + EAVE ? s.noEave : 0; // the side whose eave a neighbour already roofs (see town.js planRows): the wall top stands bare under the first stair
      if (bare !== -1) f.fill(-j, y, -EAVE, -j, y, end, stairId(s.roof, f.face(1)));
      if (bare !== 1) f.fill(j, y, -EAVE, j, y, end, stairId(s.roof, f.face(3)));
    }
    if (j <= hw && j >= 0 && y - 1 > L + H) for (const v of [0, d - 1]) { f.fill(-j, L + H + 1, v, -j, y - 1, v, wall); f.fill(j, L + H + 1, v, j, y - 1, v, wall); }
  }
  // door, windows, front lanterns
  const doorKey = s.door ?? DEFAULT_DOOR, doorColumns = partsOf(kindOf(doorKey), 0, 0, 0, 0, 0, 0).map(part => part[0]); // a double door fills u = 0 and 1: no pane there
  f.mb(doorKey, 0, L + 1, 0, 0);
  const wx = Math.max(1, hw - 1);
  const glass = ID[paneKeyOf("glass")];
  for (const u of [-wx, wx]) if (!doorColumns.includes(u)) f.set(u, L + 2, 0, glass);
  for (const v of d >= 7 ? [2, d - 3] : [Math.floor(d / 2)]) { f.set(-hw, L + 2, v, glass); f.set(hw, L + 2, v, glass); }
  f.set(0, L + 2, d - 1, glass);
  f.set(-1, L + H, -1, torchId(f.face(0))); f.set(1, L + H, -1, torchId(f.face(0)));
  if (s.flowers) for (const u of [-wx, wx]) f.set(u, L + 1, -1, [ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl][(u + s.variant + 3) % 3]);
  if (s.chimney) { f.fill(hw + 1, L + 1, d - 2, hw + 1, L + H + hw, d - 2, ID.rubble_brick); f.set(hw + 1, L + H + hw + 1, d - 2, ID.stone_wall); }
  drawInterior(f, s);
}

/** Command. Furniture inside a house, chosen by `s.variant`: the crafting bench, kiln and book shelves stay, the rest is real furniture (furniture/interiors.js). */
function drawInterior(f, s) {
  const {L, hw, d} = s, y = L + 1, back = d - 2, right = hw - 1, left = -(hw - 1);
  f.set(0, y + 1, back, torchId(f.face(0)));
  switch (s.variant) {
    case 0: // home: bench with a lantern; bed, bookcase and rug from furnishHouse
      f.set(right, y, 1, ID.workbench); f.set(right, y + 1, 1, ID.lantern);
      break;
    case 1: // workshop: bench, kiln, barrel, crate
      f.set(left, y, back, ID.workbench); f.set(right, y, back, ID.kiln);
      f.set(left, y, 1, ID.barrel); f.set(right, y, 1, ID.crate);
      break;
    default: // library: shelves along the back wall and a lantern bench
      f.fill(left, y, back, right, y + 1, back, ID.bookshelf);
      f.set(right, y, 1, ID.workbench); f.set(right, y + 1, 1, ID.lantern);
  }
  if (hw >= 3) { f.set(0, y, 3, ID.crate); }
  furnishHouse(f, s);
}

/**
 * Command. A roofed well: a stone ring around water, four posts and a shingle cap. The water cell sits at ground level.
 *
 * @param {object} f - frame centred on the well (local (0, 0) is the water)
 * @param {number} L - ground y
 */
export function drawWell(f, L) {
  f.fill(-1, L, -1, 1, L, 1, ID.stone_brick);
  f.fill(-1, L + 1, -1, 1, L + 1, 1, ID.stone_brick);
  f.set(0, L, 0, ID.water_8); f.set(0, L - 1, 0, ID.water_8); f.set(0, L + 1, 0, 0);
  for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.fill(u, L + 2, v, u, L + 3, v, ID.oak_log);
  f.fill(-1, L + 4, -1, 1, L + 4, 1, ID.shingle_red_slab);
  f.set(0, L + 4, 0, ID.shingle_red);
  f.set(0, L + 3, 0, ID.hang_lantern); // it hangs from the roof
}

/** Command. A lamp post: an iron pole three blocks tall with a lamp head on top (garden/blocks.js). */
export function drawLamp(f, u, L, v) {
  f.fill(u, L + 1, v, u, L + 3, v, ID.lamp_post);
  f.set(u, L + 4, v, ID.lamp_post_head);
}

/**
 * Command. A fenced farm plot with crop rows, a water channel and a scarecrow. Local u -hw..hw across, v 0..d - 1 deep, the
 * gate is the middle of the v = 0 side.
 *
 * @param {object} f - frame
 * @param {number} L - ground y
 * @param {number} hw - half width
 * @param {number} d - depth
 * @param {number} kind - 0..2, which crops
 */
export function drawFarm(f, L, hw, d, kind) {
  f.fill(-hw, L, 0, hw, L, d - 1, ID.dirt);
  const crops = [[ID.sprout_a, ID.sprout_b], [ID.flower_sunpoppy, ID.sprout_b], [ID.berry_bush, ID.flower_bluebell]][kind % 3];
  for (let u = -hw + 1; u <= hw - 1; u++) {
    for (let v = 1; v <= d - 2; v++) {
      if (u === 0) { f.set(u, L, v, ID.water_8); continue; }
      f.set(u, L + 1, v, crops[(Math.abs(u) + (kind > 1 ? v : 0)) % 2]);
    }
  }
  f.fill(-hw, L + 1, 0, hw, L + 1, 0, ID.fence); f.set(0, L + 1, 0, 0);
  f.fill(-hw, L + 1, d - 1, hw, L + 1, d - 1, ID.fence);
  f.fill(-hw, L + 1, 0, -hw, L + 1, d - 1, ID.fence); f.fill(hw, L + 1, 0, hw, L + 1, d - 1, ID.fence);
  f.set(0, L, 0, ID.gravel);
  // scarecrow in the back right corner
  f.fill(hw - 1, L + 1, d - 2, hw - 1, L + 2, d - 2, ID.fence); f.set(hw - 1, L + 3, d - 2, ID.fluff_orange);
  f.set(hw - 2, L + 2, d - 2, ID.fluff_yellow); f.set(hw, L + 2, d - 2, ID.fluff_yellow);
}

/**
 * Command. A market stall: four posts, a striped fluff canopy, a counter of barrels and crates and a lantern. Front at v = 0.
 *
 * @param {object} f - frame
 * @param {number} L - ground y
 * @param {string} a - first canopy colour key ("red")
 * @param {string} b - second canopy colour key ("white")
 */
export function drawStall(f, L, a, b) {
  for (const [u, v] of [[-2, 0], [2, 0], [-2, 2], [2, 2]]) f.fill(u, L + 1, v, u, L + 3, v, ID.oak_log);
  for (let u = -2; u <= 2; u++) for (let v = -1; v <= 3; v++) f.set(u, L + 4, v, ID[`fluff_${(u + 2) % 2 === 0 ? a : b}`]);
  f.set(-1, L + 1, 0, ID.barrel); f.set(0, L + 1, 0, ID.crate); f.set(1, L + 1, 0, ID.barrel);
  f.set(0, L + 2, 0, ID.lantern);
  f.set(-1, L + 1, 2, ID.crate); f.set(1, L + 1, 2, ID.crate); f.set(1, L + 2, 2, ID.barrel);
}

/** Command. A short run of ladder up a wall: local (u, v) cell, y0..y1, against a wall behind it (toward +v). */
export function drawLadder(f, u, y0, y1, v) {
  f.fill(u, y0, v, u, y1, v, ladderId(f.face(0)));
}
