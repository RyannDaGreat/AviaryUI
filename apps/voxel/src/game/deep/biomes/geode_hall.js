/**
 * Crystal Geode Hall (owner msg 301: "so many lame underground areas that don't really feel special"): the inside of a giant geode. You walk in a hollow crystal sphere 200 blocks wide.
 *
 *  - The hall: a dome 96 blocks high over a bowl floor, lined with banded agate and glowing druse in six colour zones. Three tunnels lead in through the rock (geode_geom.js).
 *  - The spears: enormous crystal spears, up to 74 blocks, stand on the floor and hang from the roof, leaning, in the zone's colour; small ones crowd round their feet.
 *  - The heart: on a dais in the middle a crystal tree (heart crystal trunk, six branches, one colour each) holds a prism crown. A white shaft falls on the crown from a crack in the roof
 *    and the crown throws it out in six coloured beams.
 *  - The resonance (geode_ring.js): every Great Crystal rings a note when it is struck, the heart hums, and a vault on the dais is sealed until the heart's song is played back on the crystals.
 *
 * Shape class H (per-column plan, then compares per cell), like the Silk Warren. Every decoration is a pure function of the cell and the lens (decorate.js slab independence): spears, tree,
 * beams and vault are all drawn from the lens by box, so each slab of the world draws its own part.
 */
import {ID} from "../../blocks.js";
import {CS} from "../../constants.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {AIR, AREA, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";
import {maybeLair} from "./nooks.js";
import {HUES, D as G, makeLens, distance, columnAir, spearsNear, spearHas, spearBox, treeParts, partHas, partBox, beamCells, vaultAt, vaultCells, daisAbs, hueZone} from "./geode_geom.js";

const ID_NAME = "crystal_geode_hall";
/** Rock the shaper keeps over the roof and under the floor so the province's caves do not open into the hall, and the blocks at the lens's top and bottom where the layer's water table is not yet lowered
 * (BIOME_EDGE of index.js: a cell nearer than that to the lens edge keeps part of the layer's water, so the hall stays that far inside the lens). */
const ROOF_SEAL = 3, FLOOR_SEAL = 3, EDGE = 10;
/** The scale (blocks) of the noise that zones the hall in colours, and the offset that keeps it apart from the floor's noise. */
const ZONE_SCALE = 60, ZONE_OFFSET = 40;
/** The lining of the walls: the size of a druse patch (blocks), the noise value over which a patch grows, the share of a patch's cells that are crystal on a wall and on the floor, and the thickness of an agate band. */
const DRUSE_SCALE = 7, DRUSE_OVER = 0.3, DRUSE_WALL = 0.6, DRUSE_FLOOR = 0.25, BAND = 3;
/** A lair (hoard chest in a ring of bones, the keeper near it) on the floor: one cell in this many. The hall has a vault of its own, so these are rare. */
const LAIR_ONE_IN = 60000;
/** The Places spot stands this far from the heart: [nearest, farthest] blocks (outside the dais, with the whole tree in view). */
const SPOT_RING = [G.daisR + 20, 85];

/** Query. The Geode plan of a window's column context (the plans array is indexed by biome code), or undefined. */
export const geodePlan = env => env.geode ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/**
 * Pure function of the noise. The hall lenses a column holds, ready for the layout: each distinct blob of the biome among the column's spans, its middle moved from warped space back to the world.
 *
 * @param {object} col - ctx.bio (field.js biomeColumn) @param {number} code @param {{a: Function, b: Function}} warp
 */
function lensesOf(col, code, warp) {
  const seen = new Map();
  eachSpan(col, code, (k, i) => { const b = col.blob[i]; if (!seen.has(b.h)) { const [x, z] = warpedOrigin(warp, b.x, b.z); seen.set(b.h, makeLens({x, z, r: b.r, y: b.y, h: b.h})); } });
  return [...seen.values()];
}

/**
 * Pure function. The block a cell of the lining is: a Great Crystal of the cell's colour zone where a druse patch grows (more on walls and roof than on the floor), else agate in bands
 * round the middle of the hall (agate, chalk, agate, the layer's rock) and polished stone on the dais.
 *
 * @param {object} n - the hall's noise {n2, n3} @param {object} lens @param {number} x @param {number} y @param {number} z - world cell @param {number} roll - the cell's roll in [0, 1) @param {boolean} floor
 * @returns {number} block id, 0 for the layer's own rock
 */
