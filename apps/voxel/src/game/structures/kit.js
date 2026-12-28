/**
 * Building kit shared by every structure: a column-clipped block writer, rotated local frames, terrain levelling, and
 * block-id helpers for stairs, slabs, doors, ladders and wall torches.
 *
 * Every structure is a pure function of (seed, its cell). Each column that a structure overlaps runs the same drawing code,
 * and the writer drops every block that falls outside the column.
 */
import {ID, blocks} from "../blocks.js";
import {CS} from "../constants.js";
import {ERA_OLD, ERA_PADS} from "../world/era.js";
import {kindOf, partsOf} from "../multiblock/define.js";
import {townBoardKey} from "../shops/boardblock.js";

/**
 * Y_MIN: lowest y a structure may write (y 0 is the core-rock floor). Y_MAX: the old world's top, still the height some sites build up to
 * (bestiary/sites.js, tankarena/site.js); the builder itself writes up to the column top (ctx.top), so a structure on high ground is drawn.
 */
export const Y_MIN = 1, Y_MAX = 126;
/** How far above the profile height the ground scan starts (trees, hills' overhangs). */
const GROUND_SCAN_ABOVE = 12;
/** Facing index to its [dx, dz] step: 0 n(-z), 1 e(+x), 2 s(+z), 3 w(-x). */
export const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const FACING_KEYS = ["n", "e", "s", "w"];

/** Block ids that count as "not ground" when scanning down for the surface: tree parts and plants. */
const NOT_GROUND = new Uint8Array(blocks.length);
for (const d of blocks) if (d.cat === "wood" || d.cat === "plants" || d.leaf || d.soft || !d.solid) NOT_GROUND[d.id] = 1;

/**
 * Pure function. Facing after turning clockwise by `turns` quarter turns (seen from above).
 *
 * @param {number} facing - 0 n, 1 e, 2 s, 3 w
 * @param {number} turns - quarter turns, any integer
 * @returns {number} facing 0..3
 *
 * @example turnFacing(0, 1) // 1 (north turned once is east)
 * @example turnFacing(3, 2) // 1
 */
export const turnFacing = (facing, turns) => (((facing + turns) % 4) + 4) % 4;

/**
 * Pure function. Facing (0..3) that points from (x, z) toward (tx, tz) along the longer axis.
 *
 * @example facingToward(0, 0, 10, 3) // 1 (east)
 * @example facingToward(0, 0, -2, -9) // 0 (north)
 */
export const facingToward = (x, z, tx, tz) => Math.abs(tx - x) > Math.abs(tz - z) ? (tx > x ? 1 : 3) : (tz > z ? 2 : 0);

/** Pure function. Id of a stair of a family ("stone_brick") that climbs toward `facing`. @example stairId("oak_planks", 0) === ID.oak_planks_stair_n */
export const stairId = (family, facing) => ID[`${family}_stair_${FACING_KEYS[facing]}`];
/** Pure function. Id of a bottom (or top) slab of a family. @example slabId("thatch") === ID.thatch_slab */
export const slabId = (family, top = false) => ID[top ? `${family}_slab_top` : `${family}_slab`];
/** Pure function. Id of a legacy one-cell closed door whose panel sits on the `facing` side of its cell. Real doors are multiblock kinds (`mb`, doors/kinds.js); this stays for the half-height door of one vignette. @example doorId(0) === ID.door_n */
export const doorId = facing => ID[`door_${FACING_KEYS[facing]}`];
/** Pure function. Id of a ladder that points toward `facing` (its wall is on the opposite side). @example ladderId(0) === ID.ladder_n */
export const ladderId = facing => ID[`ladder_${FACING_KEYS[facing]}`];
/**
 * Command. Draws a ladder up an open frame (stilts, a lookout, a tower of four legs): the ladder cells at local (u, v) from y0 to y1, each pointing toward
 * the local `facing`, and a post of `post` in the cell behind it from y0 to y1 - 1, which is the ladder's wall (a ladder needs a solid block behind it or it
 * breaks as soon as a neighbour changes). The top ladder cell leans on whatever platform lies at y1.
 *
 * @param {object} f - frame from makeFrame @param {number} u @param {number} v - local cell of the ladder
 * @param {number} y0 @param {number} y1 - first and last ladder cell @param {number} facing - local facing the ladder points to (0 n, 1 e, 2 s, 3 w)
 * @param {number} post - block id of the wall post
 * @example // ladderOnPost(f, 0, 3, L + 1, deckY, 2, ID.acacia_log): a ladder at (0, 3) pointing south, a post at (0, 2)
 */
