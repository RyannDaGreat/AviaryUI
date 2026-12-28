/**
 * Clay Beds (deep layer "flooded"): a potters' valley. Shape class H (per-column plan, then compares per cell), the geometry in clay_geom.js.
 *
 * What a player finds:
 *  - a long valley floor between terraced banks of clay, one block a step, the clay banded by height, one band a step, in red, ochre, white and blue (a rainbow of contour lines);
 *  - at the head of the valley a beehive kiln of red brick with a chimney that rises to the roof and a fire burning in it (a working kiln: it can fire clay);
 *  - the potters' yard on the valley floor in front of the kiln: a post with a lamp, a stall with a potter who sells pots and bricks and buys clay, two guards, stacks of brick, big pots;
 *  - clay pits in the floor between the yard and the open end: round hollows five deep with the strata in their walls and a puddle of slip at the bottom. Dig them for four colours of clay,
 *    fire four of a colour in a kiln for a hard tile, take the clay to the potter.
 * Every decoration is a pure function of the cell and the plan (decorate.js slab independence).
 */
import {ID} from "../../blocks.js";
import {lerp} from "../../noise.js";
import {eachSpan} from "./field.js";
import {AIR, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, patchNoise, rimEase, spanRoom} from "./kit.js";
import {heartOf} from "./lens_heart.js";
import {put} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {siteId, CAMPS} from "../folk/camps.js";
import {FLOOR, KILN_AT, U_OPEN, FLOOR_HALF, DOME, YARD, SLIP, layoutOf, localCell, fromLocal, axisDistance, floorRel, roofRel, pitDepth, kilnCell, yardCell} from "./clay_geom.js";

const ID_NAME = "clay_beds";
/** What a column is (plan.kind): valley floor, terrace, clay pit. */
const KIND = {valley: 0, terrace: 1, pit: 2};
/** Blocks over which the field eases to nothing at the lens rim, and the scales (blocks) of the terrace-edge wobble and the roof-height noise. */
const RIM_EDGE = 24, WOBBLE_SCALE = 18, HEIGHT_SCALE = 70;
/** The plan's value for "no slip here": a surface far under any floor. */
const NO_POOL = -100;
/** Rock kept under the floor and over the roof, so the province's own caves do not open into the field. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** The clays from the lowest band up, the blocks' keys, the height of a band (blocks) and how far the patch noise bends its edges (blocks); patches of the valley floor are scaled PATCH blocks. */
const STRATA = ["red_clay", "ochre_clay", "white_clay", "blue_clay"], BAND = 1, BAND_BEND = 0.35, PATCH = 7;
/** The valley floor is dirt where the patch noise is over DIRT_OVER, else wet clay; the yard's gravel is this far from the kiln's middle (blocks). */
const DIRT_OVER = 0.25, KILN_FLOOR_R = DOME.r + 0.5;
/** The Places spot: the cells (along the axis from the open end) where the spot may stand, and how many columns the search tries first. */
const SPOT_U = [U_OPEN + 4, KILN_AT + YARD.post[0] - 14], SPOT_HALF = 3, PROBES = 10;

/** Pure function. The kiln's middle in the world (x, z) for a heart and a path. @example kilnOf({cx: 10, cz: 20}, 0) // {x: 10.5, z: 20.5} */
const kilnOf = ({cx, cz}, path) => { const [dx, dz] = fromLocal(KILN_AT, 0, path); return {x: cx + dx + 0.5, z: cz + dz + 0.5}; };
/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.clay ??= env.ctx.plans.find(p => p?.owner === ID_NAME);
/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;
/** Pure function. The key of the clay of a height: the band it is in, bent by a noise in [-1, 1]. @example strataKey(-8, 0) // "red_clay" */
export const strataKey = (rel, bend) => STRATA[((Math.floor((rel + BAND_BEND * bend) / BAND) % STRATA.length) + STRATA.length) % STRATA.length];

