/**
 * Stage 10: liquids settle. Basins were poured flat in earlier stages; this stage makes the result safe for the simulation:
 *   1. liquid inside solid cells is removed;
 *   2. unlike liquids that touch react: lava next to water turns that lava cell to basalt, sunsap next to water turns to amberstone,
 *      sunsap next to lava turns to cinder (the rules of DESIGN.md);
 *   3. any liquid cell that is not resting (open air below it, or open air beside it) is drained, cascading until every body is at rest.
 * Nothing is pushed around: a body that was poured wrongly simply loses its unstable top rows.
 */
import {T} from "../../data/tiles.js";
import {LIQ} from "../../consts.js";
import {SOLID} from "./grid.js";

const PLATFORM = new Uint8Array(SOLID.length).map((_, id) => (id === T.wood_platform || id === T.stone_platform || id === T.glass_platform || id === T.cloud_platform ? 1 : 0));
const NEIGHBOUR_PUSHES = 4;  // a drained cell can wake at most its four neighbours

/** Pure function. Which tile a mixing pair turns into, and which of the two cells turns: returns [tileId, 0|1] (0 = first cell, 1 = second) or null for equal types. @example reaction(LIQ.LAVA, LIQ.WATER) // [T.basalt, 0] */
export function reaction(a, b) {
  if (a === b) return null;
  const pair = a < b ? [a, b] : [b, a], flip = a < b ? 0 : 1;
  if (pair[0] === LIQ.WATER && pair[1] === LIQ.LAVA) return [T.basalt, 1 - flip];  // the lava cell
  if (pair[0] === LIQ.WATER && pair[1] === LIQ.SUNSAP) return [T.amberstone, 1 - flip];  // the sunsap cell
  return [T.cinder, 1 - flip];  // lava and sunsap: the sunsap cell
}

/** Command. Turn a liquid cell into a solid tile. */
function solidify(ctx, i, id) {
  ctx.tile[i] = id; ctx.liq[i] = 0; ctx.liqType[i] = 0;
}

/** Command. Stage entry point. */
export function runLiquids(ctx) {
  const {W, H, tile, liq, liqType} = ctx, n = W * H;
  const blocked = j => j < 0 || j >= n || SOLID[tile[j]] === 1 || PLATFORM[tile[j]] === 1 || liq[j] > 0;
  let liquidCells = 0;

  for (let i = 0; i < n; i++) {  // 1 + 2: clean up, then react
    if (liq[i] === 0) continue;
    if (SOLID[tile[i]]) { liq[i] = 0; liqType[i] = 0; continue; }
    for (const j of [i + 1, i + W]) {
      if (j >= n || liq[j] === 0 || (j === i + 1 && j % W === 0)) continue;
      const rule = reaction(liqType[i], liqType[j]);
      if (rule) { solidify(ctx, rule[1] === 0 ? i : j, rule[0]); break; }
    }
    if (liq[i] > 0) liquidCells++;
  }
  ctx.progress(0.5);

  const stack = new Int32Array(liquidCells * (1 + NEIGHBOUR_PUSHES) + 16);
  let top = 0;
  for (let i = 0; i < n; i++) if (liq[i] > 0) stack[top++] = i;
  while (top > 0) {  // 3: drain what is not at rest
    const i = stack[--top];
    if (liq[i] === 0) continue;
    const x = i % W;
    const leftOpen = x > 0 && !blocked(i - 1), rightOpen = x < W - 1 && !blocked(i + 1);
    if (!blocked(i + W) || leftOpen || rightOpen) {
      liq[i] = 0; liqType[i] = 0;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < n && liq[j] > 0) stack[top++] = j;
    }
  }
}
