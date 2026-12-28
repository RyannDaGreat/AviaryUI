/**
 * Buried Halls (owner msg 301: the underground areas "don't really feel special"): a lost city under the rock. Not a scatter of bricks over a cave: ONE
 * designed place, drawn once in its own frame (halls_layout.js) and turned by the lens, so a player who finds it finds the same city every time, in a different
 * direction. From the approach canyon: a forecourt with two stone colossi bearing fires, the great gate, an avenue of lamps, streets of houses (some lit, some
 * ruined, a few with something in them), a plaza with a fire, the Great Hall with its colonnade, the Throne Hall (the Hollow King, enemies/halls.js, warded by
 * four fires), the Forge Hall (a lava trough and a bridge, imps), and the Vault: a door that wants the king's key, then plates under dart walls, a pit crossed on
 * crumbling tiles, swinging blades, and a plinth between two boulder gates (the trap kit of dungeons/).
 *
 * HOW (shape class H, like Column Hall): `plan` turns each column of the lens into the city's frame (u, v) and asks cityColumn (halls_layout.js) what stands
 * there; the answer is stored in typed arrays (a column is a few small integers). The shaper reads them (a cell is air or rock by its height over the floor), the
 * wall painter paints the exposed cells (materials by number), and decorate stands the props and reports the spawns. All of it is a pure function of the
 * seed and the position (decorate.js slab independence): the city's middle is the lens's own middle, its hash and turn come from there.
 *
 * COST: nothing is added to a plain cave. Only a column under this biome's span builds a plan (324 cells, once, cached with the column context), the shaper
 * is a few array reads, the painter a switch, and decorate returns at once for any column the city does not own.
 */
import {ID} from "../../blocks.js";
import {hash3, rand01} from "../../noise.js";
import {eachSpan} from "./field.js";
import {AREA, FORCE_AIR, FORCE_ROCK, GROUPS, PAD, SIDE, bigPlace, columnPos} from "./kit.js";
import {put} from "./nook_props.js";
import {FULL, cityColumn, cityOf, newColumn} from "./halls_layout.js";
import {PROPS, SPAWN_KINDS, SP, blockOf, fromFrame, matBlock, specialKey, toFrame} from "./halls_kit.js";

/** Hash salt of the city (its turn and its lots). */
const SALT_CITY = 9431;
/** The city's floor lies this many blocks under the lens middle; it is raised to keep FLOOR_SEAL blocks of rock under it where the lens is thin. */
const FLOOR_REL = -14, FLOOR_SEAL = 3;
/** Rock kept over the cavern roof (the lens top), so the province's caves do not open into the city from above. */
const ROOF_SEAL = 3;
/** The least height (blocks) from the floor to the roof for a column of the city to exist: the Great Hall is 27 high. Thinner (the rim of the lens), and the column is left to the natural cave. */
const MIN_HEAD = 30;
/** The city's design frame is drawn with its middle (the plaza avenue) at v = -V_SHIFT from the lens middle, so the long design (gate to throne, 195 blocks) is centred in the lens. */
const V_SHIFT = 27;
/** Spawn points: blocks within which a creature wakes, and how far (blocks) in height the player may be from it. */
const SPAWN_RADIUS = 28, SPAWN_REACH_Y = 12, KING_RADIUS = 34;

/**
 * Pure function. The hash of a city: from the lens middle (rounded to a block), so every chunk column of the lens agrees.
 *
 * @param {number} seed @param {number} cx @param {number} cz - lens middle
 * @returns {number} 32 bit hash
 * @example cityHash(1, 100, 200) === cityHash(1, 100, 200) // true
 */
export const cityHash = (seed, cx, cz) => hash3(seed + SALT_CITY, cx, 0, cz);

/** Pure function. The quarter turns (0..3) of the city of a hash. @example cityTurn(cityHash(1, 100, 200)) // 0 .. 3 */
export const cityTurn = h => Math.floor(rand01(hash3(h, 0, 0, 5)) * 4);

/**
 * Pure function. A world position in the city's design frame: u across the avenue, v along it (gate at -68..-65, plaza at -10..21, throne at 50..69).
 *
 * @param {number} rot - cityTurn @param {number} dx @param {number} dz - from the lens middle
 * @returns {number[]} [u, v]
 * @example designFrame(0, 3, 5) // [3, -22] (the lens middle is a crossing of the avenue, 27 blocks in front of the plaza's edge)
 * @example designFrame(2, 3, 5) // [-3, -32]
 */
export const designFrame = (rot, dx, dz) => { const [u, v] = toFrame(rot, dx, dz); return [u, v - V_SHIFT]; };

