/**
 * Generator of the Yellow Rooms: one chunk column at a time, a pure function of (seed, column), so the level streams without end like the
 * rest of the world. Base rooms first (layout.js: the district's wall grid, light panels, damp carpet, outlets and vents), the storeys above and
 * below it where the district has them (stack.js plans, features.js draws the towers, atrium and so on), then the set piece of the column's
 * piece cell (pieces.js) drawn over them.
 *
 * Cost: a column writes its 16 x 16 x FILL_TOP cells once as vertical runs and asks the layout one wall question per cell (plus four for
 * wall cells next to a doorway, for the outlets), so it stays cheap next to the home world's terrain.
 */
import {CS, colIndex} from "../constants.js";
import {rng, hash3} from "../noise.js";
import {makeColumn} from "../ages/kit.js";
import {B, frame, toWorld, localSize} from "./frame.js";
import {FLOOR, CEIL, FILL_TOP, PIECE, PIECE_MARGIN, PIECE_RING, districtAt, wallAt, lightAt, dampAt, decorHash, pieceRect, pieceHash} from "./layout.js";
import {PIECES, PIECE_BY_ID, PICKABLE, PICK_TOTAL} from "./pieces.js";
import {STOREY, verticalPlan, zonesOf, inAny} from "./stack.js";
import {drawFeature} from "./features.js";
import {LINK_PIECES} from "./levels/links.js";

/** Share of piece cells that hold a set piece (the rest are plain rooms). */
const PIECE_SHARE = 0.72;
/** Share of piece cells that hold a link piece (a way to another level, levels/links.js); chosen before the set pieces, so the other cells keep the pieces they had. */
const LINK_SHARE = 0.07;
/** Scatter chances per cell: an outlet low on a wall face, a vent high on a wall face, a crawl hatch (a one block high hole through a thin wall, a vent grille over it), a puddle on damp carpet, a stain on dry carpet, a stained ceiling tile, damp wallpaper over damp carpet. */
const CHANCE = {outlet: 0.025, vent: 0.02, hatch: 0.012, puddle: 0.12, stain: 0.015, ceilingStain: 0.04, peel: 0.01};
const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/**
 * Pure function. The facing (an index of STEP) a crawl hatch in a wall cell looks out of, or -1 when the cell is not a thin wall: wall on both sides along one axis and
 * open on both sides across it (so the hole opens a room onto the next).
 *
 * @param {(x: number, z: number) => boolean} wall - whether a cell is wall
 * @param {number} x @param {number} z - the cell
 * @returns {number} 0..3 or -1
 * @example hatchFacing((x, z) => z === 5, 3, 5) // 0: a wall along x (z = 5), open to the north and the south, looks north
 */
export function hatchFacing(wall, x, z) {
  const alongX = wall(x - 1, z) && wall(x + 1, z) && !wall(x, z - 1) && !wall(x, z + 1);
  const alongZ = wall(x, z - 1) && wall(x, z + 1) && !wall(x - 1, z) && !wall(x + 1, z);
  return alongX ? 0 : alongZ ? 1 : -1;
}
/** Seed step between storeys: each storey has its own wall grid. */
const STOREY_SEED = 7919;
/** Rows of a storey above its carpet: open air to y + AIR, ceiling at y + AIR + 1. */
const AIR = 3;
/** A piece's focus is a point on the thing to see: blocks this close in front of it are the thing itself, not something hiding it (arrival.js). */
const FOCUS_SIZE = 3;

/**
 * Pure function. The set piece of a piece cell and its placement, or null for plain rooms. The arrival cell (0, 0) always holds the first room.
 *
 * @param {number} seed @param {number} pi @param {number} pj
 * @returns {{piece: object, rot: number, rect: number[]}|null}
 * @example piecePlan(1, 0, 0).piece.id // "arrival"
 */
