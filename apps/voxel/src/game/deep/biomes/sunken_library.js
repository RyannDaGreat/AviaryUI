/**
 * Sunken Library (owner msgs 295, 297: "terrible geometry", Alexandria, a big underground spiral, Hogwarts libraries with moving staircases, books you can take). It used to be rows of bookshelf
 * blocks in a cave with a puddle. Now it is a building (library_layout.js has the plan, library_props.js what stands in it):
 *
 *  - the Great Rotunda: a round hall 26 blocks in radius under a dome, five floors of galleries round an open well, the lowest floor and a deep pit under water. A chandelier hangs in the dome.
 *  - four naves 80 blocks long, with a vaulted void down the middle and galleries on every floor lined with shelves; reading desks in the gaps of the shelf rows.
 *  - stairs: a flight climbs a quarter turn of the ring for each floor, and between the floors four flights swing across the well by themselves and dock on the ring (library/stairs.js).
 *  - the Circulation Desk on the second floor, where the Librarian trades (folk/roles.js librarian): books, ink and paper.
 *  - the Archivist's vault in the pit, and a reading room vault at the end of each nave.
 *
 * Shape class H, like the Ossuary: the plan gives each column of the lens that holds a part of the library its lens, the shaper cuts air and rock by the model, and `wall` paints each exposed
 * rock cell by what the model says it is (a shelf is a rock cell painted as a bookshelf). The props are decorated into the air.
 */
import {ID} from "../../blocks.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {AREA, AIR, WATER, FORCE_AIR, FORCE_ROCK, GROUPS, PAD, SIDE, bigPlace, columnPos} from "./kit.js";
import {put} from "./nook_props.js";
import {siteId} from "../folk/camps.js";
import {M, G0, WATER_DEPTH, RW, modelCell, columnInModel, angleOf, floorY} from "./library_layout.js";
import {propAt, CIRCULATION} from "./library_props.js";
import {CS, colIndex} from "../../constants.js";

const ID_NAME = "sunken_library";
/** Share of the shelf cells that are Tome Shelves (searched for books, tomes/shelf.js), and of the stone that is mossy low down near the water (and higher up). */
const TOME_SHARE = 0.22, MOSS_LOW = 0.4, MOSS_HIGH = 0.1;
/** Where the stone turns from mossy to plain: blocks over the ground floor. */
const MOSS_HEIGHT = 8;
/** The Places spot: the radius of the first gallery (just outside the well), and how far round from the desk. */
const PLACES_RADIUS = RW + 3, PLACES_ARC = 25;
/** The floor has a trim of polished stone at the inner edge of the gallery ring, and the dome and vaults a rib every RIB blocks. */
const RIB = 6;

/**
 * Command. The people of the Circulation Desk as spawn records (folk/site.js has the same shape): the Librarian at the post, two guards a few blocks off.
 *
 * @param {object} env - decorate.js env, with `spawns` @param {number} wx @param {number} y @param {number} wz - the Librarian's cell
 */
function growStaff(env, wx, y, wz) {
  const folk = {id: siteId(wx, y, wz), nook: ID_NAME}, [lx, lz] = CIRCULATION.librarian;
  env.spawns.push({kind: "gnome", x: wx, y, z: wz, folk, shop: "folk_librarian"}, ...CIRCULATION.guards.map(([gx, gz]) => ({kind: "gnome", x: wx + gx - lx, y, z: wz + gz - lz, folk, guard: true})));
}

/** The decoration plan of the biome, found by decorate hooks through `env.ctx.plans`. */
const planOf = env => env.library ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/**
 * Pure function. The block key a cell of the model is painted with. `c` is paint.js's cell: `r` a roll in [0, 1), `floor` whether air lies over it, `ceiling` whether air lies under it.
 *
 * @param {number} m - an M code @param {{r: number, floor: boolean, ceiling: boolean}} c @param {number} dx @param {number} ry @param {number} dz - offsets from the heart
 * @returns {string|null} a block key, null for a code the library does not paint
 * @example paintKey(M.SHELF, {r: 0.9, floor: false, ceiling: false}, 0, 0, 0) // "bookshelf"
 * @example paintKey(M.SHELF, {r: 0.1, floor: false, ceiling: false}, 0, 0, 0) // "tome_shelf"
 * @example paintKey(M.RAMP_SLAB, {r: 0.5, floor: true, ceiling: false}, 0, 0, 0) // "stone_brick_slab"
 * @example paintKey(M.OUT, {r: 0.5}, 0, 0, 0) // null
 */
export function paintKey(m, c, dx, ry, dz) {
  const wet = ry - G0 < MOSS_HEIGHT;
  switch (m) {
    case M.SHELF: return c.r < TOME_SHARE ? "tome_shelf" : "bookshelf";
    case M.FLOOR: return c.floor ? (Math.hypot(dx, dz) < RW + 1 && Math.hypot(dx, dz) >= RW ? "polished" : c.r < 0.12 ? "polished" : "oak_planks") : c.ceiling ? "oak_planks" : "stone_brick";
    case M.RAMP: return c.r < 0.1 ? "polished" : "stone_brick";
    case M.RAMP_SLAB: return "stone_brick_slab";
    case M.DOME: return dx % RIB === 0 || dz % RIB === 0 ? "polished" : "stone_brick";
    case M.WALL: return c.r < (wet ? MOSS_LOW : MOSS_HIGH) ? "mossy_brick" : "stone_brick";
    default: return null;
  }
}

