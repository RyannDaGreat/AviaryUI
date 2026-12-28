/**
 * Falls Reach, the waterfall cavern (owner msg 301: "make each one special"). A hall over 250 blocks across round a misty lake, with a cliff on its north side more than two hundred
 * blocks high. A river crosses a terrace on top of the cliff and pours off the lip in a wide ribbon (and two thin ones), all the way down into the lake. The layout in lens
 * coordinates is falls_layout.js; the shape of it:
 *
 *  - a stone ledge along the foot of the cliff BEHIND the water, reached by a path that climbs the west wall; at its middle a low door opens into a hidden room with a hoard chest;
 *  - rainbow light: a rainbow standing on the lake in front of the fall, and six prism shafts of coloured light falling from the roof;
 *  - the lake's mist: a soft veil where the fall lands (effects/water.js `softMist`) and the hall's pale fog, no white specks;
 *  - rapids: a river comes out of the east wall, drops down a stepped channel that a boat runs, and runs into the lake.
 *
 * Shape class H plus set pieces: the plan gives each column a floor and a roof (and flags), the shaper cuts air between them (falls_layout.js cellAt), and `decorateColumn`
 * stamps the water (ribbons, ponds, rapids), the rainbow, the shafts and the chest from the same pure functions, so every slab draws the same cells.
 */
import {ID, blocks} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {smoothstep, hash3, rand01} from "../../noise.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {AREA, AIR, WATER, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {
  SURF, LIP, LEDGE, FACE, GAP, FALLS, HUES, FLAG, CELL, SHEET_BOTTOM, SHEET_TOP, RAINBOW, LAKE, RUN,
  columnPlan, cellAt, inSheet, capCell, runAt, runWater, rainbowHue, shaftHue, roomChest, fallNear, hallDistance, lakeDistance, FLOOR_SEAL, ROOF_SEAL,
} from "./falls_layout.js";

/** A pool top this far under the lens middle means no pool in the column (only the hall holds water). */
const NO_POOL = -400;
/** Scales (blocks) of the slow noises that roll the ground and the roof, and the wall's phase. */
const GROUND_SCALE = 30, ROOF_SCALE = 60, WALL_SCALE = 45;
/** The most distance (blocks from a point) at which a column is "at" that point (isSpot); one column per point, the nearest. */
const SPOT_REACH = 0.8;
/** Hash salts of the decorations (the nooks use 9411 to 9417, decorate.js 6101 to 6107, rime 9431 and 9432). */
const SALT_MOSS = 9441, SALT_PLANT = 9442;
/** Decoration rolls: moss patches on the bank, lanternweed and seaweed on the lake bed. */
const MOSS_BELOW = 0.05, WEED_BELOW = 0.05, SPROUT_BAND = [0.05, 0.1];
/** The shares of the wall's materials (cumulative): bed of the lake (sand, gravel, clay); ground (sand beach, gravel, mossy stone, lush moss); a walkway (mossy stone, slate); wall (slate, mossy stone, deepstone). */
const BED = [0.45, 0.8], BEACH = [0.55, 0.85], WALKWAY = 0.55, WALL = [0.5, 0.78];
/** The wall is laid in patches of PATCH blocks (one roll for a whole patch, so the streaks read as streaks, not speckle). */
const PATCH = 5;
/** Rock above the beach line (blocks over the water) where the ground turns from sand and gravel to moss. */
const BEACH_HEIGHT = 5;

/** The south shore, as shares of the lake's half depth south of its middle: the Places spot lies between them (near the water, so the fall is in sight). */
const SHORE_BAND = [0.6, 1.4];

/** Pure function of the seed and the cell. The roll shared by every cell of one PATCH-block patch of wall. @example patchRoll(1, 0, 0, 0) === patchRoll(1, 4, 4, 4) // true @example patchRoll(1, 0, 0, 0) === patchRoll(1, 5, 0, 0) // false */
export const patchRoll = (seed, x, y, z) => rand01(hash3(seed + SALT_MOSS, Math.floor(x / PATCH), Math.floor(y / PATCH), Math.floor(z / PATCH)));

