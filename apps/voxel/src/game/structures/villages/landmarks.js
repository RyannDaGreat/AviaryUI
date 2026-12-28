/**
 * Landmarks of an old village: the church on the square, the forge on the road in, the windmill on the high ground at the edge. Each draws
 * through a home frame (homes.js: u across, the door in the v = 0 wall at u = 0, local north -v is the front) on a lot that `itemSpec` sized.
 * References: a village church is a plain nave with a gable roof and a bell tower at one end; a forge is an open-fronted shed with the hearth
 * against the back wall and a tall chimney; a post or tower windmill has a tall tapered body, a cap and four sails on a horizontal axle.
 */
import {ID} from "../../blocks.js";
import {ladderId} from "../kit.js";
import {paneKeyOf} from "../../shapes/materials.js";
import {B, drawRoof, offsetFrame, STOREY} from "./homes.js";

/** Church: wall rows of the nave, the tower's rows from the floor to the floor of the bell chamber, the first pew row and the gap between pew rows. */
const NAVE_ROWS = 6, TOWER_ROWS = 10, PEW_FIRST = 3, PEW_EVERY = 2;
/** Church: distance (rows) between the tie beams across the nave. */
const TIE_SPACING = 3;
/** Forge: height of the open shed, and the chimney stack above the floor. */
const SHED_ROWS = 3, STACK_TOP = 8;
/** Mill: rows of the tower body (stone base, then plaster), rows of the stone base, height of the axle above the floor, and the length of a sail arm. */
const MILL_ROWS = 9, MILL_BASE_ROWS = 4, AXLE_ROWS = 8, SAIL_ARM = 5;

/**
 * Command. A church: a stone nave with tall windows, pews either side of an aisle, an altar table at the back, and a bell tower behind it with a
 * ladder up to the bell. The tower shares the nave's back wall through an arch.
 *
 * @param {object} f - frame made by homeFrame
 * @param {object} h - placed item: L, hw, d, wall (block key), roof (stair family key), door (door kind key), beam, seed
 */
export function drawChurch(f, h) {
  const {L, hw, d} = h, wall = B(h.wall), floor = B("flagstone"), pane = B(paneKeyOf("glass")), top = L + NAVE_ROWS;
  f.fill(-hw, L, 0, hw, L, d - 1, floor);
  for (const [u0, v0, u1, v1] of [[-hw, 0, hw, 0], [-hw, d - 1, hw, d - 1], [-hw, 0, -hw, d - 1], [hw, 0, hw, d - 1]]) f.fill(u0, L + 1, v0, u1, top, v1, wall);
  f.fill(-hw + 1, L + 1, 1, hw - 1, top, d - 2, 0);
  for (let v = 2; v < d - 2; v += 3) for (const u of [-hw, hw]) { // a tall window between two buttresses on each long side
    f.fill(u, L + 3, v, u, L + 4, v, pane);
    f.fill(u + Math.sign(u), L + 1, v - 1, u + Math.sign(u), L + 3, v - 1, wall);
    f.fill(u + Math.sign(u), L + 1, v + 1, u + Math.sign(u), L + 3, v + 1, wall);
  }
  f.fill(0, top - 2, 0, 0, top - 1, 0, pane); // a window over the door
  f.mb(h.door, 0, L + 1, 0, 0);
  for (let v = PEW_FIRST; v < d - 3; v += PEW_EVERY) for (const u of [-hw + 1, hw - 1]) f.set(u, L + 1, v, ID.bench_oak);
  f.fill(-1, L + 1, d - 3, 1, L + 1, d - 3, B("stone_brick")); f.set(0, L + 2, d - 3, ID.lantern); // the altar table
  f.set(-1, L + 2, d - 3, ID.bookshelf);
  for (let v = Math.floor(d / 2) % TIE_SPACING + TIE_SPACING; v < d - 1; v += TIE_SPACING) f.fill(-hw + 1, top, v, hw - 1, top, v, B("oak_planks")); // tie beams across the nave; a hanging lantern under each
  for (let v = Math.floor(d / 2) % TIE_SPACING + TIE_SPACING; v < d - 1; v += TIE_SPACING) f.set(0, top - 1, v, B("lantern_hanging"));
  drawRoof(f, {hw, d}, {roof: {kind: "gable", family: h.roof}, storeys: 1, walls: [h.wall]}, top, B(h.beam));
  /* The tower: a 3 by 3 box whose front row is the nave's back wall; a floor under the bell chamber, open between four posts, with a hip roof. */
  const t = offsetFrame(f, 0, d - 1), floorY = L + TOWER_ROWS;
  for (const [u0, v0, u1, v1] of [[-1, 0, 1, 0], [-1, 2, 1, 2], [-1, 0, -1, 2], [1, 0, 1, 2]]) t.fill(u0, L + 1, v0, u1, floorY, v1, wall);
  t.fill(0, L + 1, 1, 0, floorY + 2, 1, 0);
  f.fill(0, L + 1, d - 1, 0, L + 2, d - 1, 0); // the arch from the nave into the tower
  t.fill(-1, floorY, 0, 1, floorY, 2, wall);
  t.set(0, floorY + 1, 2, wall); // a stub of wall for the top ladder rung to lean on
  f.fill(0, L + 1, d, 0, floorY + 1, d, ladderId(f.face(0))); // up through the floor to the bell chamber
  for (const [u, v] of [[-1, 0], [1, 0], [-1, 2], [1, 2]]) t.fill(u, floorY + 1, v, u, floorY + 2, v, wall);
  t.set(0, floorY + 2, 1, ID.bell);
  drawRoof(t, {hw: 1, d: 3}, {roof: {kind: "hip", family: h.roof}, storeys: 1, walls: [h.wall]}, floorY + 3, B(h.beam));
}

