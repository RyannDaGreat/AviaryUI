/**
 * Lodestone Mass (owner msg 301: "make each one special"): a dome cavern in the Crystal Depths with a huge magnet hanging in the middle of it.
 *
 *  - The Mass: a lump of lodestone 26 blocks across that hangs in the air in the middle of the hall, clear of the floor and the roof. Veins of frostgem glow pale blue in it, and it hums.
 *  - The filings: iron needles stand on the floor all round it, thick and tall under it, thinning out toward the wall. They are the lines of its field.
 *  - The pull (lode_watch.js): loose iron and steel on the ground within reach of the Mass slides to it and sticks to it, and an iron or steel tool in your hand is torn out of it when you come near.
 *    Wood, rubble, copper and frostgem are left alone, so the way in is a non-iron pick: a frostgem pick still cuts lodestone.
 *  - Under it, on the floor, in a clear ring: a hoard chest, the things the Mass took from others.
 *
 * The rest of the lens is the old hard-rock cave (lodestone for walls, only an iron pick cuts it). Shape class H like the Vein Terraces: a per-column plan, then the shaper compares per cell, and every
 * decoration is a pure function of the cell and the plan (decorate.js slab independence).
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {hash3, rand01} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AREA, AIR, ROCK, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, columnPos, rimEase, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {HALL, MASS, NEEDLES, inMass, hallFloorRoof, needleHeight, veinAt} from "./lode_geom.js";

/** Blocks over which the hall eases to nothing at the lens rim. */
const RIM_EDGE = 20;
/** Rock kept under the floor and over the roof so the province's caves do not open into the hall. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** A column farther than MASS_REACH blocks from the middle holds none of the Mass (its radius, its lumps and a block of slack). */
const MASS_REACH = MASS.radius + MASS.lump + 1;
/** Shares of the Mass's cells that are iron ore (a roll per cell) and, off its veins, frostgem ore (the cells on a vein are all frostgem ore, which glows). */
const MASS_IRON = 0.1, MASS_FROST = 0.015;
/** Shares of the hall wall that are lodestone and, then, iron ore (the rest stays the layer's rock): the old hard-rock cave. */
const WALL_LODE = 0.3, WALL_IRON = 0.06;
/** Floor cells of the hall: shares (cumulative) of gravel and of iron ore (iron filings that have fallen). */
const FLOOR_GRAVEL = 0.4, FLOOR_IRON = 0.07;
/** A needle's tip is frostgem ore when it stands within this share of the field's reach of the axis (the field sparks where it is strongest). */
const SPARK_SHARE = 0.55;
/** The Places spot stands in the hall this far from the middle, [nearest, farthest] blocks: outside the needles' thick ring, in sight of the Mass. */
const SPOT_RING = [26, 40];
/** Hash salt of the Mass's cells. */
const SALT = {mass: 9831};

const ID_NAME = "lodestone_mass";
/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.lodePlan ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;

