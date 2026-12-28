/**
 * Glass Hollows (owner msg 301: "make each one special"; it was "Obsidian Cave", a cave with black walls): a desert that was buried, and then fused into glass by one storm of lightning.
 * In the Basalt Deep. A hall with a shape (see glass_geom.js for every number):
 *
 *  - The rim: ordinary caves whose walls are fused sand, with tendrils of fulgurite (the glass tubes lightning leaves in sand) hanging from the roof, thick near the middle.
 *  - The hall: one huge cavern floored with frozen dunes, with a forest of tall tapered glass spires on it, some of them tinted (strike one: it rings a note).
 *  - The island: in the middle, a flat disc inside a stepped moat with three glass bridges. On it the Bolt (the lightning itself, a jagged column of glowing glass from floor to roof),
 *    five prism spires round it (a white ray runs from the Bolt to each, and each throws a rainbow of six beams), a glass harp of eight rods you can play, and a hoard chest with two guards.
 *
 * Shape class H (per-column plan, then compares per cell), like the Root Caverns. Every decoration is a pure function of the cell and the plan (decorate.js slab independence): the set pieces
 * are a list of cells (glass_geom.js setPiece) that each window filters for its own columns.
 */
import {ID} from "../../blocks.js";
import {CS} from "../../constants.js";
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {put, stackUp, inside} from "./nook_props.js";
import {lensMiddle, angleGap} from "./silk_geom.js";
import {ARENA, MOAT, TENDRIL, SPIRES, moatDepth, spireSolid, spiresNear, tendrilCells, setPiece, harpAngle, chestAngle, heartTurn} from "./glass_geom.js";
import {PRISM_COLORS} from "./glass_blocks.js";

/** The hall opens from CAVERN_FROM blocks inside the rim and is whole CAVERN_WHOLE blocks in. From share OPEN of it a column belongs to the hall (spires stand there). */
const CAVERN_FROM = 24, CAVERN_WHOLE = 58, OPEN = 0.4;
/** The wild hall (outside the arena): the floor lies FLOOR_DEPTH under the lens middle with dunes of DUNE_AMP, the roof reaches ROOF_MAX with lumps of ROOF_NOISE; dunes are DUNE_LONG blocks long and DUNE_WIDE apart. */
const FLOOR_DEPTH = 4, DUNE_AMP = 4.5, ROOF_MAX = 44, ROOF_NOISE = 3, DUNE_LONG = 38, DUNE_WIDE = 16, ROOF_SCALE = 26;
/** The roof rises as the hall opens to this power: over 1, so the funnel between the rim and the hall stays low for a while. */
const ROOF_RISE = 1.5;
/** Rock the shaper keeps over the roof and under the floor so the province's caves do not open into the hall. */
const ROOF_SEAL = 3, FLOOR_SEAL = 3;
/** A hall's set pieces (the list of glass_geom.js setPiece) are drawn by windows this far (blocks) from the heart: the arena, its ease and a chunk's half diagonal. */
const SET_REACH = ARENA.r + ARENA.ease + 12;
/** A spire is looked for in a column this far beyond its own radius: its tilt and a block of room. */
const SPIRE_SLACK = SPIRES.lean + 1;
/** Tendrils: chance per roof cell (higher near the heart, by TENDRIL_NEAR times at the middle, fading over TENDRIL_FADE blocks), and the share of floor cells that grow a fulgurite stake with its longest height. */
const TENDRIL_ODDS = 0.005, TENDRIL_NEAR = 4, TENDRIL_FADE = 24, STAKE_ODDS = 0.004, STAKE_HEIGHT = 3;
/** Chance per cell of the moat's floor of a lump of storm glass (a light on the bottom). */
const MOAT_GLOW = 0.01;
/** Walls: share of exposed floor cells that are fulgurite, and of other exposed cells that are fused sand and fulgurite (cumulative); the rest keep the layer's own rock. */
const FLOOR_FULGURITE = 0.06, WALL_SAND = 0.55, WALL_FULGURITE = 0.62;
/** Hash salts: the heart's turn, tendrils, stakes. */
const SALT = {tendril: 9822, stake: 9823};
/** The Places spot stands on the island between the prisms' ring and the moat: [nearest, farthest] blocks from the Bolt, and the angles (radians) it keeps from the harp and from the chest. */
const PROBE_RING = 19, PROBE_COUNT = 24;
const SPOT_RING = [17, 21], HARP_CLEAR = 0.6, CHEST_CLEAR = 0.35;

