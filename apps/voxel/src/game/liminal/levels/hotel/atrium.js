/**
 * The atrium: a square tower 43 blocks across, open from a flooded marble floor to a skylight of tinted glass, with a railed balcony ring on
 * every storey (K_MIN + 1 .. K_MAX), a shell wall behind the ring with the corridor openings, a stair tower along the west side of the void, and
 * lamp posts on the ring's inner edge. Everything repeats by storey, a pure function of y, so a column costs a few boxes per storey.
 * Every function is a Command (writes blocks through the column, clipped to it).
 */
import {B, frame} from "../../frame.js";
import {drawTower} from "./tower.js";
import {VOID, RING, SHELL, STOREY, K_MIN, K_MAX, floorY, atriumPart, paletteOf, opensTo, roll} from "./plan.js";

/** Inner edge of the ring (the rail line) and its outer edge (against the shell). */
const EDGE = VOID + 1, OUTER = VOID + RING;
/** Posts (marble with a lamp on top) on the rail line every POST_PITCH cells; rail gaps: share of rail cells left open, in runs of GAP_RUN. */
const POST_PITCH = 8, GAP_SHARE = 0.05, GAP_RUN = 3;
/** Half width of a wing's opening through the shell, of the lobby arch, and of a balcony door; rows of a corridor opening and of an arch. */
const OPENING_HALF = 2, ARCH_HALF = 5, GRAND_ROWS = STOREY - 1, DOOR_ROWS = 5;
/** Sconces on the ring's outer wall every SCONCE_PITCH cells, kept this far from an opening. */
const SCONCE_PITCH = 8, SCONCE_CLEAR = 3;
/** The stair tower: its west column, the entry row (the north end), and the column the rail gap spans. */
export const STAIR = {x: -VOID, z0: -VOID, cols: 5};
/** Water in the flooded floor: depth in blocks. */
const WATER_DEPTH = 2;
/** The width of the skylight's panes between ribs. */
const PANE = 4;

/** Pure function. Whether a rail cell on the ring's edge is left open (a fall to the storey below): a few short runs, never at the stair's entry. @example railGap(7, 3, -17, 5) // false or true, always the same */
export const railGap = (seed, k, x, z) => (z === -EDGE && x >= STAIR.x && x < STAIR.x + STAIR.cols) || roll(seed, k, Math.floor((x + 1000) / GAP_RUN) * 7 + Math.floor((z + 1000) / GAP_RUN), 99) < GAP_SHARE;

/**
 * Command. The whole atrium inside the column.
 *
 * @param {object} c - the column
 * @param {number} seed - integer seed
 */
export function drawAtrium(c, seed) {
  const W = frame(c, [0, 0, 0, 0], 0), bottom = floorY(K_MIN), top = floorY(K_MAX + 1);
  const x0 = Math.max(c.x0, -SHELL), x1 = Math.min(c.x1, SHELL), z0 = Math.max(c.z0, -SHELL), z1 = Math.min(c.z1, SHELL);
  const dark = B("lvl_hotel_dark"), marble = B("marble"), marbleDark = B("marble_dark"), brass = B("brass_plate"), water = B("water_8");
  c.box(x0, 1, z0, x1, bottom - 1, z1, dark); // the foundation under the whole tower
  c.box(x0, bottom, z0, x1, top, z1, 0);
  const glass = [B("glass_amber"), B("glass_red")];
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const part = atriumPart(x, z);
    if (part === "shell") { shellWall(c, x, z); continue; }
    const check = (x + z) & 1 ? marble : marbleDark;
    c.set(x, bottom, z, check); // the lowest floor
    if (part === "void") for (let y = bottom + 1; y <= bottom + WATER_DEPTH; y++) c.set(x, y, z, water);
    const rib = ((x + SHELL) % PANE === 0) || ((z + SHELL) % PANE === 0);
    c.set(x, top, z, rib ? brass : glass[(Math.floor((x + SHELL) / PANE) + Math.floor((z + SHELL) / PANE)) & 1]); // the skylight
  }
  for (let k = K_MIN + 1; k <= K_MAX; k++) ring(c, W, seed, k, x0, x1, z0, z1);
  curb(c, x0, x1, z0, z1);
  drawTower(c, {x: STAIR.x, z0: STAIR.z0, y0: bottom, storeys: K_MAX - K_MIN, block: "marble", stair: "marble", walled: true});
}

