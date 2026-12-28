/**
 * The after-pass (owner msg 342: "if there are floating signs an after-pass should detect them"). It runs on every column that a structure drew into, once all
 * its structures are drawn, and finds what stands in the air:
 *  - a wall-mounted block (wall torch, ladder, ...) with no wall behind it: removed;
 *  - a block that stands on the floor (lantern, candle, campfire ...) with air under it: re-supported with a stone brick when one air cell lies over solid
 *    ground (a levelling cut left a one-block step), else removed;
 *  - a block that hangs (hanging lantern, ceiling decoration) with nothing over it: removed;
 *  - a door whose cells have no wall at their sides (all of them free-standing): removed;
 *  - a wall board (shop sign, town ledger) with no wall behind it: removed;
 *  - a shop keeper standing in the open (no solid block over him: his shop is gone): removed (keepers of shop buildings only, not the map seller of a plaza).
 * Plants (a hanging vine whose tree the levelling cleared, a spike post over a filled hole) are judged like any other attached block. Rails are left alone (the rail pass of the coherence checker judges them).
 *
 * Nothing is fixed silently: every fix is counted in `afterPassStats` (kind of fix to number), which tests/structure_overlap.mjs prints.
 *
 * The pass looks at a cell only inside its own column. A support in the next column cannot be read (get returns -1 there, which counts as supported), so a
 * block on a column border may stay although its support is missing: the pass never deletes what it cannot judge.
 */
import {blocks, ID} from "../blocks.js";
import {multiblockInfo, kindOf} from "../multiblock/define.js";
import {anchorOfPart, cellOfPart} from "../multiblock/geometry.js";
import {attachedSupported} from "../support.js";
import {STEP, Y_MIN, makeBuilder} from "./kit.js";
import {KIND} from "../shops/kinds.js";

/** A shop keeper is "in the open" when no solid block lies within this many cells over his head (shop ceilings, stall canopies and awnings are within it). */
const ROOF_REACH = 14;
/** Wall boards the after-pass judges: spawn records of kind "@prop" with a lean and a facing (shops/interiors.js drawShopSign, drawLedgerBoard). A shop front (shops/fronts.js: `front: true` on its sign and keeper) stands on its own posts, poles and easel, not on a wall, and has its own tested support: the pass leaves its records alone. */
const isBoard = s => s.kind === "@prop" && s.lean !== undefined && s.rot !== undefined && !s.front;

const stats = {};
/** Query. What the after-pass fixed so far: {fix kind: count}. */
export const afterPassStats = () => ({...stats});
/** Command. Clears the counts. */
export const resetAfterPassStats = () => { for (const k of Object.keys(stats)) delete stats[k]; };
const count = what => { stats[what] = (stats[what] ?? 0) + 1; };

let tables = null;
/** Query (built once, at the first column: the multiblock kinds exist once blocks.js has run). Per block id: 1 for a block the pass may fix, 1 for solid, 1 for a door part. */
function tablesOf() {
  if (tables) return tables;
  const fixable = new Uint8Array(blocks.length), solid = new Uint8Array(blocks.length), door = new Uint8Array(blocks.length);
  for (const d of blocks) {
    if (d.attached && !d.rail) fixable[d.id] = 1;
    if (d.solid && !d.liquid) solid[d.id] = 1;
    if (/^(door|gate|garage|portcullis|shutter)/.test(multiblockInfo(d.id)?.kind ?? "")) door[d.id] = 1;
  }
  return (tables = {fixable, solid, door});
}

/**
 * Command. Fixes the orphans of one column (see the header). Mutates the column's blocks through ctx.set and removes spawn records from ctx.spawns.
 *
 * @param {object} ctx - the structure context (get, set, spawns, top)
 * @param {{x0: number, z0: number, x1: number, z1: number, inside: Function, written: {lo: number, hi: number}}} b - the column builder: its rectangle and the heights that structures wrote
 * @param {number} spawnsFrom - index in ctx.spawns of the first record a structure added
 */