/**
 * Pure function. The world column (x, z) of a point of the city's design frame: the inverse of designFrame for a city whose lens middle is (cx, cz).
 *
 * @param {number} cx @param {number} cz - lens middle (rounded) @param {number} rot - cityTurn @param {number} u @param {number} v
 * @returns {number[]} [x, z]
 * @example designPoint(100, 200, 0, 3, -27) // [103, 200] (the lens middle is design (0, -27))
 * @example designPoint(100, 200, 1, 0, -66) // [139, 200] (the gate of a city turned a quarter lies 39 blocks toward +x)
 */
export const designPoint = (cx, cz, rot, u, v) => { const [dx, dz] = fromFrame(rot, u, v + V_SHIFT); return [cx + dx, cz + dz]; };

/** Pure function. A fresh plan: one typed array per number a column holds (halls_layout.js), indexed by the column context cell. */
const newPlan = () => ({
  owner: "buried_halls", on: new Uint8Array(AREA), mid: new Int16Array(AREA), fl: new Int8Array(AREA), rf: new Int8Array(AREA),
  top: new Uint8Array(AREA), air: new Uint8Array(AREA), rise: new Uint8Array(AREA), dig: new Uint8Array(AREA), lid: new Uint8Array(AREA), lava: new Uint8Array(AREA),
  gm: new Uint8Array(AREA), wm: new Uint8Array(AREA), rm: new Uint8Array(AREA), sid: new Uint16Array(AREA), sq: new Int8Array(AREA), sn: new Uint8Array(AREA),
  prop: new Uint8Array(AREA), ph: new Int8Array(AREA), sp: new Uint8Array(AREA),
});

/** Command (writes p). Copies a layout column o into the plan at k, clipped to the room the lens gives (floor, roof, dig depth). */
function store(p, k, o, mid, fl, rf, rot) {
  p.on[k] = 1; p.mid[k] = mid; p.fl[k] = fl; p.rf[k] = rf;
  p.top[k] = o.top === FULL ? FULL : Math.min(o.top, rf); p.air[k] = Math.min(o.air, rf); p.rise[k] = Math.min(o.rise, rf);
  p.dig[k] = o.dig; p.lid[k] = o.lid; p.lava[k] = o.lava;
  p.gm[k] = o.gm; p.wm[k] = o.wm; p.rm[k] = o.rm;
  p.sid[k] = o.sn ? blockOf(specialKey(o.sb, o.fac, rot)) : 0; p.sq[k] = o.sq; p.sn[k] = o.sn;
  p.prop[k] = o.prop; p.ph[k] = o.ph; p.sp[k] = o.sp;
}

/** Query (reads the plans of the column context). The Buried Halls plan of a decorate environment, cached on it, or false when no span of the biome reaches the column. */
const planOf = env => env.hallPlan ?? (env.hallPlan = env.ctx.plans.find(p => p?.owner === "buried_halls") || false);

