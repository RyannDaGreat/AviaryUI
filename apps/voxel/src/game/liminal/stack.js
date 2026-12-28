/**
 * The vertical plan of a Backrooms district (one 64 x 64 piece cell): which extra storeys it has above and below the main one, and where its
 * vertical features stand (stair towers, a double-height atrium with a bridge, railed pits, floor holes, a sunken room, a low platform).
 * Pure functions of (seed, cell, piece rectangle); nothing here touches blocks (gen.js draws the plan).
 *
 * Rules that keep every space escapable: a storey exists only if its stair tower was placed; every feature keeps FEATURE_GAP blocks clear of
 * the cell's set piece; the base layout leaves every feature open floor ZONE blocks round it (gen.js asks zoneAt), so a door never opens onto a wall.
 */
import {h01, DISTRICT, PIECE_RING} from "./layout.js";

/** Height of one storey: carpet to carpet, in blocks (three open rows, a ceiling, then five blocks of solid slab). The slab is thick so a void reads as a drop. */
export const STOREY = 10;
/** Blocks of open floor kept round every feature, and blocks kept between a feature and the set piece of its cell (so the two never touch). */
export const ZONE = 2, FEATURE_GAP = PIECE_RING + ZONE + 2;
/** Blocks kept between a feature and the cell edge: more than ZONE, so a feature's open zone stays inside its own cell. */
const EDGE = ZONE + 1;
/** Tries to find a free site for each feature. */
const TRIES = 6;
/** Share of cells with a storey above, with one below, with a sunken room, with a low platform. */
const SHARE = {up: 0.5, down: 0.45, sunk: 0.35, platform: 0.35, plenum: 0.4};
/** Features in the order they claim sites: kind, size (blocks along x, z), the storeys they touch (0 main, 1 above, -1 below), and the flag they need. */
const FEATURES = [
  {kind: "tower_up", size: [7, 7], storeys: [0, 1], need: "up"},
  {kind: "atrium", size: [12, 12], storeys: [0, 1], need: "up"},
  {kind: "tower_down", size: [7, 7], storeys: [-1, 0], need: "down"},
  {kind: "pit", size: [7, 7], storeys: [-1, 0], need: "down"},
  {kind: "sunk", size: [11, 8], storeys: [0], need: "sunk"},
  {kind: "platform", size: [8, 6], storeys: [0], need: "platform"},
  {kind: "plenum", size: [9, 9], storeys: [0], need: "plenum"},
];
const SALT = 7300;

/**
 * Pure function. Whether two inclusive rectangles [x0, z0, x1, z1] come within `gap` blocks of each other.
 *
 * @example near([0, 0, 4, 4], [8, 0, 12, 4], 3) // true
 * @example near([0, 0, 4, 4], [9, 0, 12, 4], 3) // false
 */
export const near = (a, b, gap) => a[0] - gap <= b[2] && a[2] + gap >= b[0] && a[1] - gap <= b[3] && a[3] + gap >= b[1];

/**
 * Pure function. The vertical plan of a piece cell.
 *
 * @param {number} seed @param {number} pi @param {number} pj - piece cell
 * @param {number[]|null} rect - the cell's set piece rectangle [x0, z0, x1, z1], or null
 * @returns {{up: boolean, down: boolean, features: {kind: string, rect: number[], storeys: number[]}[]}}
 * @example verticalPlan(1, 3, 4, null).features.every(f => f.rect[0] >= 3 * 64) // true
 * @example verticalPlan(1, 3, 4, null).features.length >= 0 // true
 */
export function verticalPlan(seed, pi, pj, rect) {
  const wants = {up: 0, down: 1, sunk: 2, platform: 3, plenum: 4};
  const want = Object.fromEntries(Object.entries(wants).map(([k, i]) => [k, h01(seed, pi, pj, SALT + i) < SHARE[k]]));
  const features = [];
  FEATURES.forEach((f, fi) => {
    if (!want[f.need]) return;
    for (let t = 0; t < TRIES; t++) {
      const room = [DISTRICT - 2 * EDGE - f.size[0] + 1, DISTRICT - 2 * EDGE - f.size[1] + 1];
      const x0 = pi * DISTRICT + EDGE + Math.floor(h01(seed, pi, pj, SALT + 10 + fi * 16 + t * 2) * room[0]);
      const z0 = pj * DISTRICT + EDGE + Math.floor(h01(seed, pi, pj, SALT + 11 + fi * 16 + t * 2) * room[1]);
      const r = [x0, z0, x0 + f.size[0] - 1, z0 + f.size[1] - 1];
      if (rect && near(r, rect, FEATURE_GAP)) continue;
      if (features.some(o => near(r, o.rect, 2 * ZONE + 1))) continue;
      features.push({kind: f.kind, rect: r, storeys: f.storeys});
      return;
    }
  });
  const has = k => features.some(f => f.kind === k);
  const up = has("tower_up"), down = has("tower_down");
  // a storey whose tower found no site does not exist, and its other features go with it
  return {up, down, features: features.filter(f => !f.storeys.includes(1) || up).filter(f => !f.storeys.includes(-1) || down)};
}

/**
 * Pure function. The features of a plan that touch a storey, as open-floor zones (rectangles grown by ZONE).
 *
 * @example zonesOf({features: [{kind: "pit", rect: [10, 10, 16, 16], storeys: [-1, 0]}]}, 0) // [[8, 8, 18, 18]]
 * @example zonesOf({features: [{kind: "pit", rect: [10, 10, 16, 16], storeys: [-1, 0]}]}, 1) // []
 */
export const zonesOf = (plan, storey) => plan.features.filter(f => f.storeys.includes(storey)).map(f => [f.rect[0] - ZONE, f.rect[1] - ZONE, f.rect[2] + ZONE, f.rect[3] + ZONE]);

/** Pure function. Whether (x, z) lies inside any of the rectangles. @example inAny([[0, 0, 5, 5]], 3, 3) // true */
export const inAny = (rects, x, z) => rects.some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