export function piecePlan(seed, pi, pj) {
  let piece = null;
  if (pi === 0 && pj === 0) piece = PIECE_BY_ID.arrival;
  else if (pieceHash(seed, pi, pj, 3) < LINK_SHARE) piece = LINK_PIECES[Math.floor(pieceHash(seed, pi, pj, 4) * LINK_PIECES.length)];
  else if (pieceHash(seed, pi, pj, 0) < PIECE_SHARE) {
    let pick = pieceHash(seed, pi, pj, 1) * PICK_TOTAL;
    for (const p of PICKABLE) { if (pick < p.weight) { piece = p; break; } pick -= p.weight; }
    piece ??= PICKABLE[PICKABLE.length - 1];
  }
  if (!piece) return null;
  const rot = pi === 0 && pj === 0 ? 0 : Math.floor(pieceHash(seed, pi, pj, 2) * 4);
  const [w, d] = rot & 1 ? [piece.size[1], piece.size[0]] : piece.size;
  const rect = piece === PIECE_BY_ID.arrival ? [PIECE_MARGIN, PIECE_MARGIN, PIECE_MARGIN + w - 1, PIECE_MARGIN + d - 1] : pieceRect(seed, pi, pj, w, d); // the first room is fixed: the catalog's spawn stands in it
  return {piece, rot, rect};
}

/**
 * Pure function. The nearest piece cell holding a piece of a kind, searching square rings of cells out from (x, z).
 *
 * @param {number} seed @param {string} id - piece id
 * @param {number} x @param {number} z
 * @param {number} rings - how many rings of cells to search
 * @returns {{pi: number, pj: number, plan: object}|null}
 * @example nearestPiece(1, "arrival", 10, 10, 0).pi // 0
 */
export function nearestPiece(seed, id, x, z, rings) {
  const ci = Math.floor(x / PIECE), cj = Math.floor(z / PIECE);
  for (let r = 0; r <= rings; r++) {
    let best = null, bestD = Infinity;
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
      const plan = piecePlan(seed, i, j);
      if (!plan || plan.piece.id !== id) continue;
      const d = Math.hypot(i - ci, j - cj);
      if (d < bestD) { bestD = d; best = {pi: i, pj: j, plan}; }
    }
    if (best) return best;
  }
  return null;
}

/**
 * Pure function. Where a visitor stands to see a placed piece: feet position, yaw (0 looks toward -z) and the local spot turned into the world.
 * A piece with a `focus` ([u, v], local) also gives the Places arrival check (arrival.js) the thing to look at, so a narrow corridor or a close
 * view counts as a view of the piece instead of being moved to some open floor nearby.
 *
 * @param {object} plan - piecePlan(...)
 * @returns {{x: number, y: number, z: number, yaw: number, focus?: {at: number[], size: number}}}
 * @example pieceSpot({piece: {spot: [2, 3, 1], focus: [6, 3]}, rot: 0, rect: [100, 200, 109, 205]}) // {x: 102.5, y: 41, z: 203.5, yaw: -1.5707963267948966, focus: {at: [106.5, 42, 203.5], size: 3}}
 */
export function pieceSpot(plan) {
  const {piece, rot, rect} = plan, [W, D] = localSize(rect, rot);
  const [u, v, f] = piece.spot ?? [Math.floor(W / 2), Math.floor(D / 2), 0];
  const [x, z] = toWorld(rect, rot, u, v), spot = {x: x + 0.5, y: FLOOR + 1, z: z + 0.5, yaw: -((f + rot) & 3) * Math.PI / 2};
  if (!piece.focus) return spot;
  const [fx, fz] = toWorld(rect, rot, ...piece.focus);
  return {...spot, focus: {at: [fx + 0.5, FLOOR + 2, fz + 0.5], size: FOCUS_SIZE}};
}

/**
 * Query. The Yellow Rooms generator for a seed.
 *
 * @param {number} seed - integer seed
 * @returns {{column: Function, surfaceY: Function, plan: Function}}
 */
