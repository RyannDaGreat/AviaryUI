/**
 * Gloam Orchard generator: a deep round crater under a night sky. Its rim leans inward like the edge of a skylight, with roots hanging
 * from the lip. On the floor an orchard of sleeping glowcap trees stands in rows, with four lantern stands and three sleeper buds on
 * plinths among them, a gardener's hut, and a rock spur at the north wall with a vault cut into it, out of reach until the orchard wakes
 * (mech/gloam.js grows the ladder stalk). Everything is drawn asleep; the machine changes it.
 */
import {makeColumn} from "../kit.js";
import {makeNoise, fbm2} from "../../noise.js";
import {B, scatter, placeNotes} from "./common.js";
import {AGES} from "../catalog.js";
import {GLOAM, GLOAM_LAMPS, GLOAM_BUDS, GLOAM_LAMP_UP, GLOAM_BUD_UP, GLOAM_STALK, GLOAM_VAULT, GLOAM_ARRIVAL, GLOAM_HUT} from "../placeLayouts.js";
import {orchardTrees, capCells} from "./gloamShapes.js";

const NOTES = AGES.find(a => a.id === "gloam").notes;
const TREES = orchardTrees();
/** Wall wobble (blocks) and its noise scale; plateau relief (blocks) and scale; how high the floor rises in the ring before the wall. */
const WOBBLE = 4, WOBBLE_SCALE = 26, RELIEF = 4, RELIEF_SCALE = 48, RAMP = 4;
/** Share of lip cells with something hanging, and of floor cells with a glowing plant. */
const HANG_CHANCE = 0.22, PLANT_CHANCE = 0.06;
/** The rock spur that holds the vault: half width and its back (z), and its top. */
const SPUR_HALF = 7, SPUR_BACK = -62, SPUR_TOP = 70, LEDGE_HEADROOM = 4;
const F = GLOAM.floor;

/**
 * Pure function. How far the wall leans in at a height: 0 below the lip, then `lean` blocks per block.
 *
 * @example leanAt(GLOAM.lipY - 5) // 0
 */
const leanAt = y => Math.max(0, (y - GLOAM.lipY) * GLOAM.lean);

/** Command. Crater floor, ramp, leaning walls, plateau, hanging roots and floor plants of one column. */
function drawGround(c, n, seed) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const d = Math.hypot(x, z), wr = GLOAM.wall + WOBBLE * n.n2(x / WOBBLE_SCALE, z / WOBBLE_SCALE);
    const top = GLOAM.plateau + Math.round(RELIEF * fbm2(n.n2, x / RELIEF_SCALE + 9, z / RELIEF_SCALE, 2));
    const floor = d <= GLOAM.flat ? F : F + Math.min(RAMP, Math.round((d - GLOAM.flat) / Math.max(1, wr - GLOAM.flat) * RAMP));
    c.set(x, 0, z, B("bedrock"));
    let above = false; // whether the cell above was solid (for the roots under the lip)
    for (let y = top; y >= 1; y--) {
      const wall = d >= wr - leanAt(y), solid = wall || y <= floor;
      if (solid) {
        const surface = !above;
        c.set(x, y, z, B(surface && (y === top || y === floor) ? "sporeturf" : !wall && y > floor - 3 ? "dirt" : scatter(seed, x, y, z) < 0.18 ? "mossstone" : "deepstone"));
      } else if (above && y > floor && scatter(seed, x, y, z) < HANG_CHANCE) c.set(x, y, z, B(scatter(seed, z, y, x) < 0.25 ? "dangler" : "hanging_roots"));
      else if (y === floor + 1 && d < GLOAM.flat && scatter(seed, x, 1, z) < PLANT_CHANCE) c.set(x, y, z, B(scatter(seed, z, 2, x) < 0.5 ? "sporegrass" : "lumbell"));
      above = solid;
    }
  }
}

/** Command. The path of mossy stone up the middle, from the arrival to the stalk. */
function drawPath(c) {
  c.box(-1, F, GLOAM_STALK.z + 4, 1, F, Math.ceil(GLOAM_ARRIVAL.spawn[2]) + 2, B("mossstone"));
  c.box(-1, F + 1, GLOAM_STALK.z + 4, 1, F + 1, Math.ceil(GLOAM_ARRIVAL.spawn[2]) + 2, 0);
}

/** Command. The sleeping orchard: bone-white stalks with dark caps. */
function drawOrchard(c) {
  for (const t of TREES) {
    if (!c.hits(t.x - 2, t.z - 2, t.x + 2, t.z + 2)) continue;
    c.box(t.x, F + 1, t.z, t.x, F + t.h, t.z, B("cap_stem"));
    for (const [x, y, z] of capCells(t)) c.set(x, y, z, B("gloam_cap_dark"));
  }
}