export const CLAY_BEDS = {
  id: ID_NAME, name: "Clay Beds", layer: "flooded", danger: 0,
  // the lens stays inside the Flooded Deep (y 0 to -160): a span never leaves its layer, and the valley needs about thirty blocks of air over its middle
  place: bigPlace(GROUPS.mo_pocket.id, [60, 150], 40, [-120, -130], [-10, -158]),
  dry: true,
  pool: {liquid: "water", top: (plan, k) => plan.pool[k]},
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the heart and the layout, then for each column its floor and roof (rel to the lens middle), the surface of
   * the slip in a pit, the kind and the pit's depth.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, ID_NAME), col = ctx.bio, heart = heartOf(ctx, D, code, ID_NAME), {path} = layoutOf(D.seed, heart.cx, heart.cz), unit = a => 0.5 + 0.5 * a;
    const p = {owner: ID_NAME, heart, path, kiln: kilnOf(heart, path), mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), pool: new Int8Array(AREA).fill(NO_POOL), kind: new Uint8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), [u, v] = localCell(x - heart.cx, z - heart.cz, path), room = spanRoom(col, i), ease = rimEase(col.rim[i], RIM_EDGE);
      const s = axisDistance(u, v), ground = floorRel(s, n.n2(x / WOBBLE_SCALE, z / WOBBLE_SCALE)), pit = pitDepth(D.seed, heart.cx, heart.cz, u, v);
      const floor = Math.max(ground - pit, -room.down + FLOOR_SEAL + 1), top = Math.max(ground, FLOOR);
      const roof = roofRel(Math.hypot(u - KILN_AT, v), top, unit(n.n2(x / HEIGHT_SCALE + 90, z / HEIGHT_SCALE)));
      p.mid[k] = col.mid[i]; p.floor[k] = floor; p.kind[k] = pit ? KIND.pit : s <= FLOOR_HALF ? KIND.valley : KIND.terrace;
      p.roof[k] = Math.min(Math.round(lerp(top, roof, ease)), room.up - ROOF_SEAL - 1);
      if (pit && floor < SLIP) p.pool[k] = SLIP;
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof; rock under the floor and over the roof. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i], f = plan.floor[k], r = plan.roof[k];
    if (r <= f + 1) return v;
    if (rel > f && rel <= r) return FORCE_AIR;
    if ((rel > r && rel <= r + ROOF_SEAL) || (rel <= f && rel > f - FLOOR_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /**
   * Pure function. Wall block of an exposed cell (paint.js): the banks and the pits' walls are clay banded by height (red, ochre, white, blue), the valley floor patches of wet clay
   * and dirt, the kiln's floor brick. Roofs stay the layer's rock.
   */
  wall(c, code, wx, wz, seed, plan, k) {
    const mid = plan?.mid[k];
    if (!mid || c.ceiling) return 0;
    const rel = c.y - mid, bend = patchNoise(seed, ID_NAME, wx, c.y, wz, PATCH), kind = plan.kind[k];
    if (c.wet) return ID.clay;
    if (rel === FLOOR && Math.hypot(wx + 0.5 - plan.kiln.x, wz + 0.5 - plan.kiln.z) < KILN_FLOOR_R) return ID.terracotta;
    if (kind === KIND.valley && rel === FLOOR && c.floor) return bend > DIRT_OVER ? ID.dirt : ID.clay;
    return ID[strataKey(rel, bend)];
  },
  /** Command. Builds the kiln, the yard and its people: cells of air in the kiln's frame (clay_geom.js kilnCell, yardCell). */
  decorate(env, cell) {
    const {x, y, z, wx, wz, c, r} = cell, plan = planOf(env), k = columnK(x, z), mid = plan?.mid[k];
    if (c !== AIR || !mid) return;
    const {heart, path} = plan, [u, v] = localCell(wx - heart.cx, wz - heart.cz, path), a = u - KILN_AT, b = v, up = y - mid - FLOOR;
    if (Math.abs(a) > DOME.r + 2 && (a < YARD.post[0] - 3 || a > -4 || Math.abs(b) > 6)) return;
    const key = kilnCell(a, b, up, r) ?? yardCell(a, b, up, CAMPS[ID_NAME].lamp);
    if (key && put(env, x, y, z, ID[key])) return;
    if (up === 1 && a === YARD.trader[0] && b === YARD.trader[1]) growPotters(env, wx, y, wz, heart, path);
  },
  /** Query. The Places spot stands on the valley floor between the pits and the yard, in sight of the kiln. */
  spot(w, x, y, z, {blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), cx = Math.floor(h.x), cz = Math.floor(h.z), [u, v] = localCell(Math.floor(x) - cx, Math.floor(z) - cz, layoutOf(seed, cx, cz).path);
    return u >= SPOT_U[0] && u <= SPOT_U[1] && Math.abs(v) <= SPOT_HALF;
  },
  /** Query. The Places spot looks at the kiln. */
  lookAt: ({blob, seed}) => kilnWorld(blob, seed),
  /** Query. Columns the Places search tries first: a line along the valley floor. */
  probes: ({blob, seed}) => {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), cx = Math.floor(h.x), cz = Math.floor(h.z), {path} = layoutOf(seed, cx, cz);
    return Array.from({length: PROBES}, (_, i) => { const [dx, dz] = fromLocal(Math.round(SPOT_U[0] + (SPOT_U[1] - SPOT_U[0]) * i / (PROBES - 1)), 0, path); return [cx + dx, cz + dz]; });
  },
  fog: [0.020, 0.014, 0.010], // warm brown with a touch of kiln smoke
  bed: "kiln_crackle",
  blurb: "A potters' valley: terraced banks of red, ochre, white and blue clay step down to a flat floor with deep clay pits in it. At the head of the valley a brick kiln with a chimney up to the roof still burns, and the potters' yard in front of it sells pots and bricks. Dig the pits for coloured clay and fire four of a colour into a tile.",
  inspect: [
    "Clay in bands, one colour to a step: red, ochre, white, blue, and round again. Each step of the bank is one block high.",
    "A pit as deep as a house, its walls striped with every colour. At the bottom, a puddle of slip.",
    "A kiln shaped like a beehive, with its chimney going up into the roof. Heat comes out of the door.",
    "Stacks of red brick and a row of big pots, all in the potters' yard.",
  ],
};