export const SUNKEN_LIBRARY = {
  id: ID_NAME, name: "Sunken Library", layer: "flooded", danger: 2,
  place: bigPlace(GROUPS.mo_nook2.id, [125, 160], 60, [-110, -200], [-60, -460]),
  cave: 0.42, tunnel: 0.06,
  dry: true, // the water is the library's own (pool): the layer's table does not flood the galleries
  noOres: true,
  pool: {liquid: "water", top: G0 + WATER_DEPTH - 1},
  /**
   * Query (reads the lens table). The per-column plan: for each column that holds part of a library, the lens it belongs to (its heart, the middle of the lens) and the lens's middle height.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, mid: Int16Array, li: Uint8Array, lays: {cx: number, cz: number}[]}}
   */
  plan(ctx, D, code) {
    const col = ctx.bio, warp = warpFor(D.seed), index = new Map();
    const p = {owner: ID_NAME, mid: new Int16Array(AREA), li: new Uint8Array(AREA), lays: []};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
      const b = col.blob[i], [x, z] = columnPos(ctx, k);
      if (!index.has(b.h)) { const [ox, oz] = warpedOrigin(warp, b.x, b.z); index.set(b.h, p.lays.push({cx: Math.floor(ox), cz: Math.floor(oz)}) - 1); }
      const lay = p.lays[index.get(b.h)];
      if (!columnInModel(x - lay.cx, z - lay.cz)) return;
      p.mid[k] = col.mid[i]; p.li[k] = index.get(b.h);
    });
    return p;
  },
  /** Pure function. A new cave value: air where the model says air, rock where it says anything solid, the province's value outside the model. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k]) return v;
    const lay = plan.lays[plan.li[k]], m = modelCell(x - lay.cx, y - plan.mid[k], z - lay.cz);
    return m === M.OUT ? v : m === M.AIR ? FORCE_AIR : FORCE_ROCK;
  },
  /** Pure function. The wall block of an exposed rock cell: the model's own (see paintKey), else the layer's. */
  wall(c, code, wx, wz, seed, plan, k) {
    if (!plan?.mid[k]) return 0;
    const lay = plan.lays[plan.li[k]], dx = wx - lay.cx, dz = wz - lay.cz, key = paintKey(modelCell(dx, c.y - plan.mid[k], dz), c, dx, c.y - plan.mid[k], dz);
    return key ? ID[key] : 0;
  },
  /** Command. The props of the model in an air cell (see library_props.js), the Librarian at the Circulation Desk, and the Archivist's chest in the pit's water. */
  decorate(env, {x, y, z, wx, wz, c, ceil}) {
    if (c !== AIR && c !== WATER) return;
    const plan = planOf(env), k = (z + PAD) * SIDE + x + PAD, mid = plan.mid[k];
    if (!mid) return;
    const lay = plan.lays[plan.li[k]], dx = wx - lay.cx, dz = wz - lay.cz, ry = y - mid;
    if (c === WATER) { if (propAt(dx, ry, dz, false) === "hoard_chest") env.w[colIndex(x, y - env.wy0, z)] = ID.hoard_chest; return; }
    const key = propAt(dx, ry, dz, ceil);
    if (key) put(env, x, y, z, ID[key]);
    const [lx, lz] = CIRCULATION.librarian;
    if (dx === lx && dz === lz && ry === floorY(CIRCULATION.floor)) growStaff(env, wx, y, wz);
  },
  /**
   * Pure function. The column the Places search tries first: on the first gallery, PLACES_ARC degrees round from the Circulation Desk, so the desk (and the Librarian) is in view along the gallery.
   * The rings of the search (places.js) would land in the water of a nave or in the well, and a view across the well fails the arrival check (a drop ahead).
   *
   * @param {{blob: {x: number, z: number}, seed: number}} at
   * @returns {number[][]} [x, z] columns
   */
  probes({blob, seed}) {
    const [ox, oz] = warpedOrigin(warpFor(seed), blob.x, blob.z), a = (angleOf(...CIRCULATION.librarian) - PLACES_ARC) * Math.PI / 180;
    return [[Math.round(ox + PLACES_RADIUS * Math.cos(a)), Math.round(oz + PLACES_RADIUS * Math.sin(a))]];
  },
  /** Query. The Places spot stands on the first floor (the lowest dry one) of the library. */
  spot: (w, x, y, z, {blob}) => y - Math.round(blob.y) === floorY(1),
  /** Query. The Places spot looks at the Circulation Desk. */
  lookAt: ({blob, seed}) => { const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z); return {x: x + CIRCULATION.librarian[0], z: z + CIRCULATION.librarian[1]}; },
  boss: "drowned_archivist",
  fog: [0.020, 0.024, 0.026], // grey teal, still air
  bed: "library_hush",
  flicker: {amp: 0.05, hz: 2.3}, // lantern light
  spawns: [["dusk_stalker", 2], ["gloombat", 2], ["cavefin", 2, {water: true}], ["glowmoth", 3]],
  blurb: "A magic library like a wizard school's, sunk in the deep: a round hall under a dome with five floors of bookshelves round an open well, four long naves of books, and moving staircases that swing across the well and dock on the galleries by themselves. The lowest floor and a deep pit are under water. A librarian trades at the desk on the second floor, any bookshelf may hold a book you can take and read, and a drowned archivist keeps the vault in the pit.",
  inspect: [
    "A shelf of books, swollen with damp. Some of the spines are still gold.",
    "A stair that was not here a minute ago. It is not there now.",
    "Stone cut for readers. The floor is worn down the middle of every aisle.",
    "A lantern on a chain, lit by someone who is still here.",
  ],
};