/**
 * Command. A forge: a stone shed open at the front, the hearth and its chimney stack against the back wall, an anvil, a quench barrel and a gnome smith.
 *
 * @param {object} f - frame made by homeFrame
 * @param {object} h - placed item: L, hw, d, wall (block key), beam (block key)
 */
export function drawForge(f, h) {
  const {L, hw, d} = h, wall = B(h.wall), beam = B(h.beam), roof = SHED_ROWS + 1;
  f.fill(-hw, L, 0, hw, L, d - 1, B("gravel"));
  f.fill(-hw, L + 1, d - 1, hw, L + SHED_ROWS, d - 1, wall);
  for (const u of [-hw, hw]) f.fill(u, L + 1, 1, u, L + SHED_ROWS, d - 1, wall);
  for (const u of [-hw, hw]) f.fill(u, L + 1, 0, u, L + SHED_ROWS, 0, beam);
  f.fill(-hw - 1, L + roof, -1, hw + 1, L + roof, d, B("slate_tile_slab"));
  f.set(hw - 1, L + 1, d - 2, ID.forge);
  f.fill(hw - 1, L + 2, d - 2, hw - 1, L + STACK_TOP, d - 2, B("stone_brick")); // the chimney stack stands on the hearth and rises through the roof
  f.set(hw - 1, L + STACK_TOP + 1, d - 2, B("stone_wall"));
  f.set(0, L + 1, 2, ID.anvil); f.set(-hw + 1, L + 1, d - 2, ID.barrel); f.set(-hw + 1, L + 1, 1, ID.crate);
  f.set(0, L + SHED_ROWS, 1, B("lantern_hanging"));
  f.spawn("gnome", 0, L + 1, 1);
}

/**
 * Command. A windmill: a round-looking tower of stone below and plaster above, a door and a ladder inside, a thatch cap and four sails on an axle
 * out of the front wall. The sails stay above the door and turn in the same plane as the front wall.
 *
 * @param {object} f - frame made by homeFrame
 * @param {object} h - placed item: L, hw, d, wall (block key of the upper body), roof (family key), door
 */
export function drawMill(f, h) {
  const {L, hw, d} = h, stone = B("stone_brick"), upper = B(h.wall), top = L + MILL_ROWS;
  f.fill(-hw, L, 0, hw, L, d - 1, B("flagstone"));
  for (const [u0, v0, u1, v1] of [[-hw, 0, hw, 0], [-hw, d - 1, hw, d - 1], [-hw, 0, -hw, d - 1], [hw, 0, hw, d - 1]]) {
    f.fill(u0, L + 1, v0, u1, L + MILL_BASE_ROWS, v1, stone);
    f.fill(u0, L + MILL_BASE_ROWS + 1, v0, u1, top, v1, upper);
  }
  f.fill(-hw + 1, L + 1, 1, hw - 1, top, d - 2, 0);
  for (let y = L + STOREY; y < top; y += STOREY) f.fill(-hw + 1, y, 1, hw - 1, y, d - 2, B("oak_planks")); // floors, with a hatch for the ladder
  f.mb(h.door, 0, L + 1, 0, 0);
  f.fill(0, L + 1, d - 2, 0, top - 1, d - 2, ladderId(f.face(0)));
  f.set(-hw + 1, L + 1, d - 2, ID.barrel); f.set(hw - 1, L + 1, d - 2, ID.hay_bale); f.set(-hw + 1, L + 1, 1, ID.crate);
  for (const y of [L + 2, L + STOREY + 2, L + 2 * STOREY + 2]) for (const u of [-hw, hw]) f.set(u, y, Math.floor(d / 2), B(paneKeyOf("glass")));
  drawRoof(f, {hw, d}, {roof: {kind: "hip", family: h.roof}, storeys: 1, walls: [h.wall]}, top, B(h.beam));
  const axle = L + AXLE_ROWS, spar = B("oak_log_z"), cloth = ID.fluff_white;
  f.fill(0, axle, -1, 0, axle, 0, spar); // the axle, out through the front wall
  for (let k = 1; k <= SAIL_ARM; k++) for (const [du, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    f.set(du * k, axle + dy * k, -2, ID.fence);
    if (k > 1) f.set(du * k + (du === 0 ? 1 : 0), axle + dy * k + (dy === 0 ? 1 : 0), -2, cloth); // the cloth lies along one side of each spar
  }
  f.set(0, axle, -2, spar);
}