/**
 * Pure function. The block key of an exposed solid cell of Falls Reach (paint.js): sand, gravel and clay on and under the lake, gravel and moss on the banks, mossy stone and slate
 * on the walkways, and streaks of slate, mossy stone and deepstone on the walls.
 *
 * @param {{r: number, floor: boolean, ceiling: boolean, wet: boolean}} c @param {number} q - patchRoll @param {number} yr - height over the lens middle @param {boolean} walkway - a ledge or path column
 * @returns {string} block key, or "" for the layer's own rock
 * @example fallsWall({r: 0.2, floor: false, ceiling: false, wet: true}, 0.5, SURF - 10, false) // "sand"
 * @example fallsWall({r: 0.9, floor: true, ceiling: false, wet: false}, 0.5, SURF + 2, false) // "gravel"
 * @example fallsWall({r: 0.2, floor: true, ceiling: false, wet: false}, 0.5, LEDGE, true) // "mossstone"
 * @example fallsWall({r: 0.2, floor: false, ceiling: false, wet: false}, 0.1, 0, false) // "slate"
 */
export function fallsWall(c, q, yr, walkway) {
  if (c.wet) return c.r < BED[0] ? "sand" : c.r < BED[1] ? "gravel" : "clay";
  if (c.floor && walkway) return c.r < WALKWAY ? "mossstone" : "slate";
  if (c.floor) {
    if (yr < SURF + BEACH_HEIGHT) return c.r < BEACH[0] ? "sand" : "gravel";
    return c.r < BEACH[0] ? "lushmoss" : c.r < BEACH[1] ? "mossstone" : "gravel";
  }
  if (c.ceiling) return c.r < WALL[1] ? "slate" : "";
  return q < WALL[0] ? "slate" : q < WALL[1] ? "mossstone" : "";
}

/**
 * Query (reads the seeded warp). The middle of a lens in world coordinates [x, z]: the plan lays the hall out in blocks round it, not in the lens's warped coordinates (the warp
 * stretches and squeezes them by half or more, which would squeeze the rapids and thin the ribbon).
 *
 * @param {number} seed @param {{x: number, z: number}} blob - the blobOf record
 * @returns {number[]}
 */
const middleOf = (seed, blob) => warpedOrigin(warpFor(seed), blob.x, blob.z);

/**
 * Query. The plan of Falls Reach in a decoration env, or null when no lens of it reaches this column (cached on the env).
 *
 * @param {object} env - decorate.js env
 * @returns {object|null}
 */
const planOf = env => (env.fallsPlan === undefined ? (env.fallsPlan = env.ctx.plans.find(p => p?.owner === "falls_reach") ?? null) : env.fallsPlan);

/**
 * Pure function. Whether a column is the one nearest a point of the lens among itself and its eight neighbours, and within SPOT_REACH of it: the warp of the lens makes its u and
 * v real numbers, so "the cell at (u0, v0)" is the column whose (u, v) is closest, found without looking farther than the ring of one column the plan holds.
 *
 * @param {{u: Float32Array, v: Float32Array}} plan @param {number} k - column index (ctxIndex) @param {number} u0 @param {number} v0
 * @returns {boolean}
 * @example isSpot({u: Float32Array.from([0, 0.2, 1]), v: Float32Array.from([0, 0, 0])}, 1, 0.2, 0, 3) // true (a one row plan 3 wide)
 */
export function isSpot(plan, k, u0, v0, side = SIDE) {
  const d = i => Math.hypot(plan.u[i] - u0, plan.v[i] - v0), mine = d(k);
  if (mine > SPOT_REACH) return false;
  const x = k % side, z = Math.floor(k / side);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const nx = x + dx, nz = z + dz;
    if ((dx || dz) && nx >= 0 && nx < side && nz >= 0 && nz * side + nx < plan.u.length && d(nz * side + nx) < mine) return false;
  }
  return true;
}

/**
 * Factory. Builds the Falls Reach record. nooks.js is not involved: the biome is one self-contained file pair.
 *
 * @returns {object} a biome record (biomes/index.js)
 */