export function ladderOnPost(f, u, v, y0, y1, facing, post) {
  const [du, dv] = STEP[facing];
  f.fill(u - du, y0, v - dv, u - du, y1 - 1, v - dv, post);
  f.fill(u, y0, v, u, y1, v, ladderId(f.face(facing)));
}
/** Pure function. Id of a Town Board block (the notice board of a settlement) whose front looks toward `facing`. @example townBoardId(0) === ID.town_board */
export const townBoardId = facing => ID[townBoardKey(facing)];
/** Pure function. Id of a wall torch that leans toward `facing` (its wall is on the opposite side). @example torchId(2) === ID.torch_s */
export const torchId = facing => ID[`torch_${FACING_KEYS[facing]}`];

/** Query. Whether a block id stops a creature standing in the cell: solid and not a liquid (the coherence checker's spawn.in_solid rule). */
const stopsCreature = id => id > 0 && blocks[id].solid && !blocks[id].liquid;

/**
 * Command. Settles the creature spawns that structures added to a column (ctx.spawns from index `from` on): a spawn point whose cell or the cell above
 * is solid (a crate, a wall or a counter another part drew on the spot) moves up to the nearest cell with two free cells over a solid floor, and is dropped
 * when the column has none. Props ("@prop") stay where they are. A seller gnome with no solid cell under it is dropped: the stall it stood in was cleared by another
 * structure drawn over it (two funfairs that overlap), and a keeper hanging in the air is worse than none. Mutates ctx.spawns.
 *
 * @param {object} ctx - the column context (get, spawns, top) @param {number} from - index of the first spawn to judge
 */
export function settleSpawns(ctx, from) {
  if (from === ctx.spawns.length) return;
  const kept = ctx.spawns.slice(0, from);
  for (const s of ctx.spawns.slice(from)) {
    const x = Math.floor(s.x), z = Math.floor(s.z), y0 = Math.floor(s.y);
    const free = y => !stopsCreature(ctx.get(x, y, z)) && !stopsCreature(ctx.get(x, y + 1, z));
    if (s.kind === "gnome" && s.shop && !stopsCreature(ctx.get(x, y0 - 1, z))) continue;
    if (s.kind === "@prop" || free(y0)) { kept.push(s); continue; }
    for (let y = y0 + 1; y < ctx.top - 1; y++) if (free(y) && stopsCreature(ctx.get(x, y - 1, z))) { kept.push({...s, y: s.y + y - y0}); break; }
  }
  ctx.spawns.length = 0;
  ctx.spawns.push(...kept);
}

/**
 * Pure function. Picks an element by a uint32 hash.
 *
 * @example pick(["a", "b", "c"], 4) // "b"
 */
export const pick = (list, h) => list[h % list.length];

/**
 * Pure function. Integer in [lo, hi] (inclusive) from a random float in [0, 1).
 *
 * @example randInt(0.99, 5, 7) // 7
 * @example randInt(0, 5, 7) // 5
 */
export const randInt = (r, lo, hi) => lo + Math.floor(r * (hi - lo + 1));

/**
 * Pure function. Whether two inclusive rectangles [x0, z0, x1, z1] overlap.
 *
 * @example rectsOverlap([0, 0, 5, 5], [5, 5, 9, 9]) // true
 * @example rectsOverlap([0, 0, 5, 5], [6, 0, 9, 5]) // false
 */
