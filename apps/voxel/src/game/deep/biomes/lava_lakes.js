/**
 * Lava Lakes (owner msg 301: "so many lame underground areas that don't really feel special"; it was a cave with a lava pool in it, the same as the Magma Field). Now it is one vast dome of rock with a
 * still sea of lava under a flat roof, basalt islets in the sea, and a round island in the middle with a lighthouse on it (lake_layout.js). Obsidian rafts carry you across, one after another, from a landing
 * on the shore to the island (ferry.js); the Lava Skate (bestiary/underground/skate.js) skims the sea and comes for the rafts. At the top of the lighthouse a hoard chest waits.
 *
 * Cost class 3D inside the dome only (the layout is a 2D pattern per column, as the Magma Chamber's): the lens outside the dome keeps the province's caves with a lava pool in them, as before.
 * Every decoration is a pure function of the plan and the cell, so each slab draws its own part.
 */
import {ID} from "../../blocks.js";
import {hash3, rand01} from "../../noise.js";
import {CS, colIndex} from "../../constants.js";
import {AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, biomeNoise, columnPos, patchNoise, spanRoom} from "./kit.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {KIND, NO_LAVA, makeLake, layoutAt, towerCells, D} from "./lake_layout.js";

/** The rock kept over the dome's roof and under its bed so the province's caves do not open into it. */
const ROOF_SEAL = 4, BED_SEAL = 3;
/** A Places spot stands no higher than this over the shore's top (the dome's floor), so it is in the dome and not in the caves over it. */
const SPOT_HEAD = 3;
/** Height of the lava of a lens's caves outside the dome, relative to the lens middle (the old pool of this region). */
const OUTSIDE_TOP = -26;
/** The walls fall in patches of PATCH blocks (patchNoise, never a roll per cell): beside lava obsidian above BANK_OBSIDIAN, magma rock below BANK_MAGMA; a floor slagrock above FLOOR_SLAG; a roof or wall magma rock above GLOW. */
const PATCH = 9, BANK_OBSIDIAN = -0.1, BANK_MAGMA = -0.45, FLOOR_SLAG = 0.5, GLOW = 0.72;
/** Kinds of column whose top block is obsidian (a pad, the round island), and the islets' top (basalt with seams: a roll per cell is fine here, it is a speckle of single blocks). */
const OBSIDIAN_KINDS = new Set([KIND.dock, KIND.centre]);
/** The share of an islet's top cells that are magma rock, and the hash salt of that roll. */
const ISLE_MAGMA = 0.06, SALT_ISLE = 9701;

/** Pure function. The index of a column of the context that holds window cell (x, z). @example ctxK(0, 0) // SIDE + 1 */
const ctxK = (x, z) => (z + PAD) * SIDE + x + PAD;

/** Pure function of the noise. The lake lenses a column holds, ready for the layout: each distinct blob of the biome among the column's spans, its middle moved from warped space back to the world. */
function lensesOf(col, code, warp) {
  const seen = new Map();
  eachSpan(col, code, (k, i) => { const b = col.blob[i]; if (!seen.has(b.h)) { const [x, z] = warpedOrigin(warp, b.x, b.z); seen.set(b.h, makeLake({x, z, r: b.r, y: b.y, h: b.h})); } });
  return [...seen.values()];
}

/** Query. The Lava Lakes plan of a window's column context, or undefined. */
const lakePlan = env => env.lakePlan ??= env.ctx.plans.find(p => p?.owner === "lava_lakes");

