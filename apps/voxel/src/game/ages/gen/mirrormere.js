/**
 * Mirrormere generator: a round mere under a rose and violet dawn, ringed by willows and flowers on low hills. A drowned island lies in
 * the middle with ruins and a tower whose top just clears the water; a dark lock sits on the tower. On the west shore a sun stone throws
 * a beam east, and five mirrors stand on posts in the water, each with a boardwalk out to it. mech/mirrormere.js turns the mirrors and
 * drains the mere.
 */
import {makeColumn} from "../kit.js";
import {makeNoise, fbm2, smoothstep} from "../../noise.js";
import {B, scatter, placeNotes} from "./common.js";
import {AGES} from "../catalog.js";
import {MERE, MERE_ISLAND, MERE_TOWER, MERE_ISLET, MERE_SUN, MERE_MIRRORS, MERE_START, MERE_RUINS, MERE_VAULT, MERE_ARRIVAL} from "../placeLayouts.js";
import {bedTop, isMereWater, boardwalkCells, MERE_STEPS} from "./mereShapes.js";

const NOTES = AGES.find(a => a.id === "mirrormere").notes;
const G = MERE.ground;
/** Hills: where they start (distance from the middle), how far out they reach full height, the height, the noise scale. */
const HILL_IN = 40, HILL_OUT = 70, HILL_H = 9, HILL_SCALE = 30;
/** Willows grow in a ring (distance from the middle) on this share of cells; trunk height and crown radius. */
const WILLOW_IN = 31, WILLOW_OUT = 60, WILLOW_CHANCE = 0.006, WILLOW_TRUNK = 5, WILLOW_CROWN = 3.2;
/** Shore plants: cattails in the first blocks past the water, flowers and grass further out (shares of cells). */
const CATTAIL_BAND = 2, CATTAIL_CHANCE = 0.25, FLOWER_CHANCE = 0.05, GRASS_CHANCE = 0.18;
const FLOWERS = ["flower_lavender", "flower_violet", "flower_foxglove", "flower_allium"];

/** Query. Land top at a cell (the mere's shore and the hills beyond it). */
function landTop(n, x, z) {
  const d = Math.hypot(x, z);
  return G + Math.round(HILL_H * smoothstep(HILL_IN, HILL_OUT, d) * (0.6 + 0.4 * fbm2(n.n2, x / HILL_SCALE, z / HILL_SCALE, 3)));
}

/** Command. Land, bed, water and plants of one column. */
function drawGround(c, n, seed) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    c.set(x, 0, z, B("bedrock"));
    const bed = bedTop(x, z);
    if (bed !== undefined) {
      c.layers(x, z, 1, bed, [[B(bed === MERE.floor ? "mud" : "mossstone"), 1], [B("clay"), 2], [B("stone"), 99]]);
      for (let y = bed + 1; y <= MERE.water; y++) if (isMereWater(x, y, z)) c.set(x, y, z, B("water_8"));
      continue;
    }
    const h = landTop(n, x, z), d = Math.hypot(x, z);
    c.layers(x, z, 1, h, [[B("turf_cool"), 1], [B("dirt"), 3], [B("stone"), 99]]);
    const r = scatter(seed, x, h, z);
    if (d < MERE.r + CATTAIL_BAND) { if (r < CATTAIL_CHANCE) c.set(x, h + 1, z, B("cattail")); continue; }
    if (d > WILLOW_IN && d < WILLOW_OUT && r < WILLOW_CHANCE) drawWillow(c, x, h + 1, z);
    else if (r < WILLOW_CHANCE + FLOWER_CHANCE) c.set(x, h + 1, z, B(FLOWERS[Math.floor(scatter(seed, x, 3, z) * FLOWERS.length)]));
    else if (r < WILLOW_CHANCE + FLOWER_CHANCE + GRASS_CHANCE) c.set(x, h + 1, z, B("grass_cool"));
  }
}