export const LODESTONE_MASS = {
  id: ID_NAME, name: "Lodestone Mass", layer: "crystal", danger: 1,
  place: bigPlace(GROUPS.mo_small.id, [90, 280], 150, [-250, -850], [-120, -850], 1.5),
  cave: 0.4, tunnel: 0.07, inner: "lodestone",
  /**
   * Query (reads the lens table). The per-column plan: the hall's floor and roof (blocks relative to the lens middle), the distance to the middle, the height of the iron filings, and the middle itself.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, heart: object, mid: Int16Array, floor: Int8Array, roof: Int8Array, hd: Float32Array, nh: Int8Array}} mid is 0 outside the hall
   */
  plan(ctx, D, code) {
    const col = ctx.bio, rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("lodestone_mass: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z), heart = {...middle, cx: Math.floor(middle.x), cz: Math.floor(middle.z), mid: Math.round(blob.y)};
    const p = {owner: ID_NAME, heart, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), hd: new Float32Array(AREA), nh: new Int8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), px = x + 0.5 - heart.x, pz = z + 0.5 - heart.z, d = Math.hypot(px, pz);
      if (d >= HALL.radius + HALL.ease) return;
      const room = spanRoom(col, i), fr = hallFloorRoof(d), floor = Math.max(fr.floor, -room.down + FLOOR_SEAL + 1);
      p.mid[k] = col.mid[i]; p.hd[k] = d;
      p.floor[k] = floor;
      p.roof[k] = Math.min(floor + Math.round((fr.roof - floor) * rimEase(col.rim[i], RIM_EDGE)), room.up - ROOF_SEAL - 1);
      p.nh[k] = needleHeight(D.seed, px, pz);
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, except the Mass and the iron needles (rock); rock under the floor and over the roof. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k] || plan.roof[k] <= plan.floor[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
    if (rel >= floor && rel <= roof) {
      if (plan.hd[k] < MASS_REACH && inMass(x + 0.5 - plan.heart.x, rel, z + 0.5 - plan.heart.z)) return FORCE_ROCK;
      return rel - floor < plan.nh[k] ? FORCE_ROCK : FORCE_AIR;
    }
    if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell: the old hard rock (lodestone and iron ore on the walls and roof), gravel and fallen iron filings on the floors. */
  wall: c => c.floor ? (c.r < FLOOR_GRAVEL ? ID.gravel : c.r < FLOOR_GRAVEL + FLOOR_IRON ? ID.iron_ore : 0) : c.r < WALL_LODE ? ID.lodestone : c.r < WALL_LODE + WALL_IRON ? ID.iron_ore : 0,
  /** Command. The Mass (lodestone, with iron and glowing frostgem veins) and the iron needles: every rock cell the shaper made there, painted from the cell's own roll. */
  decorateColumn(env) {
    const plan = planOf(env);
    if (!plan) return;
    const {w, wy0, wy1, x0, z0, seed} = env, {heart} = plan;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const k = columnK(x, z), mid = plan.mid[k], f = plan.floor[k];
      if (!mid || plan.roof[k] <= f) continue;
      const nearMass = plan.hd[k] < MASS_REACH, needle = plan.nh[k];
      if (!nearMass && !needle) continue;
      for (let y = wy0 + 1; y < wy1 - 1; y++) {
        const rel = y - mid;
        if (rel < f || rel > plan.roof[k] || env.code(x, y, z) < ROCK) continue;
        let id = 0;
        if (nearMass && inMass(x0 + x + 0.5 - heart.x, rel, z0 + z + 0.5 - heart.z)) {
          const roll = rand01(hash3(seed + SALT.mass, x0 + x, y, z0 + z));
          id = veinAt(x0 + x + 0.5, y + 0.5, z0 + z + 0.5) || roll < MASS_FROST ? ID.frostgem_ore : roll < MASS_FROST + MASS_IRON ? ID.iron_ore : ID.lodestone;
        } else if (rel - f < needle) id = rel - f === needle - 1 && plan.hd[k] < SPARK_SHARE * NEEDLES.reach ? ID.frostgem_ore : ID.iron_ore;
        if (id) w[colIndex(x, y - wy0, z)] = id;
      }
    }
  },
  /** Command. The hoard chest on the floor under the middle of the Mass, in the clear ring the needles leave. */
  decorate(env, {x, y, z, wx, wz, c, floor}) {
    if (c !== AIR || !floor) return;
    const plan = planOf(env), k = columnK(x, z);
    if (plan?.mid[k] && wx === plan.heart.cx && wz === plan.heart.cz && y - plan.mid[k] === plan.floor[k]) put(env, x, y, z, ID.hoard_chest);
  },
  /** Query. Camps start only on plain floor, not in the needles or under the Mass. */
  campCell(env, {x, y, z}) {
    const plan = planOf(env), k = columnK(x, z);
    return !!plan?.mid[k] && plan.hd[k] >= NEEDLES.reach && y - plan.mid[k] === plan.floor[k];
  },
  /** Query. The Places spot stands in the hall, outside the thick of the needles, in sight of the Mass (on the floor, not up in a tunnel of the same lens). */
  spot(w, x, y, z, {blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), d = Math.hypot(x + 0.5 - h.x, z + 0.5 - h.z);
    return d >= SPOT_RING[0] && d <= SPOT_RING[1] && y - Math.round(blob.y) === HALL.floor;
  },
  /** Query. The Places spot looks at the Mass. */
  lookAt: ({blob, seed}) => { const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z); return {x: h.x, z: h.z}; },
  fog: [0.014, 0.014, 0.020],
  ambient: 2.6, // dark heavy rock: the plain floor left the view at brightness 16 of 255; more of the least light lets the Mass and the needles read
  bed: "lode_hum",
  blurb: "A dome cavern with a lump of lodestone the size of a house hanging in the air in the middle of it, with veins of pale blue light, and iron needles standing on the floor all round it like filings round a magnet. It pulls iron: loose iron and steel slides to it and sticks, and it tears an iron tool out of your hand when you come near. Under it lies a hoard of things it took from others. Bring something that is not iron.",
  inspect: [
    "A lump of lodestone as big as a house, hanging in the air. Nothing holds it up.",
    "Iron needles, thick as your arm, standing tallest under the lump. Their tips stop short of it.",
    "Something here pulls at your pack. Anything iron wants to go up there.",
    "The air hums, low and steady, like a wire in the wind.",
  ],
};
