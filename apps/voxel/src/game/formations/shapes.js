/**
 * Pure maths of hanging and rising formations (stalactites, stalagmites, icicles, ice mounds). A formation is a stack of tapered one-block pieces.
 * A piece is a pair of widths in 16ths of a block: the width at its root end and the width at its tip end. Pieces join when the tip width of one equals
 * the root width of the next, so any length from 1 to a dozen blocks is built from a small ladder of pieces.
 */

/** Widest width a piece end can have: it fills the cell, so a root of 16 meets the rock around it. */
export const FULL = 16;
/** Width of a point. */
const POINT = 0;
/** The most a piece narrows over one block (steeper than this would show a notch at the joint). */
const MAX_DROP = 4;
/** Width at the end of a flared column foot, and the narrowest shaft a column keeps (16 to 12 to 8 are drops of 4). */
const FOOT = 12, MIN_SHAFT = 8;

/**
 * Pure function. Every piece (root width, tip width) the registry defines: straight shafts of width 2..14 and pieces that narrow by 2 or 4.
 *
 * @returns {Array<[number, number]>} [root, tip] pairs
 *
 * @example pieceList().length // 22
 * @example pieceList().some(([a, b]) => a === 8 && b === 4) // true
 * @example pieceList().some(([a, b]) => a === 16 && b === 16) // false (a full-width straight would be a plain cube)
 */
export function pieceList() {
  const out = [];
  for (let a = FULL; a >= POINT + 2; a -= 2) for (const drop of [0, 2, MAX_DROP]) {
    if (a === FULL && drop === 0) continue;
    if (a - drop >= POINT) out.push([a, a - drop]);
  }
  return out;
}

/**
 * Pure function. The pieces of one formation, from the root outward.
 *
 * Width falls from `root` to a point over `length` blocks along a concave curve (thick near the root, thin at the tip); `shape` below 1 keeps it fat for
 * longer. Every step is an even drop of at most 4 and the last piece ends in a point, so a root that is too wide for a short length gets a
 * stub that stops short (use `maxRoot` to pick a root that fits).
 *
 * @param {number} length - blocks, at least 1
 * @param {number} root - width at the root in 16ths, even, 2..16
 * @param {number} [shape] - 1 straight taper, below 1 a fatter body
 * @returns {Array<[number, number]>} one [root, tip] pair per block, root first
 *
 * @example formationPieces(4, 12).map(p => p.join("-")) // ["12-10", "10-8", "8-4", "4-0"]
 * @example formationPieces(2, 4).map(p => p.join("-")) // ["4-2", "2-0"]
 * @example formationPieces(3, 16).map(p => p.join("-")) // ["12-8", "8-4", "4-0"] (a root of 16 does not fit in 3 blocks: it is clamped to maxRoot(3))
 * @example formationPieces(1, 4).map(p => p.join("-")) // ["4-0"]
 */
export function formationPieces(length, root, shape = 0.8) {
  const out = [];
  let w = Math.min(root, maxRoot(length));
  for (let i = 0; i < length; i++) {
    const last = i === length - 1;
    const wanted = Math.round(w * Math.pow(1 - 1 / (length - i), shape) / 2) * 2; // the share of the remaining width this block keeps
    const tip = last ? POINT : Math.max(w - MAX_DROP, Math.min(w, wanted, (length - 1 - i) * MAX_DROP));
    out.push([w, tip]);
    w = tip;
  }
  return out;
}

/**
 * Pure function. The widest root a formation of `length` blocks can have (each block drops at most 4 and the last ends in a point).
 *
 * @example maxRoot(1) // 4
 * @example maxRoot(3) // 12
 * @example maxRoot(6) // 16
 */
export const maxRoot = length => Math.min(FULL, length * MAX_DROP);

/**
 * Pure function. The pieces of a column that joins a hanging and a rising formation across a gap: a flared foot at each end, a straight shaft between.
 *
 * @param {number} gap - blocks of air between ceiling and floor, at least 2
 * @param {number} shaft - width of the shaft in 16ths, even, 8..12
 * @returns {Array<{rise: boolean, root: number, tip: number}>} one piece per block from the ceiling down; a `rise` piece is a stalagmite-type piece
 *   (its root is the lower end)
 *
 * @example columnPieces(4, 8).map(p => `${p.rise ? "up" : "down"} ${p.root}-${p.tip}`) // ["down 16-12", "down 12-8", "up 12-8", "up 16-12"]
 * @example columnPieces(3, 8).map(p => `${p.rise ? "up" : "down"} ${p.root}-${p.tip}`) // ["down 16-12", "down 12-12", "up 16-12"]
 * @example columnPieces(2, 8).map(p => `${p.rise ? "up" : "down"} ${p.root}-${p.tip}`) // ["down 16-12", "up 16-12"]
 */
export function columnPieces(gap, shaft) {
  const w = Math.max(MIN_SHAFT, Math.min(FOOT, shaft));
  // edge i is the width where cell i - 1 meets cell i: full at both ends, a foot next to them, the shaft width between
  const edges = Array.from({length: gap + 1}, (_, i) => i === 0 || i === gap ? FULL : Math.min(i, gap - i) === 1 ? FOOT : w);
  const out = [];
  for (let i = 0; i < gap; i++) {
    const top = edges[i], bottom = edges[i + 1];
    out.push(top >= bottom ? {rise: false, root: top, tip: bottom} : {rise: true, root: bottom, tip: top});
  }
  return out;
}

/**
 * Pure function. Key of a piece block.
 *
 * @example pieceKey("stalac", 12, 8) // "stalac_12_8"
 */
export const pieceKey = (kind, root, tip) => `${kind}_${root}_${tip}`;