export const LAVA_LAKES = {
  id: "lava_lakes", name: "Lava Lakes", layer: "basalt", danger: 3, keepLayer: true,
  place: bigPlace(GROUPS.mo_large.id, [160, 230], 150, [-700, -850], [-350, -850], 2), // a smaller lens than before (it was 250 to 640): the dome is at most 190 blocks round. Not `first`: the Magma Chamber and the small biomes keep their ground; where one of them cuts the sea, the lake has a bay of rock there
  cave: 0.24, tunnel: 0.1, // outside the dome: the province's caves
  pool: {liquid: "lava", top: (plan, k) => plan.kind[k] ? plan.top[k] : OUTSIDE_TOP},
  /**
   * Query (reads the seeded noise). The per-column plan: the layout of the lake (lake_layout.js) at every column cell that lies in a lens: kind, floor, roof, lava surface and sea bed, with the lens list
   * for the set pieces (docks, lighthouse).
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, Dd, code) {
    const n = biomeNoise(Dd.seed, "lakes"), col = ctx.bio, found = lensesOf(col, code, warpFor(Dd.seed));
    const p = {owner: "lava_lakes", lenses: found, mid: new Int16Array(AREA), kind: new Uint8Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), top: new Int16Array(AREA).fill(NO_LAVA), bed: new Int8Array(AREA), lo: new Int16Array(AREA), hi: new Int16Array(AREA)}; // lo, hi: the span of the biome in the column (another biome may hold the rest of the dome: nothing is drawn there)
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
      const [x, z] = columnPos(ctx, k), lens = found.find(l => l.h === col.blob[i].h), cell = lens && layoutAt(lens, n, x, z);
      if (!cell) return;
      const room = spanRoom(col, i), bed = Math.max(cell.bed, BED_SEAL - room.down);
      p.lo[k] = col.lo[i]; p.hi[k] = col.hi[i]; p.mid[k] = col.mid[i]; p.kind[k] = cell.kind; p.bed[k] = bed; p.floor[k] = Math.max(cell.floor, bed); p.roof[k] = Math.min(cell.roof, room.up - ROOF_SEAL - 1); p.top[k] = cell.top;
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, the ground solid down to the sea bed, rock sealing the roof and the bed. Elsewhere the province's value. */
  shaper(v, x, y, z, w, col, i, Dd, plan, k) {
    if (!plan.kind[k] || col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k], bed = plan.bed[k];
    if (rel >= floor) return rel <= roof ? FORCE_AIR : rel <= roof + ROOF_SEAL ? Math.min(v, FORCE_ROCK) : v;
    if (rel >= bed) return Math.min(v, FORCE_ROCK);
    return rel >= bed - BED_SEAL ? Math.min(v, FORCE_ROCK) : v;
  },
  /**
   * Pure function. Wall block of an exposed cell (paint.js), in patches: obsidian and glowing magma rock where the lava touches the rock, slagrock patches on the floor, a few glowing seams in the roof and walls.
   *
   * @example [ID.obsidian, ID.magmarock, 0].includes(LAVA_LAKES.wall({lavaNear: true, y: 0}, 3, 5, 5, 1)) // true
   * @example LAVA_LAKES.wall({lavaNear: false, floor: false, ceiling: false, y: 0}, 3, 5, 5, 1) // 0 or a glowing seam
   */
  wall(c, code, wx, wz, seed) {
    const n = patchNoise(seed, "lakes", wx, c.y, wz, PATCH);
    if (c.lavaNear) return n > BANK_OBSIDIAN ? ID.obsidian : n > BANK_MAGMA ? ID.magmarock : 0;
    if (c.floor) return n > FLOOR_SLAG ? ID.slagrock : 0;
    return n > GLOW ? ID.magmarock : 0;
  },
  /**
   * Command. The set pieces and the skin of the lake, from the plan: obsidian on the pads and the round island, basalt with a few seams on the islets, a post and a lantern at each pad's rim, and the
   * lighthouse. Every write is a function of the cell, so each slab draws its own part.
   */
  decorateColumn(env) {
    const plan = lakePlan(env);
    if (!plan) return;
    const {w, wy0, wy1, x0, z0, seed} = env, set = (x, y, z, id) => { if (x >= 0 && z >= 0 && x < CS && z < CS && y > wy0 && y < wy1 - 1 && y >= plan.lo[ctxK(x, z)] && y <= plan.hi[ctxK(x, z)]) w[colIndex(x, y - wy0, z)] = id; };
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const k = ctxK(x, z), kind = plan.kind[k];
      if (!kind) continue;
      const mid = plan.mid[k], top = mid + plan.floor[k] - 1;
      if (OBSIDIAN_KINDS.has(kind)) for (let y = top; y >= mid + plan.bed[k]; y--) set(x, y, z, ID.obsidian); // a pad or the island is obsidian down to the sea bed
      else if (kind === KIND.isle) set(x, top, z, rand01(hash3(seed + SALT_ISLE, x0 + x, 0, z0 + z)) < ISLE_MAGMA ? ID.magmarock : ID.basalt);
    }
    for (const lens of plan.lenses) {
      for (const d of lens.docks) if (d.pad) { // a post with a lantern on the pad's outer rim, away from the middle of the lake
        const out = Math.atan2(d.z - lens.z, d.x - lens.x), px = Math.round(d.x + Math.cos(out) * (d.pad - 1)) - x0, pz = Math.round(d.z + Math.sin(out) * (d.pad - 1)) - z0;
        set(px, lens.mid + D.dockFloor, pz, ID.fence); set(px, lens.mid + D.dockFloor + 1, pz, ID.lantern);
      }
      for (const [tx, ty, tz, id] of towerCells(lens)) set(tx - x0, lens.mid + ty, tz - z0, id);
    }
  },
  fog: [0.034, 0.013, 0.006],
  flicker: {amp: 0.04, hz: 0.7}, // the sea breathing
  heat: 0.8,
  spawns: [["lava_skate", 3, {lava: true}], ["fire_minnow", 2, {lava: true}]],
  bed: "lava_lap",
  /** Query. The columns Places tries first: the landing on the shore (the first dock of the lens, back toward the shore). */
  probes: ({blob, seed}) => { const lens = lakeOf(blob, seed), d = lens.docks[0]; return [[Math.round(d.x), Math.round(d.z)], [Math.round(d.x + (d.x - lens.x) * 0.1), Math.round(d.z + (d.z - lens.z) * 0.1)]]; },
  /** Query. What a visitor looks at on arrival: the lighthouse. */
  lookAt: ({blob, seed}) => { const lens = lakeOf(blob, seed); return {x: lens.x, z: lens.z}; },
  /** Query (generates blocks). A spot is good when it stands in the dome (on the landing, not in the province's caves over it: the lens is much taller than the dome) and the lens has its lighthouse (its hoard chest on the lamp room floor): another lens may have taken the ground. */
  spot: (w, x, y, z, {blob, seed}) => { const lens = lakeOf(blob, seed), chest = towerCells(lens).find(c => c[3] === ID.hoard_chest); return y <= lens.mid + D.shoreTop + SPOT_HEAD && w.getBlock(chest[0], lens.mid + chest[1], chest[2]) === ID.hoard_chest; },
  blurb: "A dome as wide as a town with a still sea of lava under a flat roof. Basalt islets dot the sea, and a lighthouse stands on an island in the middle. Obsidian rafts carry you across, one dock to the next, and something flat skims the lava after them.",
  inspect: [
    "Lava, flat as a table and slow. The shore is warm through your boots.",
    "A raft of obsidian, tied up at a pad. It leaves when the clock says so.",
    "The lighthouse. Its lamp room glows, and nobody has lit it for a long time.",
    "Something flat and dark slid under the surface beside the raft.",
  ],
};

/** Query (reads the warp noise). The lens of a blob as makeLake wants it (its middle moved from warped space back to the world). */
function lakeOf(blob, seed) {
  const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z);
  return makeLake({x, z, r: blob.r, y: blob.y, h: blob.h});
}
