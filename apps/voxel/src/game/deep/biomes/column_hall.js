/**
 * Column Hall (owner msg 301: "make each one special"): a buried temple in the Basalt Deep, built like the great halls of Karnak and Cordoba. Not a cave painted with columns.
 *
 *  - The field: round the temple the lens is still the old Column Hall, a plain of six-sided basalt columns of every height with narrow gaps between them (slag grubs, column adders).
 *  - The avenue: a flat way cut through the field, lined with fire bowls, running to the gate: a thick wall with one doorway (hall_geom.js).
 *  - The hypostyle hall: a forest of colossal fluted columns with papyrus capitals on a grid, tall in the nave and shorter in the aisles, joined by beams under a stepped, coffered roof.
 *    Shafts of light fall between the columns. Fire bowls light the first part of the way. Pairs of stone guardians flank the nave in the deeper part: they are still.
 *  - The sanctum: past three steps, a closed room with a dais and a sealed sarcophagus. Four glyph plinths stand in front of it and four glyphs are carved on the wall behind it:
 *    press the plinths in the wall's order (hall_watch.js) and the lid slides open. The Sun Crown is inside. Taking anything out wakes the guardians (hall_watch.js).
 *
 * Shape class H (per-column plan, then compares per cell), like the Silk Warren. Every decoration is a pure function of the cell and the plan (decorate.js slab independence).
 */
import {ID} from "../../blocks.js";
import {hash3, rand01} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR as AIR_CODE, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, columnPos, rimEase, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {PLAIN, AIR, MASS, AVENUE_AIR, FLOOR, SANCTUM, SARCOPHAGUS, CAPITAL, cellPlan, columnSolid, frameOf, toUV, fromUV, glyphOrders, propAt} from "./hall_geom.js";

/** Width of a hexagon of the field (blocks, centre to centre of neighbours). */
const HEX_SIZE = 5;
/** Floor height of the field relative to the lens middle, before a column's own height: the lowest floor; the tallest column rises this many blocks above it ([0, COLUMN_RISE]). */
const FLOOR_BASE = -8, COLUMN_RISE = 6;
/** The field's roof height over the lens middle, and how far a roof column hangs down ([0, ROOF_DROP]). */
const ROOF_BASE = 16, ROOF_DROP = 5;
/** A gap is where a cell lies within GAP_WIDTH (of 0.5, in hexagon units: about one block of a 5 block hexagon) of its hexagon edge; it is cut GAP_DEPTH blocks under the neighbouring column floor. */
const GAP_WIDTH = 0.06, GAP_DEPTH = 3;
/** Blocks over which the field eases to nothing at the lens rim. */
const RIM_EDGE = 24;
/** Rock kept under the floor and over the roof, so the province's own caves do not open into the hall. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** Shares (cumulative thresholds on one roll) of the field's wall blocks: hex stone, else the layer's basalt; and the share that is a glowing crack of magma rock. */
const HEX_SHARE = 0.6, CRACK = 0.015;
/** Hash salts of the field's floor and roof columns' heights. */
const SALT_FLOOR = 6101, SALT_ROOF = 6102;
/** The temple stands only where the lens is at least this many blocks from its rim (so a wall is never cut by the lens). */
const TEMPLE_RIM = 3;
/** Wall frieze: blocks over the floor of the first of its two rows. */
const FRIEZE_H = 10;
/** The Places spot stands on the processional way, this far inside the gate: [u from, u to], and the half width. The view looks down the way to this u. */
const SPOT_U = [-58, -48], SPOT_V = 3, LOOK_U = 30;
/** Columns farther than this from a column's axis (blocks) are never part of it: the capital's flare and the plinth's. */
const COLUMN_REACH = CAPITAL.flare + 1;

const ID_NAME = "column_hall";
/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.hallPlan ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/**
 * Pure function. The hexagon a world position lies in (a grid of pointy hexagons HEX_SIZE across): its axial coordinates and how close the position is to the hexagon's edge.
 *
 * @param {number} x @param {number} z
 * @returns {{q: number, r: number, edge: number}} edge is 0.5 at the hexagon's edge and 0 at its centre (largest cube-coordinate residual)
 * @example hexOf(0, 0).edge < 0.01 // true
 * @example hexOf(0, 0).q === hexOf(0.5, 0.2).q // true
 * @example hexOf(2.5, 0).edge > 0.4 // true
 */
export const hexOf = (x, z) => {
  const fq = (Math.sqrt(3) / 3 * x - z / 3) / (HEX_SIZE / Math.sqrt(3)), fr = (2 / 3 * z) / (HEX_SIZE / Math.sqrt(3)), fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr);
  const dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(Math.round(fs) - fs);
  if (dq > dr && dq > ds) q = -r - Math.round(fs); else if (dr > ds) r = -q - Math.round(fs);
  return {q, r, edge: Math.max(dq, dr, ds)};
};