/** Command. A low marble curb round the flooded floor, open where the stair's landing is. */
function curb(c, x0, x1, z0, z1) {
  const y = floorY(K_MIN) + 1, marble = B("marble");
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const edge = Math.max(Math.abs(x), Math.abs(z)) === EDGE;
    if (edge && !(z === -EDGE && x >= STAIR.x && x < STAIR.x + STAIR.cols)) c.box(x, y, z, x, y + WATER_DEPTH - 1, z, marble);
  }
}

/** Command. One shell cell, all storeys: wainscot, damask, a brass cornice and a coffered band; the floors' edges are mahogany. */
function shellWall(c, x, z) {
  const brass = B("brass_plate"), coffer = B("lvl_coffer"), wood = B("lvl_mahogany");
  for (let k = K_MIN; k <= K_MAX; k++) {
    const y = floorY(k), pal = paletteOf(k);
    c.box(x, y, z, x, y + 2, z, wood); c.box(x, y + 3, z, x, y + STOREY - 3, z, B(pal.wall));
    c.set(x, y + STOREY - 2, z, brass); c.set(x, y + STOREY - 1, z, coffer);
  }
  c.set(x, floorY(K_MAX + 1), z, coffer);
}

/** Command. One storey's ring: floor pattern, rails, posts, sconces, and the openings through the shell. */
function ring(c, W, seed, k, x0, x1, z0, z1) {
  const y = floorY(k), pal = paletteOf(k), brass = B("brass_plate"), carpet = B(pal.carpet);
  const floor = [B(pal.ring), B(pal.ringAlt)], railX = B("lim_rail_x"), railZ = B("lim_rail_z"), post = B("pillar_star_marble"), lamp = B("lvl_hotel_lamp");
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (atriumPart(x, z) !== "ring") continue;
    const d = Math.max(Math.abs(x), Math.abs(z));
    c.set(x, y, z, d === EDGE ? brass : d === OUTER ? carpet : floor[(x + z) & 1]);
    if (d !== EDGE || railGap(seed, k, x, z)) continue;
    const onX = Math.abs(z) === EDGE, along = onX ? x : z;
    if (along % POST_PITCH === 0) { c.set(x, y + 1, z, post); c.set(x, y + 2, z, post); c.set(x, y + 3, z, lamp); }
    else c.set(x, y + 1, z, onX ? railX : railZ);
  }
  openings(c, k, y);
  sconces(W, k, y, x0, x1, z0, z1);
}

/** Command. The openings of a storey in the shell: a corridor on each side that has a wing, the lobby's arch and the ballroom's door at the bottom. */
function openings(c, k, y) {
  const cut = (side, half, rows) => {
    const a = {north: [-half, -SHELL, half, -SHELL], south: [-half, SHELL, half, SHELL], west: [-SHELL, -half, -SHELL, half], east: [SHELL, -half, SHELL, half]}[side];
    c.box(a[0], y + 1, a[1], a[2], y + rows, a[3], 0);
  };
  for (const side of ["north", "south", "west", "east"]) if (opensTo(side, k)) cut(side, OPENING_HALF, DOOR_ROWS);
  if (k === 0) { cut("south", ARCH_HALF, GRAND_ROWS); cut("east", ARCH_HALF, GRAND_ROWS); }
  if (k === 1) { cut("south", OPENING_HALF, DOOR_ROWS); cut("east", OPENING_HALF, DOOR_ROWS); }
}

/** Command. Wall lamps on the ring's outer wall, between the openings. */
function sconces(W, k, y, x0, x1, z0, z1) {
  const lamp = (x, z, f) => { if (x >= x0 && x <= x1 && z >= z0 && z <= z1) W.furn("lamp_sconce", x, y + 3, z, f); };
  const reach = SHELL - 1;
  for (let t = -OUTER + 4; t <= OUTER - 4; t += SCONCE_PITCH) {
    if (Math.abs(t) <= SCONCE_CLEAR) continue;
    lamp(t, -reach, 2); lamp(t, reach, 0); lamp(-reach, t, 1); lamp(reach, t, 3);
  }
}
