/**
 * Great coasters, the supports under the new styles (pure data, drawn by `drawBoxes`): the dense timber trestle of a wooden coaster, the gantries of an inverted one
 * (a tall post beside the track with an arm that reaches the beam over the rails), and the lamps along the launch zone of a launch coaster. The other styles stand on the single
 * posts of tunnels.js. Everything here is decided once per course from its Track and the ground (`supportsFor`), so every chunk column agrees; nothing is placed in a cell that the
 * body of the train reaches (`bodyCells`), or in a cell of the ground (a brace through a hillside would turn rock into planks).
 * A support is a column of one block cell: [x, z, y0, y1, id] (the cells y0..y1 of the column at x, z), so a chunk looks up only its own columns.
 */
import {ID} from "../blocks.js";
import {BODY, undersideAt} from "../themepark/coaster.js";
import {postsOf, drawPosts} from "./tunnels.js";
import {HANG, HANG_BEAM, bodyUp} from "./body.js";

/** Wooden trestle: blocks of track between two bents, half the width of a bent (blocks from the track to each post), the blocks between rungs, and the lowest gap (blocks) under the track that gets a bent. */
const BENT = {gap: 4, half: 1.5, rung: 5, min: 2};
/** Inverted gantry: blocks of track between two gantries, how far a gantry looks along the track (blocks) for a sample where it fits, the post's distance from the beam, the least upright (up vector's y) a gantry's sample may be, the lowest gap (blocks) from the ground to the beam that gets one, and the height above which the post is chalk brick. */
const GANTRY = {gap: 9, slide: 4, offset: 2, upright: 0.8, min: 3, tall: 24};
/** Launch lamps: blocks of track between two lamps, how far (blocks) they stand to each side of the track, the posts' height (blocks), and the most the track may be over the ground or under it for a lamp to stand there. */
const LAMP = {gap: 6, side: 2.2, post: 2, over: 6, under: 1};
/** The sampling of the train's body volume: blocks between samples across and along the up vector, and the margin (blocks) added all round so that a sliver of a cell is counted too (the tests sample the body at other points). */
const VOLUME = {step: 0.3, margin: 0.2};
/** Cells are keyed by a number: x and z are offset by this much (so negative ones fit) and y is below 1024. */
const KEY = {offset: 1 << 20, zRange: 1 << 21, yRange: 1024};

/** Pure function. A number that names a cell. @example cellKey(0, 5, 0) !== cellKey(0, 5, 1) // true */
export const cellKey = (x, y, z) => ((x + KEY.offset) * KEY.zRange + (z + KEY.offset)) * KEY.yRange + y;

/** Pure function. The horizontal unit vector to the right of a direction, or null when it runs (nearly) up or down. @example sideOf([0, 0, -1]) // [1, -0] (east of a track that runs north) @example sideOf([0, 1, 0]) // null */
export function sideOf(T) {
  const l = Math.hypot(T[0], T[2]);
  return l < 0.3 ? null : [-T[2] / l, T[0] / l];
}

/**
 * Pure function. The cells of the body of the train along a track, as a Set of cell keys: from under the ties up to `up` blocks along the up vector, across the ties.
 * At every sample, with a margin all round, so no cell the body touches is missed.
 *
 * @param {import("../rails/track.js").Track} track @param {number} up - how far the body reaches over the track's points (body.js bodyUp)
 * @returns {Set<number>}
 */
export function bodyCells(track, up) {
  const cells = new Set(), half = BODY.across + VOLUME.margin, columns = Math.ceil(2 * half / VOLUME.step), across = Array.from({length: columns + 1}, (_, k) => -half + 2 * half * k / columns), reach = up + BODY.under + 2 * VOLUME.margin, rows = Math.ceil(reach / VOLUME.step);
  for (let i = 0; i < track.n; i++) {
    const p = track.P[i], T = track.T[i], U = track.U[i], S = [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]];
    for (const a of across) for (let k = 0; k <= rows; k++) {
      const v = -BODY.under - VOLUME.margin + reach * k / rows;
      cells.add(cellKey(Math.floor(p[0] + S[0] * a + U[0] * v), Math.floor(p[1] + S[1] * a + U[1] * v), Math.floor(p[2] + S[2] * a + U[2] * v)));
    }
  }
  return cells;
}

/** Pure function. The cells (as [x, y, z]) a straight line from a to b crosses, stepping half a block. @example lineCells([0, 0, 0], [3, 0, 0]).length // 4 */
export function lineCells(a, b) {
  const n = Math.max(1, Math.ceil(2 * Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])))), out = [];
  let last = null;
  for (let k = 0; k <= n; k++) {
    const c = [0, 1, 2].map(j => Math.floor(a[j] + (b[j] - a[j]) * k / n));
    if (!last || c[0] !== last[0] || c[1] !== last[1] || c[2] !== last[2]) out.push(c);
    last = c;
  }
  return out;
}

