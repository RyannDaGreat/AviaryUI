/**
 * Physical sanity checker for block models and painted structures: does anything float, and does anything overhang more than a real
 * beam could? Pure code over an accessor `get(x, y, z) -> block id`, so it runs on one hand-made model, on anything a painter draws
 * through `put(x, y, z, id)` (`paintToMap`, `checkPainted`) and on a generated column alike. No DOM, no three.js.
 *
 * What the registry tells us (blocks.js `blocks[id]`):
 *   - EMPTY: air, free liquid, replaceable plants (tall grass). They hold nothing and need nothing.
 *   - ATTACHED: `def.attached` is "floor" (needs the block below), "ceiling" (the block above), "ceiling_or_rope" (the block above:
 *     a lantern on a chain, a rope), or "wall" (the block behind it: a torch, a ladder, a wall shelf; `def.facing` is the way it
 *     points, away from the wall). Torches, lanterns, signs, banners, carpets, ladders, flowers: they hang on a neighbour by nature.
 *   - STRUCTURAL: everything else (full blocks, slabs, stairs, fences, logs, scaffold frames, chimneys). Scaffold counts: it has no
 *     collision but it is a frame that has to stand on something, so a scaffold block in the air is a floating part.
 *
 * Rule A (connection): every structural block must touch, face to face through other structural blocks, the ground. A deck on water
 * counts as touching it (a pontoon floats). Attached blocks need their holder: see holdersOf.
 * Rule B (overhang): a connected structural block with nothing under it is a "reach". A line of reaches with a post, wall or
 * beam at both ends is a span (carried while at most MAX_SPAN long; an edge beam is carried first and the planks between two edge
 * beams after it, so a roof on four posts stands). What is left must lie within MAX_CANTILEVER blocks (through the other reaches of
 * its layer) of something carried, or hang as a single pendant (MAX_HANG) under a block that stands.
 */
import {blocks, FACING_STEP} from "../../blocks.js";
import {GROUND_Y} from "./paint.js";

/**
 * Longest free-ended run of unsupported blocks (blocks). A timber jetty, an eave or a bracketed balcony reaches about this far past
 * its last post before it needs a post or a brace; the roof eaves of slabs and stairs (1 block) are inside it.
 */
export const MAX_CANTILEVER = 2;
/** Longest run of unsupported blocks (blocks) between two supported ends: a plank deck or a roof beam laid across a bay, about one room wide. */
export const MAX_SPAN = 8;
/** Longest vertical run (blocks) of unsupported blocks that hangs from a supported block above: a lintel bracket or a pendant, not a column from the sky. */
export const MAX_HANG = 1;

/** The three roles a block can play. */
export const ROLE = {EMPTY: "empty", ATTACHED: "attached", STRUCTURAL: "structural"};
/** The attachment kinds of `def.attached` this checker understands: anything else throws, so a new kind in the registry is noticed. */
const ATTACH_KINDS = new Set(["floor", "ceiling", "ceiling_or_rope", "wall"]);
/** The attachment kinds a hanging chain passes on (a lantern hangs from a rope or chain that hangs from a block). */
const HANGERS = new Set(["ceiling_or_rope"]);
/** Unit steps of the six faces: [dx, dy, dz]. */
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** The four horizontal faces, in FACING_STEP order (n, e, s, w). */
const SIDES = FACING_STEP.map(([dx, dz]) => [dx, 0, dz]);

/**
 * Pure function. The role of a block definition.
 *
 * @param {object|undefined} def - a registry entry (blocks.js) or a literal with the same fields (id, liquid, wet, replaceable, attached)
 * @returns {string} one of ROLE
 * @example roleOf({id: 0}) // "empty"
 * @example roleOf({id: 5, key: "oak_planks", solid: true}) // "structural"
 * @example roleOf({id: 9, key: "torch", attached: "floor"}) // "attached"
 * @example roleOf({id: 7, key: "water_8", liquid: "water"}) // "empty"
 */
export function roleOf(def) {
  if (!def) throw new Error("sanity: unknown block id");
  if (def.id === 0 || (def.liquid && !def.wet) || (def.replaceable && !def.wet)) return ROLE.EMPTY;
  if (def.attached) {
    if (!ATTACH_KINDS.has(def.attached)) throw new Error(`sanity: block "${def.key}" has an attachment kind "${def.attached}" the checker does not know`);
    return ROLE.ATTACHED;
  }
  return ROLE.STRUCTURAL;
}