export const rectsOverlap = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * Pure function. Grows a rectangle by m on every side.
 *
 * @example growRect([0, 0, 4, 4], 2) // [-2, -2, 6, 6]
 */
export const growRect = (r, m) => [r[0] - m, r[1] - m, r[2] + m, r[3] + m];

/**
 * Pure function. The median of a number list (upper median for even lengths).
 *
 * @example median([5, 1, 9]) // 5
 * @example median([4, 8, 1, 2]) // 4
 */
export const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/**
 * Pure function. Local (u, v) offset turned `rot` quarter turns clockwise into a world (dx, dz) offset.
 * Local north (-v) becomes world facing `rot`.
 *
 * @example rotateOffset(0, -1, 1) // [1, 0] (north turned once points east)
 * @example rotateOffset(2, 3, 2) // [-2, -3]
 */
export function rotateOffset(u, v, rot) {
  switch (rot & 3) {
    case 0: return [u, v];
    case 1: return [-v, u];
    case 2: return [-u, -v];
    default: return [v, -u];
  }
}

/**
 * Query. A block writer for one column. All coordinates are world coordinates; blocks outside the column are dropped.
 *
 * @param {object} ctx - the generator's structure context (see structures.js)
 * @returns {object} writer with era (of ctx.gen; a context with no generator is ERA_OLD, as a world file with no era), set, get, fill, groundAt, setGround, spawn, prop, rect, hits, written
 */