const ID_NAME = "glass_hollows";
/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.glassPlan ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;

/** Pure function. The id of a block named by key; throws for a key that is not registered, so a typo never paints air. @example blockId("fused_sand") === ID.fused_sand // true */
export function blockId(key) {
  if (ID[key] === undefined) throw new Error(`glass_hollows: no block ${key}`);
  return ID[key];
}

/**
 * Pure function. How open the hall is at a column (0 at the rim to 1 from CAVERN_WHOLE blocks in) and how much of the flat arena round the heart (1 inside ARENA.r, 0 from ARENA.r + ARENA.ease).
 *
 * @param {number} rim - blocks to the lens rim @param {number} heartDistance - blocks to the heart's middle
 * @returns {{cavern: number, arena: number}} 0..1 each
 * @example hallShares(0, 100).cavern // 0
 * @example hallShares(58, 100).cavern // 1
 * @example hallShares(58, 5).arena // 1
 * @example hallShares(58, 100).arena // 0
 */
export const hallShares = (rim, heartDistance) => ({cavern: smoothstep(CAVERN_FROM, CAVERN_WHOLE, rim), arena: 1 - smoothstep(ARENA.r, ARENA.r + ARENA.ease, heartDistance)});

/**
 * Pure function. The height of the dunes at a point from a noise value in [-1, 1]: long ridges, crest where the noise crosses zero.
 *
 * @param {number} noise
 * @returns {number} -1 in a trough .. 1 on a crest
 * @example duneRidge(0) // 1
 * @example duneRidge(0.5) // 0
 * @example duneRidge(-1) // -1
 */
export const duneRidge = noise => 1 - 2 * Math.abs(noise);

/**
 * Pure function. The floor and roof of the hall at a column (blocks over the lens middle) before the lens clips them: dunes and a lumpy roof that open as the hall opens, and the flat
 * island and moat of the arena. The moat is only cut where the hall is whole.
 *
 * @param {{cavern: number, arena: number}} share @param {number} dune - duneRidge @param {number} lumpRoof - noise in [-1, 1] @param {number} hd - blocks from the heart
 * @returns {{floor: number, roof: number}}
 * @example hallFloorRoof({cavern: 0, arena: 0}, 0, 0, 100) // {floor: 0, roof: 0}
 * @example hallFloorRoof({cavern: 1, arena: 0}, 1, 1, 100) // {floor: 1, roof: 47}
 * @example hallFloorRoof({cavern: 1, arena: 1}, 1, 1, 10) // {floor: -6, roof: 46}
 * @example hallFloorRoof({cavern: 1, arena: 1}, 1, 1, 33).floor // -14 (the middle of the moat)
 */
export function hallFloorRoof({cavern, arena}, dune, lumpRoof, hd) {
  const wild = {floor: -FLOOR_DEPTH * cavern + DUNE_AMP * dune * cavern, roof: ROOF_MAX * Math.pow(cavern, ROOF_RISE) + ROOF_NOISE * lumpRoof * cavern};
  return {floor: Math.round(lerp(wild.floor, ARENA.floor, arena)) - Math.round(moatDepth(hd) * cavern), roof: Math.round(lerp(wild.roof, ARENA.roof, arena))};
}

/** Pure function. The spire's glass: clear desert glass, or one of the eight prism glasses. @example spireBlock({tint: -1}) // "desert_glass" @example spireBlock({tint: 0}) // "prism_glass_red" */
export const spireBlock = sp => sp.tint < 0 ? "desert_glass" : `prism_glass_${PRISM_COLORS[sp.tint][0]}`;