/** Command. A willow: a trunk, a low dome of leaves and strands hanging from its rim. */
function drawWillow(c, x, y, z) {
  const top = y + WILLOW_TRUNK;
  c.box(x, y, z, x, top, z, B("willow_log"));
  c.ball(x, top, z, WILLOW_CROWN, B("willow_leaves"));
  for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, -2], [2, -2], [-2, 2]]) c.box(x + dx, top - 2, z + dz, x + dx, top - 1, z + dz, B("willow_strand"));
}

/** Command. The drowned island: its rock, the ruins, the steps, the tower with the sealed vault and the lock on top. */
function drawIsland(c) {
  const t = MERE_TOWER, interior = 1.5, roof = t.top;
  c.disc(0, 0, MERE_ISLAND.r, MERE.floor + 1, MERE_ISLAND.top - 1, B("mossstone"));
  c.disc(0, 0, MERE_ISLAND.r, MERE_ISLAND.top, MERE_ISLAND.top, B("mossy_brick"));
  for (const [x0, y0, z0, x1, y1, z1] of MERE_RUINS) c.box(x0, y0, z0, x1, y1, z1, B("chalk_brick"));
  for (const [x, y, z] of MERE_STEPS) c.set(x, y, z, B("chalk_brick_stair_n"));
  c.disc(0, 0, t.r, MERE_ISLAND.top + 1, roof, B("chalk_brick"));
  c.disc(0, 0, interior, MERE_ISLAND.top + 1, roof - 1, 0);
  for (const p of MERE_VAULT.door) c.set(...p, B("mossy_brick"));
  c.set(...MERE_VAULT.chest, B("vault_chest")); c.set(...MERE_VAULT.shrine, B("shrine_dark")); c.set(...MERE_VAULT.book, B("link_book_home"));
  c.set(0, roof - 1, 0, B("lantern_hanging"));
  c.set(0, MERE.beamY, 0, B("mere_lock_off"));
}

/** Command. The standing rock, the mirror posts with their mirrors and boardwalks, and the sun stone on its pillar. */
function drawMirrors(c) {
  const i = MERE_ISLET;
  c.disc(i.x, i.z, i.r, MERE.floor + 1, i.top, B("mossstone"));
  MERE_MIRRORS.forEach(([x, z], k) => {
    c.box(x, bedTop(x, z) + 1, z, x, MERE.beamY - 1, z, B("chalk_brick"));
    c.set(x, MERE.beamY, z, B(MERE_START[k] ? "mere_mirror_b" : "mere_mirror_a"));
    for (const p of boardwalkCells(k)) c.set(...p, B("bridge_plank"));
  });
  const [sx, sy, sz] = MERE_SUN;
  c.box(sx, G + 1, sz, sx, sy - 1, sz, B("chalk_brick"));
  c.set(sx, sy, sz, B("mere_sun"));
}

/** Command. The arrival: a stone landing with the home book. */
function drawArrival(c) {
  const y = MERE_ARRIVAL.spawn[1], z = Math.floor(MERE_ARRIVAL.spawn[2]);
  c.box(-4, y - 1, z - 2, 4, y - 1, z + 2, B("chalk_brick"));
  c.set(...MERE_ARRIVAL.lectern, B("link_book_home"));
}

/**
 * Query. The Mirrormere generator.
 *
 * @param {number} seed - base seed
 * @returns {{column: Function, surfaceY: Function}}
 */
export function mereGenerator(seed) {
  const n = makeNoise(seed, "mere"), reach = MERE.r + 12;
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawGround(c, n, seed);
      if (c.hits(-reach, -reach, reach, reach)) {
        drawIsland(c); drawMirrors(c); drawArrival(c);
        placeNotes(c, NOTES);
      }
      return c.finish();
    },
    surfaceY: (x, z) => bedTop(x, z) ?? landTop(n, x, z),
  };
}