/**
 * Pure function. The height (0 to `span` blocks) of the column of a hexagon, from the seed and the hexagon's coordinates.
 *
 * @param {number} seed @param {number} salt @param {number} q @param {number} r @param {number} span
 * @returns {number}
 * @example columnHeight(1, 6101, 3, -2, 6) === columnHeight(1, 6101, 3, -2, 6) // true
 * @example columnHeight(1, 6101, 3, -2, 6) <= 6 // true
 */
export const columnHeight = (seed, salt, q, r, span) => Math.floor(rand01(hash3(seed + salt, q, 0, r)) * (span + 1));

/**
 * Query (reads the lens table). The temple's frame of a lens: where its middle is and the way it faces. `blob` is a lens of this biome (blobOf / blobsNear).
 *
 * @param {number} seed @param {{x: number, z: number}} blob
 * @returns {{cx: number, cz: number, dir: number}}
 */
export const templeFrame = (seed, blob) => frameOf(seed, lensMiddle(LENSES.warp(seed), blob.x, blob.z), blob.x, blob.z);

/** Pure function. The world cells of the sarcophagus, sorted by x then z (the first is its canonical cell, the middle one is the one that opens). */
export const sarcophagusCells = frame => SARCOPHAGUS.u.map(u => fromUV(frame, u, SARCOPHAGUS.v)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

export const COLUMN_HALL = {
  id: ID_NAME, name: "Column Hall", layer: "basalt", danger: 4,
  // first: wins over every other region (field.js), the temple's roof is 46 blocks over its floor and a region lens cutting into this one would clip it. Radius from 140: the temple is 154 long and 88 wide and has to fit
  // inside the lens. Middle in the lowest 20 blocks (-805 to -825; its floor lies 8 under it and the layer's clip is at -850): the lens then bites into few other regions (the Glass Hollows' census breaks if it is cut).
  place: {...bigPlace(GROUPS.mo_small.id, [140, 300], 110, [-805, -825], [-310, -850], 2), first: true},
  dry: true,
  ambient: 1.5, // a hall this big is black past the first column; a little more of the least light lets the colonnade read at a distance
  /**
   * Query (reads the seeded hash and the lens table). The per-column plan: the temple's frame and puzzle orders, and for each column its kind (field, temple air, temple mass, avenue), floor and
   * roof (blocks over the lens middle), the temple column it stands in (depth, and its capital's height), and for the field the hexagon's gap.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const col = ctx.bio, rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("column_hall: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const frame = {...templeFrame(D.seed, blob), mid: Math.round(blob.y)}, [sx, sz] = sarcophagusCells(frame)[0];
    const p = {owner: ID_NAME, frame, orders: glyphOrders(sx, sz), mid: new Int16Array(AREA), kind: new Uint8Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA),
      depth: new Float32Array(AREA).fill(-Infinity), base: new Int8Array(AREA), gap: new Uint8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), room = spanRoom(col, i);
      p.mid[k] = col.mid[i];
      const t = col.rim[i] >= TEMPLE_RIM ? cellPlan(...toUV(frame, x, z)) : null;
      if (t && t.kind !== PLAIN) {
        p.kind[k] = t.kind; p.depth[k] = t.depth; p.base[k] = t.base;
        p.floor[k] = Math.max(t.floor, -room.down + FLOOR_SEAL + 1);
        p.roof[k] = Math.min(t.top, room.up - ROOF_SEAL - 1);
        return;
      }
      const ease = rimEase(col.rim[i], RIM_EDGE), hex = hexOf(x + 0.5, z + 0.5), gap = hex.edge > 0.5 - GAP_WIDTH;
      const floor = FLOOR_BASE + columnHeight(D.seed, SALT_FLOOR, hex.q, hex.r, COLUMN_RISE) - (gap ? GAP_DEPTH : 0);
      const top = ROOF_BASE - columnHeight(D.seed, SALT_ROOF, hex.q, hex.r, ROOF_DROP);
      p.floor[k] = floor;
      p.roof[k] = Math.min(floor + Math.round((top - floor) * ease), room.up - ROOF_SEAL - 1);
      p.gap[k] = gap ? 1 : 0;
    });
    return p;
  },
  /**
   * Pure function. A new cave value. Temple mass is rock; temple air is air from the floor to the roof except where a column, plinth or capital stands, with rock under and over it (all the way,
   * inside the temple's box; a few blocks, in the avenue). The field is air from its floor to its roof. Where the plan is empty, the province's value.
   */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k]) return v;
    const kind = plan.kind[k], rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
    if (kind === MASS) return FORCE_ROCK;
    if (roof <= floor) return v;
    if (rel >= floor && rel <= roof) return kind === PLAIN || !(plan.depth[k] > -COLUMN_REACH && columnSolid(plan.depth[k], rel - floor, plan.base[k])) ? FORCE_AIR : FORCE_ROCK;
    if (kind === AIR) return FORCE_ROCK;
    return (rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL) ? Math.min(v, FORCE_ROCK) : v;
  },
  /** Pure function. Wall block of an exposed cell: for the temple, paving, columns, capitals and friezes of temple stone (templeWall); for the field, hex stone on the columns, a few glowing cracks of magma rock, else basalt. */
  wall(c, code, wx, wz, seed, plan, k) {
    if (plan?.kind[k]) return templeWall(c, wx, wz, plan, k);
    return c.r < CRACK ? ID.magmarock : c.r < HEX_SHARE ? ID.hexstone : 0;
  },
  /** Command. The temple's props: fire bowls, light shafts, the guardians, the sarcophagus, the glyph plinths and the glyph wall (hall_geom.js propAt, a pure function of the cell). */
  decorate(env, cell) {
    if (cell.c !== AIR_CODE) return;
    const plan = planOf(env), k = (cell.z + PAD) * SIDE + cell.x + PAD;
    if (!plan || !(plan.kind[k] === AIR || plan.kind[k] === AVENUE_AIR)) return;
    const [u, v] = toUV(plan.frame, cell.wx, cell.wz), h = cell.y - plan.mid[k] - plan.floor[k];
    if (h < 0) return;
    const key = propAt(u, v, h, plan.orders);
    if (key) put(env, cell.x, cell.y, cell.z, ID[key]);
  },
  /** Query. Columns the Places finder tries: the processional way just inside the gate. */
  probes: ({blob, seed}) => { const f = templeFrame(seed, blob); return [SPOT_U[0], (SPOT_U[0] + SPOT_U[1]) / 2, SPOT_U[1]].map(u => fromUV(f, u, 0)); },
  /** Query. The Places spot stands on the processional way inside the gate, so the nave opens in front of it. */
  spot: (w, x, y, z, {blob, seed}) => { const [u, v] = toUV(templeFrame(seed, blob), x, z); return u >= SPOT_U[0] && u <= SPOT_U[1] && Math.abs(v) <= SPOT_V; },
  /** Query. The Places spot looks down the way. */
  lookAt: ({blob, seed}) => { const [x, z] = fromUV(templeFrame(seed, blob), LOOK_U, 0); return {x, z}; },
  fog: [0.030, 0.022, 0.012], // dust and torch smoke
  bed: "hypostyle_echo",
  spawns: [["slag_grub", 4], ["column_adder", 2]],
  blurb: "A buried temple in the basalt: an avenue of fire bowls to a gate, a hall of colossal columns with carved capitals, beams and coffered roof, shafts of light between them, and pairs of stone guardians along the way. At the far end a sanctum holds a sealed sarcophagus and four glyph plinths. Solve the glyphs and take the crown, and the guardians wake.",
  inspect: [
    "A column as wide as a house, cut with long grooves. The top flares like a bundle of reeds.",
    "Rows of small carved signs: birds, eyes, water and the sun. Somebody wrote a lot down here.",
    "A stone figure with a tall, still face. Its eyes glow, a very little, like coals that were never put out.",
    "A shaft of light with no sky above it. The dust turns in it.",
    "Columns of dark stone, six-sided, as if cut with a ruler. They cooled all at once, a long time ago.",
  ],
};