/** Command. Adds the cells of a line to a list of supports, those that are free of the train's body and over the ground (`ground(x, z, y)` is the top ground block there). */
function addLine(out, a, b, id, occupied, ground) {
  for (const [x, y, z] of lineCells(a, b)) if (y > ground(x, z, y) && !occupied.has(cellKey(x, y, z))) out.push(x, z, y, y, id);
}

/**
 * Pure function (given the Track). The timber trestle of a wooden coaster: every BENT.gap blocks of track a bent of two oak posts, one each side of the track, from the ground to just
 * under the ties, joined by plank rungs every BENT.rung blocks across, by crossed planks between the rungs (an X brace) and by rungs and X braces along the track to the next bent.
 * A bent whose posts would stand in the body of the train (another pass of the track, a loop) is left out.
 *
 * @param {import("../rails/track.js").Track} track @param {(x: number, z: number, y: number) => number} ground - the ground under a point at height y
 * @param {Set<number>} occupied - `bodyCells`
 * @returns {number[]} supports, 5 numbers each
 */
export function trestleOf(track, ground, occupied) {
  const out = [], bents = [];
  for (let s = 0; s < track.length; s += BENT.gap) {
    const i = Math.round(s / track.h), p = track.P[i], side = sideOf(track.T[i]);
    if (!side) { bents.push(null); continue; }
    const under = undersideAt(track, i), top = Math.floor(under) - 1;
    const posts = [1, -1].map(sign => { const x = Math.floor(p[0] + side[0] * BENT.half * sign), z = Math.floor(p[2] + side[1] * BENT.half * sign); return {x, z, ground: ground(x, z, under)}; });
    if (top - Math.max(posts[0].ground, posts[1].ground) < BENT.min) { bents.push(null); continue; }
    let clear = true;
    for (const q of posts) for (let y = q.ground + 1; y <= top && clear; y++) clear = !occupied.has(cellKey(q.x, y, q.z));
    if (!clear) { bents.push(null); continue; }
    for (const q of posts) out.push(q.x, q.z, q.ground - 2, top, ID.oak_log);
    bents.push({posts, top});
  }
  const rungs = bent => { const low = Math.max(bent.posts[0].ground, bent.posts[1].ground) + 1, ys = []; for (let y = bent.top; y > low; y -= BENT.rung) ys.push(y); return ys; };
  const add = (a, b) => addLine(out, a, b, ID.oak_planks, occupied, ground);
  bents.forEach((bent, k) => {
    if (!bent) return;
    const ys = rungs(bent), [a, b] = bent.posts, at = (q, y) => [q.x, y, q.z];
    ys.forEach((y, r) => {
      add(at(a, y), at(b, y)); // the rung across
      if (r + 1 < ys.length) { add(at(a, y), at(b, ys[r + 1])); add(at(b, y), at(a, ys[r + 1])); } // the X brace between two rungs
    });
    const next = bents[k + 1];
    if (!next) return;
    const nys = rungs(next);
    for (const [p, q] of [[0, 0], [1, 1]]) ys.forEach((y, r) => { // along the track to the next bent: a rung, and a brace down to its next rung
      if (nys[r] === undefined) return;
      add(at(bent.posts[p], y), at(next.posts[q], nys[r]));
      if (nys[r + 1] !== undefined) add(at(bent.posts[p], y), at(next.posts[q], nys[r + 1]));
      if (ys[r + 1] !== undefined) add(at(bent.posts[p], ys[r + 1]), at(next.posts[q], nys[r]));
    });
  });
  return out;
}

/**
 * Pure function (given the Track). The gantries of an inverted coaster: about every GANTRY.gap blocks, at the first sample within GANTRY.slide where the track is upright and the cells fit, a post
 * beside the track (alternating sides) from the ground up to the height of the beam over the rails, and an arm of cells along that height to the cell that holds the beam.
 *
 * @param {import("../rails/track.js").Track} track @param {(x: number, z: number, y: number) => number} ground @param {Set<number>} occupied - `bodyCells`
 * @returns {number[]} supports, 5 numbers each
 */
