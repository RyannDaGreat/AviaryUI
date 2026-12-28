/**
 * Magma Cave (id magma_field; owner msg 301: "so many lame underground areas that don't really feel special"; it was the province's caves with orange speckles, the same as the Lava Lakes were). Now it is one
 * low, flat room as wide as a town under a cracked roof: a black plain with a net of glowing fissures in it, and across it the Great Rift, a canyon twelve blocks deep with a sea of lava at the bottom
 * (rift_layout.js). Three bridges of Lava Crust cross the Rift, and give way a second after you step on them. The ground erupts: on the rim of a fissure a seep smokes and rumbles, then throws a fountain of
 * lava that rains down on everything round it (vents.js FISSURES). The Crust Crawler (bestiary/underground/crawler.js) lies on the plain as a slab of crust and charges when you pass.
 *
 * Cost class 3D inside the dome only (a per-column plan, as the Lava Lakes); the lens outside the dome keeps the province's caves. Every decoration is a pure function of the plan and the cell.
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, biomeNoise, columnPos, patchNoise, spanRoom} from "./kit.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {lensesOf} from "./lens_kit.js";
import {KIND, NO_LAVA, D, makeField, layoutAt, sitesIn, crackValue} from "./rift_layout.js";

/** The rock kept over the dome's roof and under its bed so the province's caves do not open into it. */
const ROOF_SEAL = 4, BED_SEAL = 3;
/** The walls fall in patches of PATCH blocks (patchNoise, never a roll per cell). Beside lava: magma rock above LAVA_GLOW, else obsidian; a floor on the rim of a fissure: magma rock above RIM_GLOW; slagrock on a plain floor above FLOOR_SLAG; a roof or wall seam above SEAM. */
const PATCH = 9, LAVA_GLOW = -0.35, RIM_GLOW = -0.1, FLOOR_SLAG = 0.45, SEAM = 0.75;
/** The bridge deck: Lava Crust one block under the plain's first air cell, level with the plain's top. */
const DECK_Y = -1;
/** A Places spot stands within this many blocks of the plain's first air cell (the lens is much taller than the room: the rest is the province's caves). */
const SPOT_HEAD = 3;

/** Pure function. The index of a column of the context that holds window cell (x, z). @example ctxK(0, 0) // SIDE + 1 */
const ctxK = (x, z) => (z + PAD) * SIDE + x + PAD;

/** Query. The Magma Cave plan of a window's column context, or undefined. */
const fieldPlan = env => env.fieldPlan ??= env.ctx.plans.find(p => p?.owner === "magma_field");

/** Query (reads the warp noise). The field of a blob as makeField wants it (its middle moved from warped space back to the world). */
function fieldOf(blob, seed) {
  const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z);
  return makeField({x, z, r: blob.r, y: blob.y, h: blob.h});
}