export function afterPass(ctx, b, spawnsFrom) {
  const {fixable, solid, door} = tablesOf(), world = {getBlock: ctx.get};
  const y0 = Math.max(Y_MIN, b.written.lo - 1), y1 = Math.min(ctx.top, b.written.hi + 1);
  const isSolid = (x, y, z) => { const id = ctx.get(x, y, z); return id > 0 && solid[id] === 1; };
  const doors = new Map();
  // Scan up, then repeat while something was removed: a hanging chain (stalactite pieces) loses its lower pieces only after the piece over them went.
  for (let changed = true; changed;) {
    changed = false;
    for (let y = y0; y <= y1; y++) for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) {
      const id = ctx.get(x, y, z);
      if (id <= 0) continue;
      if (door[id]) { const info = multiblockInfo(id), anchor = anchorOfPart([x, y, z], info.facing, info.part); doors.set(`${info.kind}@${anchor}`, {info, anchor}); continue; }
      if (!fixable[id] || attachedSupported(world, x, y, z, blocks[id])) continue;
      const d = blocks[id];
      changed = true;
      if (d.attached === "floor" && !isSolid(x, y - 1, z) && ctx.get(x, y - 1, z) === 0 && isSolid(x, y - 2, z)) { ctx.set(x, y - 1, z, ID.stone_brick); count(`floor_block_resupported:${d.key}`); continue; }
      ctx.set(x, y, z, 0);
      count(`${d.attached}_block_removed:${d.key}`);
    }
  }
  for (const {info, anchor} of doors.values()) removeFreeStandingDoor(ctx, b, info, anchor, isSolid);
  judgeSpawns(ctx, b, spawnsFrom, isSolid);
}


/**
 * Command. Removes a door (all its parts) when none of its cells has a solid block at its side. Skips doors that reach out of the column (cannot be judged).
 *
 * @param {object} ctx @param {object} b @param {{kind: string, facing: number}} info @param {number[]} anchor @param {Function} isSolid
 */
function removeFreeStandingDoor(ctx, b, info, anchor, isSolid) {
  const kind = kindOf(info.kind), cells = kind.parts.map(p => cellOfPart(anchor, info.facing, [p.i, p.j, p.m]));
  if (!cells.every(([x, , z]) => b.inside(x, z))) return;
  const own = new Set(cells.map(c => c.join()));
  const held = cells.some(([x, y, z]) => STEP.some(([dx, dz]) => { const id = ctx.get(x + dx, y, z + dz); return id < 0 || (!own.has(`${x + dx},${y},${z + dz}`) && isSolid(x + dx, y, z + dz)); }));
  if (held) return;
  for (const [x, y, z] of cells) ctx.set(x, y, z, 0);
  count("door_free_standing_removed");
}

/**
 * Command. Drops the spawn records a structure added that stand on nothing: wall boards with no wall behind them, shop keepers with no roof.
 *
 * @param {object} ctx @param {object} b @param {number} from - first record to judge @param {Function} isSolid
 */
function judgeSpawns(ctx, b, from, isSolid) {
  const kept = ctx.spawns.slice(0, from);
  for (const s of ctx.spawns.slice(from)) {
    const x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z);
    if (isBoard(s)) {
      const [dx, dz] = STEP[s.rot];
      if (b.inside(x - dx, z - dz) && !isSolid(x - dx, y, z - dz)) { count(`${s.prop}_board_removed`); continue; }
    } else if (s.kind === "gnome" && KIND[s.shop] && !s.front) { // a keeper of a shop building (a plaza stand or a map seller has no roof by design)
      let roofed = false;
      for (let yy = y + 2; yy <= Math.min(ctx.top, y + ROOF_REACH) && !roofed; yy++) roofed = isSolid(x, yy, z);
      if (!roofed) { count(`shop_keeper_in_the_open_removed:${s.shop}`); continue; }
    }
    kept.push(s);
  }
  ctx.spawns.length = 0;
  ctx.spawns.push(...kept);
}

/**
 * Command. The after-pass for a column that a big site (vast/) drew into after the structures: cave formations and lanterns that its carving left in the air.
 *
 * @param {object} ctx - the structure context (get, set, spawns, top) @param {number} lo - lowest y the site wrote @param {number} hi - highest y the site wrote
 * @param {number} spawnsFrom - index in ctx.spawns of the first record the site added
 */
export function afterPassRange(ctx, lo, hi, spawnsFrom) {
  const b = makeBuilder(ctx);
  b.written.lo = lo; b.written.hi = hi;
  afterPass(ctx, b, spawnsFrom);
}