export function gantriesOf(track, ground, occupied) {
  const out = [], reach = HANG + HANG_BEAM;
  let sign = 1;
  for (let s = GANTRY.gap / 2; s < track.length; s += GANTRY.gap) {
    for (let d = 0; d <= GANTRY.slide; d++) {
      const found = [d, -d].some(delta => {
        const i = Math.round((s + delta) / track.h);
        if (i < 0 || i >= track.n) return false;
        const p = track.P[i], U = track.U[i], side = sideOf(track.T[i]);
        if (!side || U[1] < GANTRY.upright) return false;
        const q = [0, 1, 2].map(a => p[a] + U[a] * reach), y = Math.floor(q[1]), px = Math.floor(q[0] + side[0] * GANTRY.offset * sign), pz = Math.floor(q[2] + side[1] * GANTRY.offset * sign), base = ground(px, pz, y);
        if (y - base < GANTRY.min) return false;
        const arm = lineCells([q[0] + side[0] * GANTRY.offset * sign, y, q[2] + side[1] * GANTRY.offset * sign], [q[0], y, q[2]]);
        if (arm.some(([x, , z]) => occupied.has(cellKey(x, y, z))) || (() => { for (let k = base + 1; k <= y; k++) if (occupied.has(cellKey(px, k, pz))) return true; return false; })()) return false;
        out.push(px, pz, base - 2, y, y - base > GANTRY.tall ? ID.chalk_brick : ID.oak_log);
        for (const [x, , z] of arm) out.push(x, z, y, y, ID.oak_planks);
        return true;
      });
      if (found) { sign = -sign; break; }
    }
  }
  return out;
}

/**
 * Pure function (given the Track). Lamps along a boost zone: every LAMP.gap blocks on both sides of the track a short oak post with a lantern on it, wherever the track is near the ground (not in a
 * cutting or high on posts). The launch zone is where the magnets are: the lamps (and the bright ties of mesh.js) tell a visitor why the cart is thrown out of the station.
 *
 * @param {import("../rails/track.js").Track} track @param {{from: number, to: number}} zone @param {(x: number, z: number, y: number) => number} ground
 * @returns {number[]} supports, 5 numbers each
 */
export function lampsOf(track, zone, ground) {
  const out = [];
  for (let s = zone.from; s <= zone.to; s += LAMP.gap) {
    const i = Math.round(s / track.h), p = track.P[i], side = sideOf(track.T[i]);
    if (!side) continue;
    for (const sign of [1, -1]) {
      const x = Math.floor(p[0] + side[0] * LAMP.side * sign), z = Math.floor(p[2] + side[1] * LAMP.side * sign), base = ground(x, z, p[1]), gap = p[1] - (base + 1);
      if (gap > LAMP.over || gap < -LAMP.under) continue;
      out.push(x, z, base + 1, base + LAMP.post, ID.oak_log, x, z, base + LAMP.post + 1, base + LAMP.post + 1, ID.lantern);
    }
  }
  return out;
}

/** Pure function. A flat list of supports (5 numbers each) as columns by chunk: Map "cx,cz" -> numbers of the supports there. @example bucketByChunk([20, 3, 0, 5, 1]).get("1,0") // [0] */
export function bucketByChunk(list) {
  const map = new Map();
  for (let k = 0; k < list.length; k += 5) {
    const key = `${list[k] >> 4},${list[k + 1] >> 4}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(k);
  }
  return map;
}

/** Command. Draws the supports of a list (bucketed by `bucketByChunk`) that stand in this column. */
export function drawBoxes(b, list, buckets) {
  for (let cz = b.z0 >> 4; cz <= b.z1 >> 4; cz++) for (let cx = b.x0 >> 4; cx <= b.x1 >> 4; cx++) {
    for (const k of buckets.get(`${cx},${cz}`) ?? []) if (b.inside(list[k], list[k + 1])) b.fill(list[k], list[k + 2], list[k + 1], list[k], list[k + 3], list[k + 1], list[k + 4]);
  }
}

/**
 * Query. The supports of a course by style: `{draw(b)}` that draws those in a column. Ridge, wild, hyper, extreme and sky stand on the posts of tunnels.js (as they always did); wooden on the
 * trestle; inverted on gantries; launch on posts and lamps along the boost zone.
 *
 * @param {string} style @param {import("../rails/track.js").Track} track - the whole course @param {(x: number, z: number, y: number) => number} ground @param {object[]} zones
 */
export function supportsFor(style, track, ground, zones) {
  if (style === "wooden" || style === "inverted") {
    const occupied = bodyCells(track, bodyUp(style)), list = style === "wooden" ? trestleOf(track, ground, occupied) : gantriesOf(track, ground, occupied), buckets = bucketByChunk(list);
    return {draw: b => drawBoxes(b, list, buckets), count: list.length / 5};
  }
  const posts = postsOf(track, ground), lamps = style === "launch" ? zones.filter(z => z.kind === "boost").flatMap(z => lampsOf(track, z, ground)) : [], buckets = bucketByChunk(lamps);
  return {
    draw: b => {
      drawPosts(b, posts.filter(p => p[0] >= b.x0 && p[0] <= b.x1 && p[1] >= b.z0 && p[1] <= b.z1));
      drawBoxes(b, lamps, buckets);
    },
    count: posts.length,
  };
}