export function lining(n, lens, x, y, z, roll, floor) {
  if (n.n3(x / DRUSE_SCALE, y / DRUSE_SCALE, z / DRUSE_SCALE) > DRUSE_OVER && roll < (floor ? DRUSE_FLOOR : DRUSE_WALL)) return ID[`giant_crystal_${HUES[hueZone(n.n3(x / ZONE_SCALE + ZONE_OFFSET, y / ZONE_SCALE, z / ZONE_SCALE))]}`];
  if (floor && distance(lens, x, z) < G.daisR + 2) return ID.polished;
  const band = Math.floor(Math.hypot(x + 0.5 - lens.x, y + 0.5 - lens.mid, z + 0.5 - lens.z) / BAND) % 4;
  return band === 3 ? 0 : band === 1 ? ID.chalk : ID.geode_shell;
}

export const CRYSTAL_GEODE_HALL = {
  id: ID_NAME, name: "Crystal Geode Hall", layer: "crystal", danger: 2,
  place: {...bigPlace(GROUPS.mo_geode.id, [150, 185], 110, [-215, -285], [-50, -440]), down: 0.5, first: true}, // wins over every other region (field.js): a set piece that needs its whole dome. Thin under its middle (the bowl), thick over it (the dome)
  cave: 0.5, tunnel: 0.16, // the rock round the dome: few caverns, some wide tubes that can meet the gates
  floors: true, // the hall cuts through the rock floor between the Flooded and the Crystal layer (shape.js closing)
  dry: true, // no standing water in the hall
  ambient: 2.5, // a hall this wide needs more of the least light so its far wall can be seen
  /**
   * Query (reads the seeded noise). The per-column plan: the lenses, and for every column of the hall (dome or gate) the air from floor to roof, relative to the lens middle.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, "geode"), col = ctx.bio, found = lensesOf(col, code, warpFor(D.seed));
    const p = {owner: ID_NAME, n, lenses: found, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), air: new Uint8Array(AREA), which: new Uint8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
      const [x, z] = columnPos(ctx, k), which = found.findIndex(l => l.h === col.blob[i].h), air = columnAir(found[which], x, z, n.n2);
      if (!air) return;
      const room = spanRoom(col, i);
      p.mid[k] = col.mid[i]; p.air[k] = 1; p.which[k] = which; p.floor[k] = Math.max(air.floor, -room.down + FLOOR_SEAL + EDGE); p.roof[k] = Math.min(air.roof, room.up - ROOF_SEAL - EDGE - 1);
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, rock sealing the floor and the roof. Elsewhere the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (!plan.air[k] || col.mid[i] !== plan.mid[k] || plan.roof[k] <= plan.floor[k] + 1) return v;
    const rel = y - col.mid[i], f = plan.floor[k], r = plan.roof[k];
    if (rel >= f && rel <= r) return FORCE_AIR;
    return (rel < f && rel >= f - FLOOR_SEAL) || (rel > r && rel <= r + ROOF_SEAL) ? Math.min(v, FORCE_ROCK) : v;
  },
  /**
   * Pure function. Wall block of an exposed cell: the lining (agate, chalk and druse crystal) inside the hall and its gates, the layer's own rock elsewhere.
   *
   * @example CRYSTAL_GEODE_HALL.wall({r: 0.5, y: -300, floor: false}, 3, 0, 0, 1, {air: [0]}, 0) // 0
   */
  wall(c, code, x, z, seed, plan, k) {
    if (!plan.air[k]) return 0;
    const rel = c.y - plan.mid[k];
    if (rel < plan.floor[k] - 1 || rel > plan.roof[k] + 1) return 0; // a cave of the province over or under the hall is not part of it
    return lining(plan.n, plan.lenses[plan.which[k]], x, c.y, z, c.r, c.floor);
  },
  /**
   * Command. The set pieces of the hall from the lens, drawn by box so every slab draws its part: the spears, the crystal tree, the beams and the shaft, the vault. Only air cells are written.
   */
  decorateColumn(env) {
    const plan = geodePlan(env);
    if (!plan) return;
    const rect = {x0: env.x0, z0: env.z0, x1: env.x0 + CS - 1, z1: env.z0 + CS - 1}, zone = (x, z) => plan.n.n2(x / ZONE_SCALE + ZONE_OFFSET, z / ZONE_SCALE);
    for (const lens of plan.lenses) {
      if (Math.hypot(lens.x - (rect.x0 + CS / 2), lens.z - (rect.z0 + CS / 2)) > lens.r + CS) continue;
      for (const s of spearsNear(env.seed, lens, rect, plan.n.n2, zone)) fillBox(env, spearBox(s), (x, y, z) => spearHas(s, x + 0.5, y + 0.5, z + 0.5), ID[`giant_crystal_${HUES[s.hue]}`]);
      for (const part of treeParts(lens)) fillBox(env, partBox(part), (x, y, z) => partHas(part, x + 0.5, y + 0.5, z + 0.5), part.block === "heart" ? ID.heart_crystal : ID[`giant_crystal_${HUES[part.block]}`]);
      for (const [x, y, z, hue] of beamCellsOf(env.seed, lens, plan.n.n2)) put(env, x - env.x0, y, z - env.z0, hue < 0 ? ID.light_shaft : ID[`prism_beam_${HUES[hue]}`]);
      const v = vaultAt(lens), y0 = daisAbs(lens);
      for (const [dx, dy, dz, key] of vaultCells()) put(env, v.cx + dx - env.x0, y0 + dy, v.cz + dz - env.z0, ID[key]);
    }
  },
  /** Command. A lair now and then on the floor (rare: the vault is the hall's hoard). */
  decorate(env, {x, y, z, wx, wz, c, floor}) {
    if (c === AIR && floor) maybeLair(env, {x, y, z, wx, wz}, LAIR_ONE_IN);
  },
  /** Query. The Places spot stands in the hall, outside the dais and in sight of the tree: SPOT_RING blocks from the heart. */
  spot: (w, x, y, z, {blob, seed}) => { const [hx, hz] = warpedOrigin(warpFor(seed), blob.x, blob.z), d = Math.hypot(x + 0.5 - hx, z + 0.5 - hz); return d >= SPOT_RING[0] && d <= SPOT_RING[1]; },
  /** Query. The Places spot looks at the heart. */
  lookAt: ({blob, seed}) => { const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z); return {x, z}; },
  boss: "prism_golem", // the keeper of a hoard chest in the hall: the vault's chest and any lair (deep/biomes/lairs.js)
  fog: [0.022, 0.016, 0.046], // violet haze, thin enough that the far wall shows
  flicker: {amp: 0.03, hz: 0.4}, // the light breathes slowly, as if the crystal hummed
  bed: "geode_hum",
  spawns: [["glintswarm", 3], ["prismeye", 2], ["shardhopper", 3], ["geodebrute", 2], ["glowmoth", 2]],
  blurb: "The inside of a giant geode: a hollow crystal sphere 200 blocks wide. Crystal spears as tall as towers stand on the floor and hang from the roof, and a crystal tree on a dais in the middle splits one white beam from the roof into six colours. Strike the crystals and they ring. Play the tree's song back and the vault on its dais opens.",
  inspect: [
    "A crystal as tall as a tower and thicker than a house. It gives its own light.",
    "Agate in bands, like the rings of a tree. The hall is the hollow in the middle of one stone.",
    "The crystal hums, very low. Tap it and the whole hall answers.",
    "A beam of one colour crosses the hall. It starts at the crown of the tree.",
  ],
};