/**
 * Pure function. The block of an exposed cell of the temple: glyph paving on the processional way, temple stone elsewhere on the floor and the roof, fluted shafts with a plinth, a ring of
 * glyph stone and a papyrus capital on the columns, and a frieze of glyph stone along the walls.
 *
 * @param {{y: number, floor: boolean, ceiling: boolean}} c - paint.js's cell @param {number} wx @param {number} wz @param {object} plan @param {number} k - column index
 * @returns {number} block id
 */
function templeWall(c, wx, wz, plan, k) {
  const [u, v] = toUV(plan.frame, wx, wz), kind = plan.kind[k], floor = kind === MASS ? FLOOR : plan.floor[k], h = c.y - plan.mid[k] - floor;
  if (c.floor) return Math.abs(v) <= 2 && u < SANCTUM.u[0] ? ID.glyph_stone : ID.temple_stone;
  if (c.ceiling) return ID.temple_stone;
  if (kind === AIR && plan.depth[k] > -COLUMN_REACH) {
    if (h < CAPITAL.plinth) return ID.temple_stone;
    const bell = plan.base[k] - CAPITAL.bell;
    return h >= bell ? ID.papyrus_capital : h >= bell - 2 ? ID.glyph_stone : ID.fluted_column;
  }
  return h === FRIEZE_H || h === FRIEZE_H + 1 ? ID.glyph_stone : ID.temple_stone;
}
