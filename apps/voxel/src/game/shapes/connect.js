/**
 * Connecting blocks: fences, walls, glass panes, iron bars and rope rails. A connector stores nothing about its neighbours: which arms it
 * has is read from the blocks around it whenever it is meshed, collided with or aimed at.
 *
 * A connector has a group name and a list of groups it joins (`links`); every connector also joins a solid full block, and a fence-like
 * connector joins a gate whose panel runs along the arm. Collision is the same shape as the model but a full-height, continuous bar, and
 * fences and walls are 1.6 blocks tall so a jump does not clear them.
 */

/** Collision height in 16ths of fences and walls: a jump rises 1.54 blocks (24.6 sixteenths), so this stays above that or a jump hops the fence. */
export const FENCE_HEIGHT = 26;
/** Block height in 16ths. */
const CELL = 16;

/**
 * Styles of connector. post = [x0, z0, x1, z1] of the centre post; arm = [a, b] thickness range of an arm across the other axis; bands = heights
 * [y0, y1] of the horizontal pieces of an arm; collide = collision height; bar = draw a straight run as one bar without the post;
 * postH = height of the post when it is not a full block (hedges, edging); alone = the one box drawn when nothing is joined (a trellis is a panel, not a post).
 */
export const CONNECT_STYLES = {
  fence: {post: [5, 5, 11, 11], arm: [6.5, 9.5], bands: [[6, 9], [12, 15]], collide: FENCE_HEIGHT, bar: false},
  rail: {post: [7, 7, 9, 9], arm: [6.5, 9.5], bands: [[6, 9], [12, 15]], collide: FENCE_HEIGHT, bar: false},
  wall: {post: [4, 4, 12, 12], arm: [5, 11], bands: [[0, 14]], collide: FENCE_HEIGHT, bar: true},
  bars: {post: [6, 6, 10, 10], arm: [7, 9], bands: [[0, 16]], collide: CELL, bar: false},
  pane: {post: [7, 7, 9, 9], arm: [7, 9], bands: [[0, 16]], collide: CELL, bar: false},
  /* garden (garden/blocks.js): wrought iron railing, clipped hedge, lattice panel, low path edging */
  iron: {post: [7, 7, 9, 9], arm: [7, 9], bands: [[0, 16]], collide: FENCE_HEIGHT, bar: false},
  hedge: {post: [3, 3, 13, 13], arm: [3, 13], bands: [[0, 14]], collide: FENCE_HEIGHT, bar: true, postH: 14},
  trellis: {post: [7, 7, 9, 9], arm: [7, 9], bands: [[0, 16]], collide: CELL, bar: false, alone: [0, 0, 7, 16, 16, 9]},
  edging: {post: [5, 5, 11, 11], arm: [5, 11], bands: [[0, 5]], collide: 5, bar: true, postH: 5},
};

/** Direction order of the arms: 0 n (-z), 1 e (+x), 2 s (+z), 3 w (-x). */
const ARM_OF_DIRECTION = [
  (s, y0, y1) => [s.arm[0], y0, 0, s.arm[1], y1, s.post[1]],
  (s, y0, y1) => [s.post[2], y0, s.arm[0], CELL, y1, s.arm[1]],
  (s, y0, y1) => [s.arm[0], y0, s.post[3], s.arm[1], y1, CELL],
  (s, y0, y1) => [0, y0, s.arm[0], s.post[0], y1, s.arm[1]],
];

/**
 * Pure function. Visual and collision boxes of a connector.
 *
 * @param {keyof CONNECT_STYLES} styleName
 * @param {boolean[]} arms - which of n, e, s, w are joined
 * @returns {{visual: number[][], collide: number[][]}} boxes in 16ths
 *
 * @example connectBoxes("pane", [false, false, false, false]).visual // [[7, 0, 7, 9, 16, 9]]
 * @example connectBoxes("pane", [false, true, false, false]).visual // [[7, 0, 7, 9, 16, 9], [9, 0, 7, 16, 16, 9]]
 * @example connectBoxes("wall", [false, true, false, true]).visual // [[0, 0, 5, 16, 14, 11]]
 * @example connectBoxes("fence", [false, true, false, false]).collide.length // 2
 * @example connectBoxes("trellis", [false, false, false, false]).visual // [[0, 0, 7, 16, 16, 9]] (a lone trellis is a panel)
 * @example connectBoxes("edging", [false, true, false, true]).collide // [[0, 0, 5, 16, 5, 11]] (low enough to step over)
 */
export function connectBoxes(styleName, arms) {
  const s = CONNECT_STYLES[styleName];
  const post = [s.post[0], 0, s.post[1], s.post[2], s.postH ?? CELL, s.post[3]];
  const joined = [0, 1, 2, 3].filter(d => arms[d]);
  if (s.alone && !joined.length) return {visual: [s.alone], collide: [[s.alone[0], s.alone[1], s.alone[2], s.alone[3], s.collide, s.alone[5]]]};
  const straight = s.bar && joined.length === 2 && (joined[0] & 1) === (joined[1] & 1);
  if (straight) {
    const bar = joined[0] & 1 ? (y0, y1) => [0, y0, s.arm[0], CELL, y1, s.arm[1]] : (y0, y1) => [s.arm[0], y0, 0, s.arm[1], y1, CELL];
    return {visual: s.bands.map(([y0, y1]) => bar(y0, y1)), collide: [bar(0, s.collide)]};
  }
  const visual = [post], collide = [[post[0], 0, post[2], post[3], s.collide, post[5]]];
  for (const d of joined) {
    for (const [y0, y1] of s.bands) visual.push(ARM_OF_DIRECTION[d](s, y0, y1));
    collide.push(ARM_OF_DIRECTION[d](s, 0, s.collide));
  }
  return {visual, collide};
}