/**
 * Query (reads the lens table and the warp noise). The kiln's middle in the world: the lens heart plus the axis offset to the kiln.
 *
 * @param {{x: number, z: number}} blob - the lens @param {number} seed
 * @returns {{x: number, z: number}}
 */
function kilnWorld(blob, seed) {
  const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), cx = Math.floor(h.x), cz = Math.floor(h.z), [dx, dz] = fromLocal(KILN_AT, 0, layoutOf(seed, cx, cz).path);
  return {x: cx + dx + 0.5, z: cz + dz + 0.5};
}

/**
 * Command. The potters of the yard as spawn records (folk/site.js has the same shape): the trader at its cell, the guards at theirs. Called from the trader's own cell, so the
 * records are made once. Cells are given in the kiln's frame (YARD) and turned to the world.
 *
 * @param {object} env - decorate.js env, with `spawns` @param {number} wx @param {number} y @param {number} wz - the trader's cell
 * @param {{cx: number, cz: number}} heart @param {number} path
 */
function growPotters(env, wx, y, wz, heart, path) {
  const folk = {id: siteId(wx, y, wz), nook: ID_NAME}, home = fromLocal(KILN_AT + YARD.trader[0], YARD.trader[1], path);
  const guard = ([a, b]) => { const [dx, dz] = fromLocal(KILN_AT + a, b, path); return {kind: "gnome", x: wx + dx - home[0], y, z: wz + dz - home[1], folk, guard: true}; };
  env.spawns.push({kind: "gnome", x: wx, y, z: wz, folk, shop: "folk_potter"}, ...YARD.guards.map(guard));
}