/**
 * Command. Writes `id` into every air cell of a box of the window that `has` accepts. The box is clipped to the column and to the slab.
 *
 * @param {object} env @param {number[]} box - [x0, y0, z0, x1, y1, z1] in world cells @param {(x: number, y: number, z: number) => boolean} has - world cell test @param {number} id
 */
function fillBox(env, [bx0, by0, bz0, bx1, by1, bz1], has, id) {
  for (let z = Math.max(bz0, env.z0); z <= Math.min(bz1, env.z0 + CS - 1); z++) for (let x = Math.max(bx0, env.x0); x <= Math.min(bx1, env.x0 + CS - 1); x++) {
    for (let y = Math.max(by0, env.wy0 + 1); y <= Math.min(by1, env.wy1 - 2); y++) if (has(x, y, z)) put(env, x - env.x0, y, z - env.z0, id);
  }
}

/** The beams of the lenses already worked out (a lens is a pure function of its seed and hash, so the beams of one never change). Key: seed and lens hash. */
const BEAMS = new Map();
/** Query (memoized pure function). The beam cells of a lens. */
function beamCellsOf(seed, lens, n2) {
  const key = `${seed}:${lens.h}`;
  if (!BEAMS.has(key)) BEAMS.set(key, beamCells(lens, n2));
  return BEAMS.get(key);
}