/**
 * Pure function. The cells an attached block may hang on: below for "floor", above for "ceiling" and "ceiling_or_rope", the cell behind
 * it for "wall" (a block that says which way it points hangs on the opposite side; one that does not, on any of the four sides).
 *
 * @param {{attached: string, facing: number|null}} def
 * @returns {number[][]} offsets [dx, dy, dz] from the block to the cells that may hold it
 * @example holdersOf({attached: "floor"}) // [[0, -1, 0]]
 * @example holdersOf({attached: "ceiling_or_rope", place: "hang"}) // [[0, 1, 0], [0, -1, 0]] (a lantern hangs from a chain or stands on a block; a rope only hangs)
 * @example holdersOf({attached: "wall", facing: 1}) // [[-1, 0, 0]] (points east, hangs on the west side)
 */
export function holdersOf(def) {
  if (def.attached === "floor") return [[0, -1, 0]];
  if (def.attached === "ceiling_or_rope" && def.place === "hang") return [[0, 1, 0], [0, -1, 0]];
  if (def.attached === "ceiling" || def.attached === "ceiling_or_rope") return [[0, 1, 0]];
  if (typeof def.facing === "number") { const [dx, dz] = FACING_STEP[def.facing]; return [[-dx, 0, -dz]]; }
  return SIDES;
}

/**
 * Pure function. The accessor of a Map keyed "x,y,z" that falls back to a ground block below and at GROUND_Y.
 *
 * @param {Map<string, number>} map - blocks written by a painter (an id of 0 is air, also where it carves the ground)
 * @param {(x: number, y: number, z: number) => boolean} isGround
 * @param {number} groundId - the block of the ground where the painter wrote nothing
 * @returns {(x: number, y: number, z: number) => number}
 * @example mapGetter(new Map([["0,1,0", 7]]), (x, y, z) => y <= 0, 3)(0, 1, 0) // 7
 * @example mapGetter(new Map(), (x, y, z) => y <= 0, 3)(0, -2, 0) // 3
 */
export const mapGetter = (map, isGround, groundId) => (x, y, z) => map.get(`${x},${y},${z}`) ?? (isGround(x, y, z) ? groundId : 0);

/**
 * Query (reads the block registry). Finds every block of a model that floats or overhangs.
 *
 * @param {object} model
 * @param {(x: number, y: number, z: number) => number} model.get - block id at a cell (0 = air); cells outside the box are never asked about by the scan, only as neighbours
 * @param {{x0: number, y0: number, z0: number, x1: number, y1: number, z1: number}} model.bbox - inclusive box that holds the structure
 * @param {(x: number, y: number, z: number) => boolean} model.isGround - true for terrain cells (they hold everything that touches them)
 * @param {(id: number) => object} [model.defOf] - block definition by id (default: the registry)
 * @returns {{floating: object[], overhangs: object[], blocks: number}} each problem `{x, y, z, id, key, rule, detail}`; rule "disconnected" (rule A) or "cantilever" / "span" / "hang" (rule B)
 * @example checkModel({get: (x, y, z) => (y === 5 && x === 0 && z === 0 ? 5 : 0), bbox: {x0: 0, y0: 0, z0: 0, x1: 0, y1: 9, z1: 0}, isGround: (x, y) => y <= 0, defOf: id => ({id, key: "plank", solid: true})}).floating.length // 1 (a block in mid air)
 */