export function makeBuilder(ctx) {
  if (!Number.isInteger(ctx.top)) throw new Error(`structures: the column context needs top (the highest y the column holds), got ${ctx.top}`);
  const x0 = ctx.cx * CS, z0 = ctx.cz * CS, x1 = x0 + CS - 1, z1 = z0 + CS - 1, top = ctx.top;
  let groundMap = null;
  /** The lowest and highest y a structure wrote in this column (the after-pass looks only between them); lo > hi while nothing was written. */
  const written = {lo: Infinity, hi: -Infinity};

  const inside = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

  /** Command. Writes one block (id 0 clears). Drops writes outside the column or below Y_MIN or above the column top. */
  const set = (x, y, z, id) => { if (inside(x, z) && y >= Y_MIN && y <= top) { ctx.set(x, y, z, id); if (y < written.lo) written.lo = y; if (y > written.hi) written.hi = y; } };

  /** Query. The block at a world position, or -1 outside the column. */
  const get = (x, y, z) => ctx.get(x, y, z);

  /**
   * Command. Writes a multi-cell kind (a door, a bed, a gate; see multiblock/define.js). (x, y, z) is the cell of its part (0, 0, 0): front, left, bottom
   * as seen from the front; `facing` is the world facing its front points to. Every column that the kind touches writes its own cells, so it works across
   * column borders like any other structure.
   *
   * @param {string} key - kind key (doors/kinds.js)
   * @param {{variant?: number, open?: number, corner?: boolean}} [o] - variant 1 hinges a door on the other side; open 1 writes it open; corner true puts the
   *   lowest x, y and z of the footprint at (x, y, z) instead of part (0, 0, 0), so a wide door fills a known box whichever way it faces
   */
  const mb = (key, x, y, z, facing, {variant = 0, open = 0, corner = false} = {}) => {
    const kind = kindOf(key);
    let dx = 0, dy = 0, dz = 0;
    if (corner) {
      const at0 = partsOf(kind, 0, 0, 0, facing, variant, open);
      dx = x - Math.min(...at0.map(p => p[0])); dy = y - Math.min(...at0.map(p => p[1])); dz = z - Math.min(...at0.map(p => p[2]));
      x = dx; y = dy; z = dz;
    }
    for (const [px, py, pz, id] of partsOf(kind, x, y, z, facing, variant, open)) set(px, py, pz, id);
  };

  /**
   * Command. Fills an inclusive box with a block id; only cells for which `only(oldId)` is true when given.
   * Corners may come in any order.
   */
  const fill = (xa, ya, za, xb, yb, zb, id, only) => {
    const ax = Math.max(Math.min(xa, xb), x0), bx = Math.min(Math.max(xa, xb), x1);
    const az = Math.max(Math.min(za, zb), z0), bz = Math.min(Math.max(za, zb), z1);
    const ay = Math.max(Math.min(ya, yb), Y_MIN), by = Math.min(Math.max(ya, yb), top);
    if (ay <= by && ax <= bx && az <= bz) { written.lo = Math.min(written.lo, ay); written.hi = Math.max(written.hi, by); }
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) {
      if (!only || only(ctx.get(x, y, z))) ctx.set(x, y, z, id);
    }
  };

  /** Query. Whether an inclusive world rectangle [x0, z0, x1, z1] touches this column. */
  const hits = r => r[0] <= x1 && r[2] >= x0 && r[1] <= z1 && r[3] >= z0;

  /** Query (cached). y of the top ground block of a world (x, z) inside the column, ignoring trees and plants, as generated. */
  const groundAt = (x, z) => {
    if (!groundMap) {
      groundMap = new Int16Array(CS * CS);
      for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) groundMap[lz * CS + lx] = scanGround(ctx, x0 + lx, z0 + lz);
    }
    return groundMap[(z - z0) * CS + (x - x0)];
  };

  /** Command. Overrides the remembered ground height of a cell (after levelling). */
  const setGround = (x, z, y) => { groundAt(x, z); groundMap[(z - z0) * CS + (x - x0)] = y; };

  /**
   * Command. Adds a creature spawn point when its cell (x, z) is inside this column (y = standing height); `extra` fields (like a shop theme) ride along. The cell
   * is the floor of the position: a spawn at a cell's middle (x + 0.5) in the column's last row or column used to fall between two columns and never appeared.
   */
  const spawn = (kind, x, y, z, extra = {}) => { if (inside(Math.floor(x), Math.floor(z))) ctx.spawns.push({kind, x, y, z, ...extra}); };

  /**
   * Command. Drops a prop record at a world position when it is inside this column: a moving part or a person of the world (windmill sails,
   * farmer, road route, map marker...). The record reaches the main thread with the column's spawns; see finds/props.js and finds/index.js.
   */
  const prop = (name, x, y, z, extra = {}) => { if (inside(Math.floor(x), Math.floor(z))) ctx.spawns.push({kind: "@prop", prop: name, x, y, z, ...extra}); };

  return {ctx, era: ctx.gen?.era ?? ERA_OLD, top, x0, z0, x1, z1, inside, set, get, mb, fill, hits, groundAt, setGround, spawn, prop, written};
}

/** Query. Scans down a column for the top ground block (solid, not tree, not plant). 0 when there is none. */
function scanGround(ctx, x, z) {
  let y = Math.min(ctx.top, Math.ceil(ctx.gen.profile(x, z).h) + GROUND_SCAN_ABOVE);
  for (; y > 0; y--) {
    const id = ctx.get(x, y, z);
    if (id > 0 && !NOT_GROUND[id]) return y;
  }
  return 0;
}

/**
 * Query. A drawing frame: local (u, v, y) coordinates turned `rot` quarter turns around a world origin. Local north is -v,
 * so with rot 0 the front of a building (v = 0) faces -z; with rot r the front faces world facing r.
 *
 * @param {object} b - column builder
 * @param {number} ox - world x of local (0, 0)
 * @param {number} oz - world z of local (0, 0)
 * @param {number} rot - quarter turns 0..3
 * @returns {object} frame with wx, wz, set, get, fill, face, spawn
 */