export const BURIED_HALLS = {
  id: "buried_halls", name: "Buried Halls", layer: "flooded", danger: 3,
  // The lens: radius 160 to 170 (the design is 195 blocks long and the warp moves the rim by 36; 171 is the field's own limit for this group), a dome 64 over its middle
  // and 38 under it, so the floor (14 under the middle) has rock below it and the hall (27 high) air above. Weight 1 and the group are unchanged: no other nook moves.
  place: {...bigPlace(GROUPS.mo_nook.id, [160, 170], 64, [-140, -480], [-30, -640]), down: 0.6, first: true},
  floors: true, dry: true, noOres: true, cave: 0.3, tunnel: 0.06,
  /**
   * Query (reads the seeded hash). The per-column plan: for each column of the lens, what the city has there (halls_layout.js cityColumn), with the floor and the roof of this lens.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {object} the plan (newPlan)
   */
  plan(ctx, D, code) {
    const col = ctx.bio, p = newPlan(), o = newColumn(), cities = new Map();
    eachSpan(col, code, (k, i) => {
      if (p.on[k]) return;
      const mid = col.mid[i], fl = Math.max(FLOOR_REL, col.lo[i] + FLOOR_SEAL + 1 - mid), rf = col.hi[i] - ROOF_SEAL - (mid + fl);
      if (rf < MIN_HEAD) return;
      const cx = Math.round(col.cx[i]), cz = Math.round(col.cz[i]), key = `${cx},${cz}`;
      let city = cities.get(key);
      if (!city) { const h = cityHash(D.seed, cx, cz); city = {L: cityOf(h), rot: cityTurn(h)}; cities.set(key, city); }
      const [x, z] = columnPos(ctx, k), [u, v] = designFrame(city.rot, x - cx, z - cz);
      cityColumn(u, v, city.L, o);
      if (!o.on) return;
      o.dig = Math.max(0, Math.min(o.dig, mid + fl - col.lo[i] - FLOOR_SEAL));
      if (!o.dig) { o.lid = 0; o.lava = 0; }
      store(p, k, o, mid, fl, rf, city.rot);
    });
    return p;
  },
  /**
   * Pure function. The cave value of a cell: rock under the floor and over the roof, rock in the city's walls and floors, air in its rooms and streets, up to the roof.
   * Where the plan is empty, the province's value.
   */
  shaper(v, x, y, z, w, col, i, D, p, k) {
    if (!p.on[k] || col.mid[i] !== p.mid[k]) return v;
    const q = y - p.mid[k] - p.fl[k];
    if (q < 0) {
      const dig = p.dig[k];
      if (q >= -dig) return p.lid[k] && q === -1 ? FORCE_ROCK : FORCE_AIR;
      return q >= -dig - FLOOR_SEAL ? FORCE_ROCK : v;
    }
    const rf = p.rf[k];
    if (q > rf) return q <= rf + ROOF_SEAL ? FORCE_ROCK : v;
    return q < p.rise[k] || (q >= p.air[k] && q < p.top[k]) ? FORCE_ROCK : FORCE_AIR;
  },
  /**
   * Pure function. The block of an exposed solid cell (paint.js): a special (a trap, a lamp, a door) where the column has one, the ground material under the floor
   * and on raised floors, the top material on a roof or a wall top, else the wall material. 0 (the layer's rock) outside the city and over its roof.
   */
  wall(c, code, wx, wz, seed, p, k) {
    if (!p?.on[k]) return 0;
    const q = c.y - p.mid[k] - p.fl[k];
    if (q > p.rf[k]) return 0;
    if (p.sn[k] && q >= p.sq[k] && q < p.sq[k] + p.sn[k]) return p.sid[k];
    if (q < 0 || (c.floor && p.rise[k] > 0 && q === p.rise[k] - 1)) return matBlock(p.gm[k], c.r, q, wx, wz);
    return matBlock(c.floor && p.top[k] !== FULL && q === p.top[k] - 1 ? p.rm[k] : p.wm[k], c.r, q, wx, wz);
  },
  /**
   * Command. Stands the props of the city in the air cells of a column (blocks written into the window), fills its lava, and reports its spawn points.
   * A pure function of the cell and the plan, so a slab holds the same either way.
   */
  decorate(env, {x, y, z, wx, wz}) {
    const p = planOf(env);
    if (!p) return;
    const k = (z + PAD) * SIDE + (x + PAD);
    if (!p.on[k]) return;
    const q = y - p.mid[k] - p.fl[k], pr = p.prop[k];
    if (p.lava[k] && q >= -p.dig[k] && q < -p.dig[k] + p.lava[k]) { put(env, x, y, z, ID.lava_8); return; }
    if (pr) for (const [dy, key] of PROPS[pr]) if (q === p.ph[k] + dy) put(env, x, y, z, ID[key]);
    const sp = p.sp[k];
    if (sp && q === p.ph[k]) env.spawns.push({kind: SPAWN_KINDS[sp], x: wx, y, z: wz, radius: sp === SP.KING ? KING_RADIUS : SPAWN_RADIUS, reachY: SPAWN_REACH_Y});
  },
  /** Query. The standing spot of the Places menu wants the avenue (keep tile) under the feet: the middle of the lens is its crossing with the first street. */
  spot: (w, x, y, z) => w.getBlock(x, y - 1, z) === ID.keep_tile,
  fog: [0.024, 0.020, 0.016], // dusty amber: the lamps' haze
  flicker: {amp: 0.04, hz: 1.3}, // the braziers
  bed: "hall_toll",
  spawns: [["hollowarmor", 3], ["cellghost", 2], ["wickimp", 1], ["gloombat", 1], ["gloam_slug", 1]],
  blurb: "A lost city under the rock. A gate between two stone giants with fires on their heads, an avenue of lamps, streets of houses, a hall of pillars, a throne, a forge and a locked vault. Someone still keeps the lamps lit.",
  inspect: [
    "Cut stone, tight joints. Whoever built this city meant it to last.",
    "A lamp post, the lantern still burning. Someone keeps these.",
    "A plate set in the floor. The wall beside it has small square holes.",
  ],
};