export function checkModel({get, bbox, isGround, defOf = id => blocks[id]}) {
  const roleAt = (x, y, z) => { const id = get(x, y, z); return id ? roleOf(defOf(id)) : ROLE.EMPTY; };
  const cells = [], key = (x, y, z) => `${x},${y},${z}`;
  for (let y = bbox.y0; y <= bbox.y1; y++) for (let z = bbox.z0; z <= bbox.z1; z++) for (let x = bbox.x0; x <= bbox.x1; x++) {
    const role = roleAt(x, y, z);
    if (role !== ROLE.EMPTY) cells.push({x, y, z, role, id: get(x, y, z)});
  }
  const byKey = new Map(cells.map(c => [key(c.x, c.y, c.z), c]));
  const solidAt = (x, y, z) => byKey.get(key(x, y, z))?.role === ROLE.STRUCTURAL;
  const heldBy = c => holdersOf(defOf(c.id)).map(([dx, dy, dz]) => [c.x + dx, c.y + dy, c.z + dz]);

  // rule A: flood fill from the ground through face-touching structural blocks; attached blocks join when their holder is in
  const supported = new Set(), queue = [];
  const join = c => { const k = key(c.x, c.y, c.z); if (!supported.has(k)) { supported.add(k); queue.push(c); } };
  const floats = (x, y, z) => { const id = get(x, y - 1, z), d = id ? defOf(id) : null; return !!d && !!d.liquid && !d.wet; }; // a deck on water floats (a pontoon, a raft)
  for (const c of cells) if (c.role === ROLE.STRUCTURAL && (isGround(c.x, c.y, c.z) || floats(c.x, c.y, c.z) || FACES.some(([dx, dy, dz]) => isGround(c.x + dx, c.y + dy, c.z + dz)))) join(c);
  while (queue.length) {
    const c = queue.pop(), conducts = c.role === ROLE.STRUCTURAL || HANGERS.has(defOf(c.id).attached);
    if (!conducts) continue;
    for (const [dx, dy, dz] of FACES) {
      const n = byKey.get(key(c.x + dx, c.y + dy, c.z + dz));
      if (!n || supported.has(key(n.x, n.y, n.z))) continue;
      if (n.role === ROLE.STRUCTURAL ? c.role === ROLE.STRUCTURAL : heldBy(n).some(([hx, hy, hz]) => hx === c.x && hy === c.y && hz === c.z)) join(n);
    }
  }
  const problem = (c, rule, detail) => ({x: c.x, y: c.y, z: c.z, id: c.id, key: defOf(c.id).key, rule, detail});
  const floating = cells.filter(c => !supported.has(key(c.x, c.y, c.z))).map(c => problem(c, "disconnected", c.role === ROLE.ATTACHED ? "attached block with nothing to hang on" : "not connected to the ground"));

  // rule B: connected structural blocks with no structural block or ground under them ("reaches")
  const held = (x, y, z) => solidAt(x, y, z) && supported.has(key(x, y, z));
  const isReach = (x, y, z) => held(x, y, z) && !isGround(x, y, z) && !solidAt(x, y - 1, z) && !isGround(x, y - 1, z) && !floats(x, y, z);
  const reaches = cells.filter(c => c.role === ROLE.STRUCTURAL && isReach(c.x, c.y, c.z));
  const carried = new Set(), anchored = (x, y, z) => held(x, y, z) && !isReach(x, y, z) || carried.has(key(x, y, z));
  const free = (x, y, z) => isReach(x, y, z) && !carried.has(key(x, y, z));
  // spans: a line of free reaches anchored at both ends (a post, a wall top, or a beam already carried) is carried; repeated, an edge beam
  // is carried first and the planks between two edge beams after it, so a roof on four posts or a deck on its ledgers stands
  for (let changed = true; changed;) {
    changed = false;
    const found = [];
    for (const c of reaches) {
      if (carried.has(key(c.x, c.y, c.z))) continue;
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        let back = 0, fore = 0;
        while (free(c.x - dx * (back + 1), c.y, c.z - dz * (back + 1))) back++;
        while (free(c.x + dx * (fore + 1), c.y, c.z + dz * (fore + 1))) fore++;
        if (back + fore + 1 <= MAX_SPAN && anchored(c.x - dx * (back + 1), c.y, c.z - dz * (back + 1)) && anchored(c.x + dx * (fore + 1), c.y, c.z + dz * (fore + 1))) { found.push(key(c.x, c.y, c.z)); break; }
      }
    }
    for (const k of found) { carried.add(k); changed = true; }
  }
  // cantilevers: what is left must lie within MAX_CANTILEVER blocks (through the other free reaches of its layer) of a post, wall or carried beam
  const reach = new Map(), todo = [];
  for (const c of reaches) {
    if (carried.has(key(c.x, c.y, c.z)) || !SIDES.some(([dx, , dz]) => anchored(c.x + dx, c.y, c.z + dz))) continue;
    reach.set(key(c.x, c.y, c.z), 1); todo.push(c);
  }
  for (let i = 0; i < todo.length; i++) {
    const c = todo[i], d = reach.get(key(c.x, c.y, c.z));
    for (const [dx, , dz] of SIDES) { const k = key(c.x + dx, c.y, c.z + dz), n = byKey.get(k); if (n && free(n.x, n.y, n.z) && !reach.has(k)) { reach.set(k, d + 1); todo.push(n); } }
  }
  const overhangs = [];
  for (const c of reaches) {
    if (carried.has(key(c.x, c.y, c.z))) continue;
    const away = reach.get(key(c.x, c.y, c.z)) ?? Infinity;
    let hang = 1;
    while (isReach(c.x, c.y + hang, c.z)) hang++;
    const pendant = hang <= MAX_HANG && anchored(c.x, c.y + hang, c.z);
    if (away <= MAX_CANTILEVER || pendant) continue;
    overhangs.push(problem(c, away === Infinity ? "hanging" : "cantilever", away === Infinity ? "held by nothing: no post, wall or beam within reach in its layer" : `${away} blocks from the nearest support, at most ${MAX_CANTILEVER} may hang free`));
  }
  return {floating, overhangs, blocks: cells.length};
}