export const GLASS_HOLLOWS = {
  id: ID_NAME, name: "Glass Hollows", layer: "basalt", danger: 2,
  place: {...bigPlace(GROUPS.mo_mid.id, [150, 240], 66, [-600, -800], [-400, -850], 0.9), first: true}, // first: the whole hall wins over any region that overlaps it (field.js): a set piece needs its whole shape
  cave: 0.34, tunnel: 0.1,
  dry: true, // the lightning dried everything: no standing lava in the hall
  ambient: 2.5, // fused sand takes light, but a hall this big is black past the first spire; the Bolt lights its own island
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the heart (the Bolt's column), the spires of the forest, and at each column the hall's floor and roof, the distance
   * to the heart, and the spire it stands in.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const col = ctx.bio, n = biomeNoise(D.seed, "glass"), rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("glass_hollows: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z), cx = Math.floor(middle.x), cz = Math.floor(middle.z);
    const heart = {...middle, cx, cz, mid: Math.round(blob.y), a0: heartTurn(D.seed, cx, cz)};
    const spires = spiresNear(D.seed, rect, heart, SPIRES.spec.radius[1] + SPIRE_SLACK);
    const p = {owner: ID_NAME, heart, spires, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), open: new Uint8Array(AREA), hd: new Float32Array(AREA), spireAt: new Int16Array(AREA).fill(-1)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), px = x + 0.5, pz = z + 0.5, hd = Math.hypot(px - heart.x, pz - heart.z), share = hallShares(col.rim[i], hd), room = spanRoom(col, i);
      const fr = hallFloorRoof(share, duneRidge(n.n2(x / DUNE_LONG, z / DUNE_WIDE)), n.n2(x / ROOF_SCALE + 50, z / ROOF_SCALE), hd);
      p.mid[k] = col.mid[i]; p.hd[k] = hd;
      p.roof[k] = Math.min(fr.roof, room.up - ROOF_SEAL - 1);
      p.floor[k] = Math.max(fr.floor, -room.down + FLOOR_SEAL + 1);
      if (share.cavern < OPEN) return;
      p.open[k] = 1;
      if (hd < ARENA.r + 3) return;
      let near = -1, best = Infinity;
      spires.forEach((sp, s) => { const d = Math.hypot(px - sp.x, pz - sp.z); if (d < sp.r + SPIRE_SLACK && d < best) { best = d; near = s; } });
      p.spireAt[k] = near;
    });
    return p;
  },
  /** Pure function. A new cave value: the hall is air from floor to roof; rock seals its floor and roof. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i], f = plan.floor[k], r = plan.roof[k];
    if (r <= f + 1) return v;
    if (rel >= f && rel <= r) return FORCE_AIR;
    return (rel < f && rel >= f - FLOOR_SEAL) || (rel > r && rel <= r + ROOF_SEAL) ? Math.min(v, FORCE_ROCK) : v;
  },
  /** Pure function. Wall block of an exposed cell: fused sand floors (a little fulgurite), and fused sand with fulgurite veins in the walls and roof; the rest is the layer's rock. */
  wall: c => c.floor ? (c.r < FLOOR_FULGURITE ? ID.fulgurite : ID.fused_sand) : c.r < WALL_SAND ? ID.fused_sand : c.r < WALL_FULGURITE ? ID.fulgurite : 0,
  inner: "fused_sand",
  /**
   * Command. Draws the set pieces of the hall (the Bolt, prisms, rays, beams, harp, chest and bridges) into the air cells of this window that belong to its columns, and reports the spawn points.
   * Every window reads the same cell list, so a piece is whole across chunk edges.
   */
  decorateColumn(env) {
    const plan = planOf(env);
    if (!plan || Math.hypot(env.x0 + CS / 2 - plan.heart.x, env.z0 + CS / 2 - plan.heart.z) > SET_REACH) return;
    const {heart} = plan;
    for (const [x, rel, z, key] of setPiece(env.seed, heart).cells) {
      const lx = x - env.x0, lz = z - env.z0;
      if (lx < 0 || lz < 0 || lx >= CS || lz >= CS) continue;
      const y = heart.mid + rel;
      if (key.startsWith("spawn:")) { if (y > env.wy0 && y < env.wy1 - 1 && env.code(lx, y, lz) === AIR) env.spawns.push({kind: key.slice("spawn:".length), x: x + 0.5, y, z: z + 0.5}); continue; }
      put(env, lx, y, lz, blockId(key));
    }
  },
  /** Command. The hall's cell rules: a spire's glass, tendrils of fulgurite from the roof, stakes of it on the floor, lumps of storm glass on the moat's floor. */
  decorate(env, cell) {
    if (cell.c !== AIR) return;
    const plan = planOf(env), k = columnK(cell.x, cell.z), mid = plan?.mid[k];
    if (!mid) return;
    const {x, y, z, wx, wz, floor, ceil, r} = cell, rel = y - mid, hd = plan.hd[k];
    const s = plan.spireAt[k];
    if (s >= 0 && spireSolid(plan.spires[s], wx + 0.5, wz + 0.5, rel)) { put(env, x, y, z, blockId(spireBlock(plan.spires[s]))); return; }
    if (ceil && inside(x, z, TENDRIL.stray + 1) && r < TENDRIL_ODDS * (1 + (TENDRIL_NEAR - 1) * Math.exp(-hd / TENDRIL_FADE))) {
      for (const [dx, dy, dz] of tendrilCells(hash3(env.seed + SALT.tendril, wx, y, wz))) put(env, x + dx, y + dy, z + dz, ID.fulgurite);
    } else if (floor && plan.open[k]) {
      if (r > 1 - STAKE_ODDS && inside(x, z, 1)) stackUp(env, x, y, z, ID.fulgurite, 1 + Math.floor(rand01(hash3(env.seed + SALT.stake, wx, y, wz)) * STAKE_HEIGHT), false);
      else if (r < MOAT_GLOW && moatDepth(hd) >= MOAT.depth - 1) put(env, x, y, z, ID.storm_glass);
    }
  },
  /** Query. The Places spot stands on the island between the prisms and the moat, in sight of the Bolt. */
  spot(w, x, y, z, {blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), dx = x + 0.5 - h.x, dz = z + 0.5 - h.z, d = Math.hypot(dx, dz), turn = {a0: heartTurn(seed, Math.floor(h.x), Math.floor(h.z))}, at = Math.atan2(dz, dx);
    return y === Math.round(blob.y) + ARENA.floor && d >= SPOT_RING[0] && d <= SPOT_RING[1] && angleGap(at, harpAngle(turn)) > HARP_CLEAR && angleGap(at, chestAngle(turn)) > CHEST_CLEAR; // not on the harp or the chest
  },
  /** Query. The columns the Places finder tries first: a ring on the island (the lens is big, so the probes of the finder would miss it). */
  probes({blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z);
    return Array.from({length: PROBE_COUNT}, (_, k) => [Math.round(h.x + Math.cos(k * 2 * Math.PI / PROBE_COUNT) * PROBE_RING), Math.round(h.z + Math.sin(k * 2 * Math.PI / PROBE_COUNT) * PROBE_RING)]);
  },
  /** Query. The Places spot looks at the Bolt. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  fog: [0.030, 0.026, 0.020], // a sand brown with a little violet from the Bolt
  bed: "glass_chimes",
  spawns: [["glass_skink", 4], ["glass_scorpion", 2]],
  blurb: "A desert that was buried and then fused into glass by one old storm of lightning. Tendrils of fulgurite hang from the roof like the bolts that made them, a forest of tall glass spires stands on frozen dunes, and in the middle three bridges cross a moat to an island with the Bolt itself, a glowing column of glass from floor to roof. Prisms round it split its light into rainbows, and a glass harp on the island rings when you play it. Glass creatures live here, and shatter.",
  inspect: [
    "Sand that melted and set in ripples, as if the dunes had been poured. It is warm to the touch.",
    "Fulgurite: the hollow glass tube lightning makes when it hits sand. It hangs in branches, the same shape as the bolt.",
    "A tall spire of glass, clear and thin at the top. Some of them hum when the air moves.",
    "A white ray goes into the prism, and a rainbow comes out the other side.",
    "A column of lightning, frozen at the moment it struck. It still gives light.",
  ],
};
