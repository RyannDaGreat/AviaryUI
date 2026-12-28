/**
 * The fair booths of a funfair (owner msg 389, shopfronts295): a row of sellers either side of the main walk, between the cross walk and the rides and between the
 * rides and the gate, where the bays hold no ride. Each is a front of shops/fronts.js: cotton candy, candy apples, hot donuts, hot food, balloons, ring toss, a
 * shooting gallery, a fortune teller, cider. Shop kinds that do not belong at a fair (a smith, a bank) have no booth here.
 */
import {hash3} from "../noise.js";
import {rolesFor, LOT} from "../shops/fronts.js";
import {FEATURES, bayFrame, walksOf} from "./layout.js";

/** Distance of the booths' front row from the main walk's middle (the walk is 2 either side; the queue cell is the one in front of the front row). */
const FRONT_X = 4;
/** Distance between the middles of neighbouring booths along the walk (a lot is 5 wide), the margin kept clear round a ride, and the first and last middle along the walk. */
const PITCH = 5, RIDE_MARGIN = 2, Z_FIRST = -44, Z_LAST = 42;
/** Quarter turns of a booth that faces east (west of the walk) and one that faces west (the east side): rotateOffset maps local -v to +x at one turn, to -x at three. */
const FACES_EAST = 1, FACES_WEST = 3;
/** Hash salt of the booths of one fair. */
const BOOTH_SALT = 7730;

/** Pure function. Whether two [x0, z0, x1, z1] rectangles share a cell. @example touches([0, 0, 4, 4], [4, 4, 8, 8]) // true @example touches([0, 0, 3, 3], [4, 4, 8, 8]) // false */
const touches = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** Pure function. The park rectangle [x0, z0, x1, z1] a feature may fill, with the margin: its bay's middle, half its width and depth (a hub's centre and head bay may turn, so their square). */
function featureRect({kind, bay}) {
  const [cx, cz] = bayFrame(bay).centre, turns = bay.role === "centre" || bay.role === "head", {w, d} = FEATURES[kind];
  const hx = (turns ? Math.max(w, d) : w) / 2 + RIDE_MARGIN, hz = (turns ? Math.max(w, d) : d) / 2 + RIDE_MARGIN;
  return [Math.floor(cx - hx), Math.floor(cz - hz), Math.ceil(cx + hx), Math.ceil(cz + hz)];
}

/**
 * Pure function. The booths of a funfair at (x, z): park coordinates (x east, z south, the middle of the park is 0, 0) of each booth's front cell, its turn, the role it
 * sells and the seed of its front. Booths stand along the main walk on both sides wherever the lot touches no ride (a feature's rectangle with its margin) and no cross walk
 * or ring walk, and lies along the main walk: the cross layout has 16, the street layout fewer, the hub only the stretch between the ring and the gate.
 *
 * @param {number} seed - the world seed @param {number} x @param {number} z - the park's middle
 * @param {string} layout - "cross", "street" or "hub" @param {{kind: string, bay: object}[]} features - the feature of each bay (layout.js layoutOf)
 * @returns {{x: number, z: number, rot: number, role: string, seed: number}[]}
 *
 * @example boothsOf(1, 0, 80, "cross", layoutOf(1, 0, 80, {theme: "midway", layout: "cross"}).features).every(b => Math.abs(b.x) === 4) // true
 */
export function boothsOf(seed, x, z, layout, features) {
  const [main, ...cross] = walksOf(layout), rides = features.map(featureRect), spots = [];
  for (const side of [-1, 1]) for (let zc = Z_FIRST; zc <= Z_LAST; zc += PITCH) {
    const spot = {x: side * FRONT_X, z: zc, rot: side < 0 ? FACES_EAST : FACES_WEST}, lot = boothRect(spot, 0, 0);
    if (lot[1] < main[1] || lot[3] > main[3]) continue;
    if ([...rides, ...cross.map(w => [w[0] - 1, w[1] - 1, w[2] + 1, w[3] + 1])].some(r => touches(r, lot))) continue;
    spots.push(spot);
  }
  const roles = rolesFor("fair", spots.length, hash3(seed, x, z, BOOTH_SALT));
  return spots.map((s, i) => ({...s, role: roles[i], seed: hash3(seed, x + s.x, z + s.z, BOOTH_SALT + 1)}));
}

/** Pure function. The world rectangle [x0, z0, x1, z1] of a booth's lot for a park whose middle is (x, z). @example boothRect({x: -4, z: 6, rot: 1}, 0, 0) // [-7, 4, -3, 8] */
export function boothRect(b, x, z) {
  const [ox, oz] = [x + b.x, z + b.z];
  const turn = (u, v) => b.rot === 1 ? [ox - v, oz + u] : [ox + v, oz - u];
  const [ax, az] = turn(LOT.u0, LOT.v0), [cx, cz] = turn(LOT.u1, LOT.v1);
  return [Math.min(ax, cx), Math.min(az, cz), Math.max(ax, cx), Math.max(az, cz)];
}