export function yellowRoomsGenerator(seed) {
  const id = {
    rock: B("concrete"), bedrock: B("bedrock"), carpet: B("lim_carpet"), damp: B("lim_carpet_damp"), wall: B("lim_wallpaper"), wallDamp: B("lim_wallpaper_damp"),
    peel: B("lim_wallpaper_peel"), ceiling: B("lim_ceiling"), ceilingStain: B("lim_ceiling_stain"), puddle: B("lim_puddle"), stain: B("lim_stain"),
    lights: [0, B("lim_fluoro"), B("lim_fluoro_dim"), B("lim_fluoro_dead")],
    bars: B("cage_bars"), ladder: B("ladder_n"), dim: B("lim_fluoro_dim"), stairs: Object.fromEntries(["n", "e", "s", "w"].map(f => [f, B(`plaster_yellow_stair_${f}`)])), stoneStairs: Object.fromEntries(["n", "e", "s", "w"].map(f => [f, B(`stone_stair_${f}`)])),
    outlet: ["n", "e", "s", "w"].map(f => B(`lim_outlet_${f}`)), vent: ["n", "e", "s", "w"].map(f => B(`lim_vent_${f}`)),
  };
  const plans = new Map();
  /** Query (memoized). The plan of a piece cell. */
  const planOf = (pi, pj) => { const k = `${pi},${pj}`; if (!plans.has(k)) plans.set(k, piecePlan(seed, pi, pj)); return plans.get(k); };

  const verts = new Map();
  /** Query (memoized). The vertical plan of a piece cell (stack.js). */
  const vertOf = (pi, pj) => { const k = `${pi},${pj}`; if (!verts.has(k)) verts.set(k, verticalPlan(seed, pi, pj, planOf(pi, pj)?.rect ?? null)); return verts.get(k); };

  /** Command. Base rooms of a column, written straight into its array as vertical runs. */
  function base(c, plan, zones) {
    const out = c.out, d = districtAt(seed, c.x0, c.z0), ring = plan && [plan.rect[0] - PIECE_RING, plan.rect[1] - PIECE_RING, plan.rect[2] + PIECE_RING, plan.rect[3] + PIECE_RING];
    const inRing = (x, z) => ring && x >= ring[0] && x <= ring[2] && z >= ring[1] && z <= ring[3];
    const wall = (x, z) => !inRing(x, z) && !inAny(zones, x, z) && wallAt(seed, d, x, z);
    const run = (i, y0, y1, v) => { for (let y = y0, k = i + y0 * CS * CS; y <= y1; y++, k += CS * CS) out[k] = v; };
    for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const x = c.x0 + lx, z = c.z0 + lz, i = colIndex(lx, 0, lz);
      out[i] = id.bedrock;
      run(i, 1, FLOOR - 1, id.rock);
      run(i, CEIL + 1, FILL_TOP, id.rock);
      if (wall(x, z)) {
        const damp = dampAt(seed, x, z);
        run(i, FLOOR, CEIL, id.wall);
        out[i + (FLOOR + 1) * CS * CS] = damp ? id.wallDamp : decorHash(seed, x, z, 5) < CHANCE.peel ? id.peel : id.wall;
        const h = decorHash(seed, x, z, 1);
        if (h < CHANCE.outlet + CHANCE.vent) {
          const f = Math.floor(decorHash(seed, x, z, 2) * 4), [dx, dz] = STEP[f];
          if (!wall(x + dx, z + dz)) out[i + (h < CHANCE.outlet ? FLOOR + 1 : CEIL - 1) * CS * CS] = (h < CHANCE.outlet ? id.outlet : id.vent)[f];
        }
        if (h >= CHANCE.outlet + CHANCE.vent && h < CHANCE.outlet + CHANCE.vent + CHANCE.hatch) { // a crawl hatch: the hole is one block high, so a standing body cannot pass (swim.js lowGapAhead: Sneak to crawl)
          const f = hatchFacing(wall, x, z);
          if (f >= 0) { out[i + (FLOOR + 1) * CS * CS] = 0; out[i + (FLOOR + 2) * CS * CS] = id.vent[f]; out[i + (FLOOR + 3) * CS * CS] = id.vent[f + 2]; } // a grille over the hole on each side
        }
        out[i + CEIL * CS * CS] = id.ceiling;
        continue;
      }
      const damp = dampAt(seed, x, z);
      out[i + FLOOR * CS * CS] = damp ? id.damp : id.carpet;
      const s = decorHash(seed, x, z, 3);
      if (damp ? s < CHANCE.puddle : s < CHANCE.stain) out[i + (FLOOR + 1) * CS * CS] = damp ? id.puddle : id.stain;
      const light = lightAt(seed, d, x, z);
      out[i + CEIL * CS * CS] = light ? id.lights[light] : decorHash(seed, x, z, 4) < CHANCE.ceilingStain ? id.ceilingStain : id.ceiling;
    }
  }

  /**
   * Command. A storey above or below the main one: rooms with its own wall grid, written over the solid rock. Cells near the cell's set piece stay
   * rock (the piece owns that space), and the open zones round the vertical features have no walls.
   */
  function storey(c, s, plan, vert) {
    const out = c.out, F = FLOOR + s * STOREY, ss = seed + s * STOREY_SEED, d = districtAt(ss, c.x0, c.z0), zones = zonesOf(vert, s);
    const keep = plan && [plan.rect[0] - PIECE_RING - 1, plan.rect[1] - PIECE_RING - 1, plan.rect[2] + PIECE_RING + 1, plan.rect[3] + PIECE_RING + 1];
    const run = (i, y0, y1, v) => { for (let y = y0, k = i + y0 * CS * CS; y <= y1; y++, k += CS * CS) out[k] = v; };
    for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const x = c.x0 + lx, z = c.z0 + lz, i = colIndex(lx, 0, lz);
      if (keep && x >= keep[0] && x <= keep[2] && z >= keep[1] && z <= keep[3]) continue;
      if (!inAny(zones, x, z) && wallAt(ss, d, x, z)) { run(i, F, F + AIR + 1, id.wall); continue; }
      out[i + F * CS * CS] = id.carpet;
      run(i, F + 1, F + AIR, 0);
      const light = lightAt(ss, d, x, z);
      out[i + (F + AIR + 1) * CS * CS] = light ? id.lights[light] : id.ceiling;
    }
  }

  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz), pi = Math.floor(c.x0 / PIECE), pj = Math.floor(c.z0 / PIECE), plan = planOf(pi, pj), vert = vertOf(pi, pj);
      base(c, plan, zonesOf(vert, 0));
      if (vert.up) storey(c, 1, plan, vert);
      if (vert.down) storey(c, -1, plan, vert);
      for (const f of vert.features) if (c.hits(f.rect[0] - 2, f.rect[1] - 2, f.rect[2] + 2, f.rect[3] + 2)) drawFeature(c, f, id);
      if (plan && c.hits(plan.rect[0], plan.rect[1], plan.rect[2], plan.rect[3])) plan.piece.draw(frame(c, plan.rect, plan.rot), {seed, rnd: rng(hash3(seed, plan.rect[0], 7111, plan.rect[1]))});
      return c.finish();
    },
    surfaceY: () => FLOOR,
    /** Query. Where a portal block at (x, y, z) leads: the portal of the piece that holds it ({to, text}), or null. */
    portalAt: (x, y, z) => planOf(Math.floor(x / PIECE), Math.floor(z / PIECE))?.piece.portal ?? null,
    plan: (x, z) => planOf(Math.floor(x / PIECE), Math.floor(z / PIECE)),
    seed,
  };
}

export {PIECES};