export function makeFrame(b, ox, oz, rot) {
  const wx = (u, v) => ox + rotateOffset(u, v, rot)[0];
  const wz = (u, v) => oz + rotateOffset(u, v, rot)[1];
  return {
    rot, ox, oz, wx, wz, era: b.era, // the world era (world/era.js): a drawer may change what it draws only for a newer era
    /** Command. Writes a block at local (u, y, v). */
    set: (u, y, v, id) => b.set(wx(u, v), y, wz(u, v), id),
    /** Query. Block at local (u, y, v). */
    get: (u, y, v) => b.get(wx(u, v), y, wz(u, v)),
    /** Command. Writes a multi-cell kind with its part (0, 0, 0) at local (u, y, v), or its lowest-u, y, v corner there with `corner: true`; `facing` is a local facing (see makeBuilder's mb). */
    mb: (key, u, y, v, facing, {corner = false, ...opts} = {}) => {
      if (corner) { // footprint offsets in local axes: the same as for a frame with no turn
        const at0 = partsOf(kindOf(key), 0, 0, 0, facing, opts.variant ?? 0, opts.open ?? 0);
        u -= Math.min(...at0.map(p => p[0])); y -= Math.min(...at0.map(p => p[1])); v -= Math.min(...at0.map(p => p[2]));
      }
      b.mb(key, wx(u, v), y, wz(u, v), turnFacing(facing, rot), opts);
    },
    /** Command. Fills a local inclusive box. */
    fill: (u0, y0, v0, u1, y1, v1, id, only) => b.fill(wx(u0, v0), y0, wz(u0, v0), wx(u1, v1), y1, wz(u1, v1), id, only),
    /** Pure function. World facing of a local facing. */
    face: f => turnFacing(f, rot),
    /** Query. Whether local cell (u, v) is inside this column. */
    inside: (u, v) => b.inside(wx(u, v), wz(u, v)),
    /** Query. Whether the local rectangle (u0, v0)-(u1, v1) touches this column. */
    hitsLocal: (u0, v0, u1, v1) => b.hits(localRect(ox, oz, rot, u0, v0, u1, v1)),
    /** Command. Spawn point at local (u, v). */
    spawn: (kind, u, y, v, extra) => b.spawn(kind, wx(u, v), y, wz(u, v), extra),
    /** Command. Prop record at the middle of local cell (u, v), at height y (the world y of its origin; a standing figure uses ground + 1). */
    prop: (name, u, y, v, extra) => b.prop(name, wx(u, v) + 0.5, y, wz(u, v) + 0.5, extra),
    /** Pure function. World rectangle that bounds the local rectangle. */
    worldRect: (u0, v0, u1, v1) => {
      const xs = [wx(u0, v0), wx(u1, v1)], zs = [wz(u0, v0), wz(u1, v1)];
      return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    },
  };
}

/** Pure function. Rectangle [x0, z0, x1, z1] of a local rectangle in a frame placed at (ox, oz) with rot. @example localRect(10, 10, 1, -1, 0, 1, 2) // [9, 10, 11, 12] */
export function localRect(ox, oz, rot, u0, v0, u1, v1) {
  const a = rotateOffset(u0, v0, rot), c = rotateOffset(u1, v1, rot);
  return [ox + Math.min(a[0], c[0]), oz + Math.min(a[1], c[1]), ox + Math.max(a[0], c[0]), oz + Math.max(a[1], c[1])];
}

/**
 * Command. Levels terrain in this column. For every cell where `targetOf(x, z, g)` gives a ground height T (g = current
 * ground), fills up or cuts down to T keeping the top block, then clears everything above T up to `clearAbove` blocks.
 *
 * @param {object} b - column builder
 * @param {(x:number, z:number, g:number) => (number|null)} targetOf - target ground y, or null to leave the cell alone
 * @param {number} clearAbove - blocks above the new ground that are cleared to air (trees, plants, water)
 * @param {number} [pad] - where ground is cut, air in this many blocks under the new top is filled (a thin crust over a cave or ravine must not become a bare ledge)
 */