/**
 * Command. Runs a painter with `put` writing into a Map keyed "x,y,z" over a flat ground whose top block is at GROUND_Y (solid below it,
 * as the town pad is), and returns the model for `checkModel`.
 *
 * @param {(put: (x: number, y: number, z: number, id: number) => void) => void} paintFn - draws with put(x, y, z, id)
 * @param {{pad?: number, groundId?: number, groundTop?: (x: number, z: number) => number}} [options] - pad: blocks of free box around what was drawn (default 1); groundTop: y of the top ground block of a column (default flat GROUND_Y; pass makeGround().heightAt for hills)
 * @returns {{get: Function, bbox: object, isGround: Function, map: Map<string, number>}}
 * @example paintToMap(put => put(3, GROUND_Y + 1, 4, 1)).bbox // {x0: 2, y0: 40, z0: 3, x1: 4, y1: 42, z1: 5}
 */
export function paintToMap(paintFn, {pad = 1, groundId = 1, groundTop = () => GROUND_Y} = {}) {
  const map = new Map(), lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  let top = GROUND_Y, bottom = GROUND_Y;
  paintFn((x, y, z, id) => {
    bottom = Math.min(bottom, groundTop(x, z));
    map.set(`${x},${y},${z}`, id);
    lo[0] = Math.min(lo[0], x); lo[1] = Math.min(lo[1], z); hi[0] = Math.max(hi[0], x); hi[1] = Math.max(hi[1], z);
    if (id) top = Math.max(top, y);
  });
  if (!map.size) throw new Error("sanity: the painter put nothing");
  const isGround = (x, y, z) => y <= groundTop(x, z);
  return {get: mapGetter(map, isGround, groundId), isGround, map, bbox: {x0: lo[0] - pad, y0: bottom, z0: lo[1] - pad, x1: hi[0] + pad, y1: top + pad, z1: hi[1] + pad}};
}

/**
 * Pure function. One line of text for a problem. @param {object} p - a problem of checkModel
 * @example describe({x: 1, y: 2, z: 3, key: "scaffold", rule: "disconnected", detail: "not connected to the ground"}) // "scaffold at 1,2,3: disconnected (not connected to the ground)"
 */
export const describe = p => `${p.key} at ${p.x},${p.y},${p.z}: ${p.rule} (${p.detail})`;

/**
 * Query. Paints with `paintFn` over a flat pad and lists every floating or overhanging part.
 *
 * @param {Function} paintFn - (put) => void, as paintToMap @param {object} [options] - as paintToMap
 * @returns {object[]} problems `{x, y, z, id, key, rule, detail}`, floating parts first; empty when the structure is physically sound
 * @example checkPainted(put => { put(0, GROUND_Y + 1, 0, ID.oak_log); put(0, GROUND_Y + 5, 0, ID.oak_log); }).map(p => p.y) // [45]
 */
export function checkPainted(paintFn, options) {
  const model = paintToMap(paintFn, options), {floating, overhangs} = checkModel(model);
  return [...floating, ...overhangs];
}