export function makeFallsReach() {
  return {
    id: "falls_reach", name: "Falls Reach", layer: "crystal", danger: 2, dry: true, // dry: the layer's water table is gone; the lake is the biome's own pool
    place: {...bigPlace(GROUPS.mo_falls.id, [200, 250], 170, [-250, -300], [-70, -470]), first: true}, // first: a larger region never bites its hall
    cave: 0.34, tunnel: 0.08,
    ambient: 2.8, // a hall this big needs a higher floor of light to read at all: the mist glows pale
    softMist: true, // effects/water.js: the falls here throw soft mist, no white spray or droplets
    spot: (w, x, y, z, {blob, seed}) => { const [mx, mz] = middleOf(seed, blob), v = z - mz; return v > LAKE.v + LAKE.rv * SHORE_BAND[0] && v < LAKE.v + LAKE.rv * SHORE_BAND[1] && Math.abs(x - mx) < LAKE.ru * 0.6 && y - blob.y < SURF + 8; }, // the Places spot: the south shore, as near the fall as dry ground gets
    lookAt: ({blob, seed}) => { const [mx, mz] = middleOf(seed, blob); return {x: mx, z: mz + FACE}; },
    pool: {liquid: "water", top: (plan, k) => plan.pool[k]},
    /**
     * Query (reads the seeded noise). The per-column plan (falls_layout.js columnPlan): floor and roof, flags, the lens coordinates, the pool surface and the wall's phase.
     *
     * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
     * @returns {object}
     */
    plan(ctx, D, code) {
      const n = biomeNoise(D.seed, "falls"), col = ctx.bio, middles = new Map();
      const p = {owner: "falls_reach", mid: new Int16Array(AREA), floor: new Int16Array(AREA), roof: new Int16Array(AREA), flags: new Uint16Array(AREA), pool: new Int16Array(AREA).fill(NO_POOL),
        edge: new Float32Array(AREA), phase: new Float32Array(AREA), u: new Float32Array(AREA), v: new Float32Array(AREA)};
      eachSpan(col, code, (k, i) => {
        if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
        const [x, z] = columnPos(ctx, k), b = col.blob[i];
        if (!middles.has(b.h)) middles.set(b.h, middleOf(D.seed, b));
        const [mx, mz] = middles.get(b.h), u = x - mx, v = z - mz, room = spanRoom(col, i);
        p.mid[k] = col.mid[i]; p.u[k] = u; p.v[k] = v;
        const c = columnPlan(u, v, n.n2(x / GROUND_SCALE, z / GROUND_SCALE), n.n2(x / ROOF_SCALE + 40, z / ROOF_SCALE), room);
        p.floor[k] = c.floor; p.roof[k] = c.roof; p.flags[k] = c.flags; p.edge[k] = c.edge;
        p.phase[k] = Math.PI * n.n2(x / WALL_SCALE + 9, z / WALL_SCALE);
        if (c.flags & FLAG.HALL && (!(c.flags & FLAG.RUN) || c.floor <= SURF)) p.pool[k] = SURF; // a bank at or under the lake's surface is lake
      });
      return p;
    },
    /** Pure function. A new cave value: air from the floor to the roof by falls_layout.js cellAt, rock round it. Where the plan is empty, the province's value. */
    shaper(v, x, y, z, w, col, i, D, plan, k) {
      const flags = plan.flags[k];
      if (col.mid[i] !== plan.mid[k] || !flags) return v;
      const yr = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
      if (!(flags & FLAG.TERRACE) && (yr < floor - FLOOR_SEAL || yr > roof + ROOF_SEAL)) return v;
      return cellAt(plan.u[k], plan.v[k], yr, floor, roof, flags, plan.edge[k], plan.phase[k]) === CELL.AIR ? FORCE_AIR : FORCE_ROCK;
    },
    wall: (c, code, wx, wz, seed, plan, k) => {
      const yr = c.y - plan.mid[k], flags = plan.flags[k], key = fallsWall(c, patchRoll(seed, wx, c.y, wz), yr, !!(flags & (FLAG.LEDGE | FLAG.PATH)));
      return key && ID[key];
    },
    /**
     * Command. Stamps the water (the ribbons, their ponds, the rapids), the rainbow, the prism shafts and the chest into the cells the shaper left for them: a pure function of the
     * cell's lens coordinates, so every slab that sees a cell writes the same block.
     */
    decorateColumn(env) {
      const plan = planOf(env);
      if (!plan) return;
      const {w, wy0, wy1} = env;
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const k = (z + PAD) * SIDE + x + PAD, flags = plan.flags[k];
        if (!flags) continue;
        const mid = plan.mid[k], u = plan.u[k], v = plan.v[k], floor = mid + plan.floor[k], roof = mid + plan.roof[k], put = (y, id) => { const i = colIndex(x, y - wy0, z); if (w[i] === 0 && env.code(x, y, z) === AIR && env.biome(x, y, z)?.id === "falls_reach") w[i] = id; };
        const from = Math.max(wy0 + 1, floor), to = Math.min(wy1 - 2, roof);
        if (fallNear(u, 0) >= 0 && v > FACE + GAP - 1.5 && v < FACE + GAP + 1.5) for (let y = Math.max(from, mid + SHEET_BOTTOM); y <= Math.min(to, mid + SHEET_TOP); y++) if (inSheet(u, v, y - mid)) put(y, ID.water_7);
        if (flags & (FLAG.POND | FLAG.GAP)) for (let y = Math.max(from, mid + LIP - 3); y <= Math.min(to, mid + LIP - 1); y++) if (flags & FLAG.POND || capCell(u, v, y - mid) === 2) put(y, ID.water_8);
        if (flags & (FLAG.RUN | FLAG.FOOT)) {
          const run = runAt(u, v);
          for (let y = from; y <= Math.min(to, floor + 3); y++) { const level = runWater(run, y - mid); if (level) put(y, ID[`water_${level}`]); }
        }
        if (flags & FLAG.BOW) for (let y = from; y <= to; y++) { const h = rainbowHue(u, v, y - mid); if (h >= 0) put(y, ID[`rainbow_${HUES[h]}`]); }
        if (flags & FLAG.SHAFT) { const h = shaftHue(u, v); for (let y = to; y >= from; y--) put(y, ID[`prism_${HUES[h]}`]); }
        if (flags & FLAG.TERRACE && flags & FLAG.ROOM) {
          const [cu, cv, cy] = roomChest();
          if (isSpot(plan, k, cu, cv) && cy + mid >= wy0 + 1 && cy + mid < wy1 - 1) w[colIndex(x, cy + mid - wy0, z)] = ID.hoard_chest;
        }
      }
    },
    /** Command. Moss patches on the banks, lanternweed and seaweed on the lake bed (decorate.js: cell {x, y, z, wx, wz, c, floor, ceil, r}). */
    decorate(env, cell) {
      const {x, y, z, c, floor, r} = cell, i = colIndex(x, y - env.wy0, z);
      if (env.w[i] !== 0 || !floor) return;
      if (c === AIR && r < MOSS_BELOW) env.w[i] = ID.moss_patch;
      else if (c === WATER && r < WEED_BELOW) env.w[i] = ID.seaweed;
      else if (c === WATER && r >= SPROUT_BAND[0] && r < SPROUT_BAND[1]) env.w[i] = ID.lanternweed;
    },
    fog: [0.15, 0.19, 0.23], // a pale mist over cold water
    bed: "falls_roar",
    spawns: [["sluice_crab", 3], ["cavefin", 2, {water: true}], ["glass_shrimp", 2, {water: true}], ["gloombat", 1]],
    blurb: "A hall over two hundred blocks across with a lake at its middle, and a cliff on the north side more than two hundred blocks high. A river pours over the top in one wide ribbon, all the way down into the mist. A path climbs the west wall to a ledge behind the water, and a rainbow stands on the lake. East of the lake the water runs out through rapids: bring a boat.",
    inspect: [
      "Water, falling for longer than you can watch it. The roar comes up through your boots.",
      "Wet stone, green with moss. It stays wet from the spray, and it is slippery in places.",
      "A path worn into the wall by people who came before you.",
      "Rainbow light, laid across the mist. It has nothing to hold: you walk straight through it.",
    ],
  };
}