export function levelTerrain(b, targetOf, clearAbove, pad = 0) {
  for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) {
    const g = b.groundAt(x, z);
    const t = targetOf(x, z, g);
    if (t === null) continue;
    const top = b.get(x, g, z);
    const under = top === ID.sand || top === ID.redsand ? top : ID.dirt;
    if (g < t) { b.fill(x, g + 1, z, x, t - 1, z, under); b.set(x, t, z, top); }
    else if (g > t) { b.fill(x, t + 1, z, x, g, z, 0); b.set(x, t, z, top); b.fill(x, t - pad, z, x, t - 1, z, under, id => id === 0); }
    if (b.era >= ERA_PADS) fillToGround(b, x, t, z, under); // the ground estimate g can be the top of a sky island or a crust over a ravine: fill to solid ground so the pad never hovers
    b.fill(x, Math.max(g, t) + 1, z, x, t + clearAbove, z, 0, id => id !== 0);
    b.setGround(x, z, t);
  }
}

/**
 * Pure function. A `levelTerrain` target function for a flat disc: height L inside `plateau`, then a smooth blend back to the natural
 * ground over `blend` blocks, untouched beyond.
 *
 * @param {number} cx - disc middle x
 * @param {number} cz - disc middle z
 * @param {number} L - ground level of the plateau
 * @param {number} plateau - radius of the flat part
 * @param {number} blend - width of the blend
 * @returns {(x: number, z: number, g: number) => (number|null)}
 *
 * @example discTarget(0, 0, 50, 10, 6)(3, 4, 60) // 50 (inside the plateau)
 * @example discTarget(0, 0, 50, 10, 6)(0, 13, 60) // 55 (halfway through the blend)
 * @example discTarget(0, 0, 50, 10, 6)(0, 20, 60) // null (outside)
 */
export const discTarget = (cx, cz, L, plateau, blend) => (x, z, g) => {
  const d = Math.hypot(x - cx, z - cz);
  if (d <= plateau) return L;
  if (d >= plateau + blend) return null;
  const t = (d - plateau) / blend, s = t * t * (3 - 2 * t);
  return Math.round(L + (g - L) * s);
};

/** Thickness (blocks) of solid ground that counts as real ground under a pad: a thinner slab over air is a crust or a sliver of a sky island, not something to stand a pad on. Matches MAX_SLAB of structures/grounding.js (the survey), so the fix and the check agree. */
export const SOLID_GROUND = 16;

/**
 * Command. Grounds the pad whose top is at y: from the block under it, goes down and fills every air, plant or liquid cell with `id`, passing through thin ground
 * (a crust, the rest of a cut sky island), until it meets ground at least SOLID_GROUND thick or reaches Y_MIN. Under real ground (a pad on a hill) it writes nothing.
 * Column-local, so it gives the same result whichever column is generated first.
 *
 * @param {object} b - column builder @param {number} x @param {number} y @param {number} z - the pad's top cell @param {number} id - the footing block
 */
export function fillToGround(b, x, y, z, id) {
  let solid = 0;
  for (let yy = y - 1; yy >= Y_MIN && solid < SOLID_GROUND; yy--) {
    const old = b.get(x, yy, z);
    if (old > 0 && !NOT_GROUND[old] && !blocks[old].liquid) { solid++; continue; }
    solid = 0;
    b.set(x, yy, z, id);
  }
}

/**
 * Command. Fills straight down from y just below `y` until it meets a block that is not air, a plant, a liquid or a tree part,
 * writing `id` (a footing). Stops at y = Y_MIN.
 */
export function footing(b, x, y, z, id) {
  for (let yy = y - 1; yy >= Y_MIN; yy--) {
    const old = b.get(x, yy, z);
    if (old > 0 && !NOT_GROUND[old] && !blocks[old].liquid) return;
    b.set(x, yy, z, id);
  }
}

/** Pure function. Whether an id is a tree part or plant (leaf, log, cap, plant, air). Used to decide what a building may overwrite. -1 (a cell outside the column) is not soft. @example isSoft(0) // true @example isSoft(-1) // false */
export const isSoft = id => id === 0 || (id > 0 && (blocks[id].cat === "wood" || blocks[id].cat === "plants" || !!blocks[id].leaf || !!blocks[id].soft));