export const MAGMA_FIELD = {
  id: "magma_field", name: "Magma Cave", layer: "basalt", danger: 3, keepLayer: true,
  place: bigPlace(GROUPS.mo_large.id, [250, 640], 190, [-700, -850], [-380, -850], 2), // the lens is as before (the placement of the old region); the room is the dome inside it
  cave: 0.3, tunnel: 0.12, // outside the dome: the province's caves
  pool: {liquid: "lava", top: (plan, k) => plan.kind[k] ? plan.top[k] : NO_LAVA},
  /**
   * Query (reads the seeded noise). The per-column plan: the layout of the room (rift_layout.js) at every column cell that lies in a lens: kind, floor, roof, lava surface and bed, with the lens list for
   * the set pieces (the bridges).
   *
   * @param {object} ctx - column context @param {{seed: number}} Dd @param {number} code - this biome's code
   */
  plan(ctx, Dd, code) {
    const n = biomeNoise(Dd.seed, D.noise), col = ctx.bio, found = lensesOf(col, code, Dd.seed).map(l => makeField(l));
    const p = {owner: "magma_field", lenses: found, mid: new Int16Array(AREA), kind: new Uint8Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), top: new Int16Array(AREA).fill(NO_LAVA), bed: new Int8Array(AREA), lo: new Int16Array(AREA), hi: new Int16Array(AREA)}; // lo, hi: the span of the biome in the column (another biome may hold the rest of the room: nothing is drawn there)
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
      const [x, z] = columnPos(ctx, k), lens = found.find(l => l.h === col.blob[i].h), cell = lens && layoutAt(lens, n, x, z);
      if (!cell) return;
      const room = spanRoom(col, i), bed = Math.max(cell.bed, BED_SEAL - room.down);
      p.lo[k] = col.lo[i]; p.hi[k] = col.hi[i]; p.mid[k] = col.mid[i]; p.kind[k] = cell.kind; p.bed[k] = bed; p.floor[k] = Math.max(cell.floor, bed); p.roof[k] = Math.min(cell.roof, room.up - ROOF_SEAL - 1); p.top[k] = cell.top;
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, the ground solid down to the bed, rock sealing the roof and the bed. Elsewhere the province's value. */
  shaper(v, x, y, z, w, col, i, Dd, plan, k) {
    if (!plan.kind[k] || col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k], bed = plan.bed[k];
    if (rel >= floor) return rel <= roof ? FORCE_AIR : rel <= roof + ROOF_SEAL ? Math.min(v, FORCE_ROCK) : v;
    if (rel >= bed) return Math.min(v, FORCE_ROCK);
    return rel >= bed - BED_SEAL ? Math.min(v, FORCE_ROCK) : v;
  },
  /**
   * Pure function of the seed and the cell. Wall block of an exposed cell (paint.js), in patches: magma rock and obsidian where lava touches the rock, glowing magma rock on the floor beside a fissure, slagrock
   * patches on the plain, a few glowing seams in the roof and walls.
   *
   * @example [ID.obsidian, ID.magmarock].includes(MAGMA_FIELD.wall({lavaNear: true, y: 0}, 3, 5, 5, 1)) // true
   * @example [0, ID.magmarock].includes(MAGMA_FIELD.wall({lavaNear: false, floor: false, ceiling: false, y: 0}, 3, 5, 5, 1)) // true: a seam or bare basalt
   */
  wall(c, code, wx, wz, seed) {
    const n = patchNoise(seed, "magma_field", wx, c.y, wz, PATCH);
    if (c.lavaNear) return n > LAVA_GLOW ? ID.magmarock : ID.obsidian;
    if (c.floor) return crackValue(biomeNoise(seed, D.noise), wx, wz) < D.rimHalf ? (n > RIM_GLOW ? ID.magmarock : ID.slagrock) : n > FLOOR_SLAG ? ID.slagrock : 0;
    return n > SEAM ? ID.magmarock : 0;
  },
  /**
   * Command. The vents on the rims of the fissures (one ember vent block in the plain's top, on the spot siteOf found) and the Lava Crust bridges across the Rift. Every write is a function of the cell, so
   * each slab draws its own part.
   */
  decorateColumn(env) {
    const plan = fieldPlan(env);
    if (!plan) return;
    const {w, wy0, wy1, x0, z0, seed} = env, n = biomeNoise(seed, D.noise);
    const set = (x, y, z, id) => { if (x >= 0 && z >= 0 && x < CS && z < CS && y > wy0 && y < wy1 - 1 && y >= plan.lo[ctxK(x, z)] && y <= plan.hi[ctxK(x, z)]) w[colIndex(x, y - wy0, z)] = id; };
    for (const s of sitesIn(seed, n, x0, z0, x0 + CS - 1, z0 + CS - 1)) {
      const k = ctxK(s.x - x0, s.z - z0), kind = plan.kind[k];
      if (kind === KIND.plain || kind === KIND.rim) set(s.x - x0, plan.mid[k] + plan.floor[k] - 1, s.z - z0, ID.ember_vent);
    }
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const k = ctxK(x, z);
      if (plan.kind[k] === KIND.bridge) set(x, plan.mid[k] + DECK_Y, z, ID.lava_crust);
    }
  },
  fog: [0.050, 0.016, 0.006], // a deep red haze
  flicker: {amp: 0.05, hz: 1.1}, // the light of the Rift
  heat: 0.7,
  spawns: [["crust_crawler", 4], ["fire_minnow", 1, {lava: true}]],
  bed: "magma_tick",
  /** Query. The columns Places tries first: the plain on both sides of the Rift's middle. */
  probes: ({blob, seed}) => {
    const f = fieldOf(blob, seed), [px, pz] = f.line[f.line.length >> 1], [qx, qz] = f.line[(f.line.length >> 1) + 1], len = Math.hypot(qx - px, qz - pz), sx = -(qz - pz) / len, sz = (qx - px) / len;
    return [-1, 1].flatMap(side => [D.riftHalf + 6, D.riftHalf + 12].map(d => [Math.round(px + sx * side * d), Math.round(pz + sz * side * d)]));
  },
  /** Query. What a visitor looks at on arrival: the middle of the Rift. */
  lookAt: ({blob, seed}) => { const f = fieldOf(blob, seed), [x, z] = f.line[f.line.length >> 1]; return {x, z}; },
  /** Query (generates blocks). A spot is good when it stands on the plain (not in the province's caves over the room: the lens is much taller than the room) and the lens has its Rift: lava at the bottom of the canyon at the middle of its line (another lens may have taken the ground). */
  spot: (w, x, y, z, {blob, seed}) => { const f = fieldOf(blob, seed), [rx, rz] = f.line[f.line.length >> 1]; return Math.abs(y - f.mid) <= SPOT_HEAD && w.getBlock(Math.round(rx), f.mid + D.riftTop, Math.round(rz)) === ID.lava_8; },
  blurb: "A flat black plain under a low roof, cracked all over and glowing in the cracks, with a canyon of lava across the middle. The ground smokes before it erupts.",
  inspect: [
    "The floor is warm and cracked, and the cracks glow orange.",
    "A seep in the rock, smoking. When it rumbles, step away.",
    "The Rift. Lava, twelve blocks down, lights the whole roof.",
    "A bridge of crust. It holds for a second after you step on it.",
  ],
};