/** Command. Lantern stands (posts with dark lanterns) and the three buds on plinths in patches of glow turf. */
function drawStands(c) {
  for (const [x, z] of GLOAM_BUDS) {
    c.disc(x, z, 3.2, F, F, B("glowturf")); c.box(x - 1, F, z - 1, x + 1, F, z + 1, B("mossy_brick"));
    c.box(x, F + 1, z, x, F + GLOAM_BUD_UP - 1, z, B("cap_stem")); c.set(x, F + GLOAM_BUD_UP, z, B("gloam_bud"));
  }
  for (const [x, z] of GLOAM_LAMPS) { c.box(x, F + 1, z, x, F + GLOAM_LAMP_UP - 1, z, B("cap_stem")); c.set(x, F + GLOAM_LAMP_UP, z, B("gloam_lamp_off")); }
}

/** Command. The gardener's hut: bone-white walls, a dark cap roof, a door east, the notes inside. */
function drawHut(c) {
  const h = GLOAM_HUT, x1 = h.x + h.w - 1, z1 = h.z + h.d - 1;
  c.shell(h.x, F, h.z, x1, F + 4, z1, B("cap_stem"), 0); // from the floor row: a shell that starts above it fills the room with a block floor one row too high (things set at floor+1 end up inside it)
  c.box(h.x, F, h.z, x1, F, z1, B("mossy_brick"));
  c.box(h.x - 1, F + 5, h.z - 1, x1 + 1, F + 5, z1 + 1, B("gloam_cap_dark")); c.box(h.x + 1, F + 6, h.z + 1, x1 - 1, F + 6, z1 - 1, B("gloam_cap_dark"));
  c.box(x1, F + 1, h.z + 3, x1, F + 2, h.z + 4, 0); c.set(x1 + 1, F + 3, h.z + 2, B("cap_glow"));
  c.set(h.x + 1, F + 1, z1 - 1, B("barrel")); c.set(h.x + 1, F + 1, h.z + 1, B("crate")); c.set(h.x + 1, F + 3, h.z + 4, B("cap_glow"));
}

/** Command. The rock spur at the north wall: a ledge at the vault's floor height, the vault room cut into it, its chest, lamp and book. */
function drawVault(c) {
  const v = GLOAM_VAULT;
  c.box(-SPUR_HALF, F, SPUR_BACK, SPUR_HALF, SPUR_TOP, v.z1, B("deepstone"));
  c.box(-SPUR_HALF, F, v.z1 + 1, SPUR_HALF, v.floor, v.ledgeZ, B("deepstone"));
  c.box(-SPUR_HALF + 1, v.floor, v.z1 + 1, SPUR_HALF - 1, v.floor, v.ledgeZ, B("mossy_brick"));
  c.box(-SPUR_HALF, v.floor + 1, v.z1 + 1, SPUR_HALF, v.floor + LEDGE_HEADROOM, v.ledgeZ, 0); // the crater wall may lean over the ledge: keep it open
  c.box(v.x0, v.floor, v.z0, v.x1, v.floor, v.z1, B("mossy_brick"));
  c.box(v.x0 + 1, v.floor + 1, v.z0 + 1, v.x1 - 1, v.floor + v.height, v.z1 - 1, 0);
  c.box(-1, v.floor + 1, v.z1, 1, v.floor + 2, v.z1, 0);
  for (const x of [v.x0 + 1, v.x1 - 1]) c.set(x, v.floor + v.height, v.z0 + 1, B("cap_glow"));
  c.set(...v.chest, B("vault_chest")); c.set(...v.lamp, B("shrine_dark")); c.set(...v.book, B("link_book_kilnglass"));
}

/** Command. The arrival: the home book, two lamp stalks. */
function drawArrival(c) {
  c.set(...GLOAM_ARRIVAL.lectern, B("link_book_home"));
  for (const x of [-4, 4]) { c.box(x, F + 1, 32, x, F + 3, 32, B("cap_stem")); c.set(x, F + 4, 32, B("cap_glow")); }
}

/**
 * Query. The Gloam Orchard generator.
 *
 * @param {number} seed - base seed
 * @returns {{column: Function, surfaceY: Function}}
 */
export function gloamGenerator(seed) {
  const n = makeNoise(seed, "gloam");
  const reach = GLOAM.wall + WOBBLE + 2;
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawGround(c, n, seed);
      if (c.hits(-reach, -reach, reach, reach)) {
        drawPath(c); drawOrchard(c); drawHut(c); drawVault(c); drawArrival(c); drawStands(c);
        placeNotes(c, NOTES);
      }
      return c.finish();
    },
    surfaceY: (x, z) => Math.hypot(x, z) < GLOAM.flat ? F : GLOAM.plateau,
  };
}
