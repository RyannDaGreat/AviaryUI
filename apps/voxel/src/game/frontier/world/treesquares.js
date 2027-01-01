// The painter's trees of the landscape, kept by square so the woodcutter's far search (tradeerrands.js farTree) does not ask the ground for 641 000 squares each time it looks.
// Only the STATIC part of a tree is kept (where it grows: paint.js treeCandidate). Whether a tree still stands, whether its land is loaded and whether it is claimed are asked of the world on every look.
import {treeCandidate} from "./paint.js";

/** Squares on a side of one tile of the memo. Each tile is made once per ground (TILE_SQUARES ** 2 treeCandidate calls, a few ms), and every grove's search shares them. Not approved by the owner (a sharing grain, not a limit on anything). */
const TILE_SQUARES = 64;

/** Per ground: {revision, tiles, rings}. A WeakMap, so a ground that is dropped takes its memo with it. */
const memos = new WeakMap();

/**
 * Command (creates or resets the memo of a ground). The memo of a ground: made again when the ground's `revision` changed (paint.js makeGround: addRoad and addPad change roads and heights, which decide where trees grow).
 * @param {{revision: number}} ground @returns {{revision: number, tiles: Map<string, object[]>, rings: Map<string, object[][]>}}
 */
function memoOf(ground) {
  let memo = memos.get(ground);
  if (!memo || memo.revision !== ground.revision) memos.set(ground, memo = {revision: ground.revision, tiles: new Map(), rings: new Map()});
  return memo;
}

/**
 * Command (fills the memo's tile). The trees (not cacti) that grow in one tile of squares, in square order (z row first, then x).
 * @param {object} ground @param {object} memo @param {number} tx @param {number} tz - tile numbers (square / TILE_SQUARES) @returns {Array<{x: number, z: number, h: number, p: string, gx: number, gz: number}>}
 */
function tileTrees(ground, memo, tx, tz) {
  const key = `${tx},${tz}`;
  let list = memo.tiles.get(key);
  if (list) return list;
  list = [];
  for (let gz = tz * TILE_SQUARES; gz < (tz + 1) * TILE_SQUARES; gz++) for (let gx = tx * TILE_SQUARES; gx < (tx + 1) * TILE_SQUARES; gx++) {
    const t = treeCandidate(ground, gx, gz);
    if (t && t.biome !== "desert") list.push(Object.freeze({x: t.x, z: t.z, h: t.h, p: `far${t.x},${t.z}`, gx, gz}));
  }
  memo.tiles.set(key, list);
  return list;
}

/**
 * Pure function. Sorts squares' trees into rings round a centre square: ring r holds the trees whose square lies at Chebyshev distance r, in square order (z row first, then x), the order a scan of the ring visits them.
 * @param {Array<{gx: number, gz: number}>} trees @param {number} cx @param {number} cz - the centre square @param {number} maxRing @returns {Array<Array>} maxRing + 1 lists
 * @example ringsOf([{gx: 1, gz: 0}, {gx: 0, gz: 0}, {gx: -2, gz: 1}, {gx: 9, gz: 9}], 0, 0, 2).map(r => r.length) // [1, 1, 1]  (the tree at 9,9 is past ring 2)
 * @example ringsOf([{gx: 1, gz: 1}, {gx: -1, gz: -1}], 0, 0, 1)[1].map(t => t.gx) // [-1, 1]  (row z = -1 first)
 */
export function ringsOf(trees, cx, cz, maxRing) {
  const rings = Array.from({length: maxRing + 1}, () => []);
  for (const t of trees) {
    const ring = Math.max(Math.abs(t.gx - cx), Math.abs(t.gz - cz));
    if (ring <= maxRing) rings[ring].push(t);
  }
  for (const ring of rings) ring.sort((a, b) => a.gz - b.gz || a.gx - b.gx);
  return rings;
}

/**
 * Command (fills the memo: tiles once per ground and revision, rings once per centre square). The trees of the landscape in rings of squares round square (cx, cz), nearest ring first, exactly the trees (and the order) of a scan of
 * treeCandidate over those rings with desert squares left out. A tree in the lists is only where a tree GROWS: the caller still asks the world whether it stands.
 * @param {object} ground - paint.js makeGround result (its `revision` says when its roads and pads changed) @param {number} cx @param {number} cz - the centre square @param {number} maxRing
 * @returns {Array<Array<{x: number, z: number, h: number, p: string}>>} maxRing + 1 lists
 */
export function treeRings(ground, cx, cz, maxRing) {
  const memo = memoOf(ground), key = `${cx},${cz},${maxRing}`;
  let rings = memo.rings.get(key);
  if (rings) return rings;
  const all = [];
  for (let tz = Math.floor((cz - maxRing) / TILE_SQUARES); tz <= Math.floor((cz + maxRing) / TILE_SQUARES); tz++)
    for (let tx = Math.floor((cx - maxRing) / TILE_SQUARES); tx <= Math.floor((cx + maxRing) / TILE_SQUARES); tx++) for (const t of tileTrees(ground, memo, tx, tz)) all.push(t);
  memo.rings.set(key, rings = ringsOf(all, cx, cz, maxRing));
  return rings;
}
