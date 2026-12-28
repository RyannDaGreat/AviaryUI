/**
 * Saltcellar generator: a salt mine far under a white salt flat. A domed hall of white salt with rose crystal growing by its walls,
 * pools of brine, salt lamps, an old timbered drift to the south and a rope shaft letting a column of daylight down from the flat.
 * Three brine valves sit on the floor, each with a channel cut to the foot of the north wall, where a gallery holds the vault far
 * above. Only an old crystal stub stands where the stair should be. mech/saltcellar.js grows the stair.
 */
import {makeColumn} from "../kit.js";
import {B, scatter, placeNotes} from "./common.js";
import {AGES} from "../catalog.js";
import {SALT, SALT_STAIR, SALT_SEED, SALT_VALVES, SALT_GALLERY, SALT_ARRIVAL} from "../placeLayouts.js";
import {hallCeiling, stepAt, channelCells} from "./saltShapes.js";

const NOTES = AGES.find(a => a.id === "saltcellar").notes;
const F = SALT.floor;
/** Rose crystal clusters by the walls: the outer share of the hall where they grow, their share of cells there. */
const CLUSTER_EDGE = 0.75, CLUSTER_CHANCE = 0.04;
/** Salt lamps round the hall: how many, and how far out (share of the hall's half sizes). */
const LAMP_COUNT = 12, LAMP_RING = 0.88;
/** Brine pools: [x, z, radius]. */
const POOLS = [[-10, 10, 3], [10, 12, 2.5], [-20, -6, 2]];
/** The old drift south of the hall: half width, height, where it ends (z), the spacing of its timber frames. */
const DRIFT = {half: 2, height: 4, end: 40, frame: 4};
/** The rope shaft: centre, radius; the rope hangs from the flat to this far above the hall floor. */
const SHAFT = {x: 14, z: -8, r: 1.5, ropeEnd: 3};
/** Headroom kept clear over each step of the stair. */
const STAIR_HEADROOM = 3;

/** Command. Rock, salt flat, the hall carved out, its floor, pools and crystal clusters. */
function drawRock(c, seed) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    c.set(x, 0, z, B("bedrock"));
    c.layers(x, z, 1, SALT.surface, [[B("salt"), 1], [B("sandstone"), 3], [B("salt"), SALT.surface - F - 2], [B("stone"), 99]]);
    const ceil = hallCeiling(x, z);
    if (ceil === undefined) continue;
    c.box(x, F + 1, z, x, ceil, z, 0);
    c.set(x, F, z, B("salt"));
    if (POOLS.some(([px, pz, r]) => Math.hypot(x - px, z - pz) <= r)) { c.set(x, F, z, B("water_8")); continue; }
    const e = (x / SALT.rx) ** 2 + (z / SALT.rz) ** 2;
    if (e > CLUSTER_EDGE && scatter(seed, x, F, z) < CLUSTER_CHANCE) c.box(x, F + 1, z, x, F + 1 + Math.floor(scatter(seed, x, 1, z) * 3), z, B("crystal_rose"));
  }
}

/** Command. The drift south: a tunnel with timber frames, ending in a fall of gravel. */
function drawDrift(c) {
  const d = DRIFT, z0 = Math.floor(SALT_ARRIVAL.spawn[2]);
  c.box(-d.half, F + 1, z0, d.half, F + d.height, d.end, 0);
  for (let z = z0 + d.frame; z < d.end; z += d.frame) {
    for (const x of [-d.half, d.half]) c.box(x, F + 1, z, x, F + d.height - 1, z, B("oak_log"));
    c.box(-d.half, F + d.height, z, d.half, F + d.height, z, B("oak_log_x"));
  }
  c.box(-d.half, F + 1, d.end - 2, d.half, F + d.height, d.end, B("gravel"));
}

/** Command. The rope shaft up to the flat, the rope in it. */
function drawShaft(c) {
  const s = SHAFT;
  c.disc(s.x, s.z, s.r, F + 1, SALT.surface, 0);
  c.box(s.x, F + s.ropeEnd, s.z, s.x, SALT.surface, s.z, B("rope"));
}

/** Command. Salt lamps round the hall on the floor. */
function drawLamps(c) {
  for (let k = 0; k < LAMP_COUNT; k++) {
    const a = 2 * Math.PI * k / LAMP_COUNT;
    c.set(Math.round(Math.cos(a) * SALT.rx * LAMP_RING), F + 1, Math.round(Math.sin(a) * SALT.rz * LAMP_RING), B("salt_lamp"));
  }
}

/** Command. The gallery: its terrace face, the room cut into the north wall, the vault things; and headroom over the stair. */
function drawGallery(c) {
  const g = SALT_GALLERY;
  c.box(g.x0, F + 1, g.z1 - 4, g.x1, g.floor, g.z1, B("salt_brick"));
  c.box(g.x0, g.floor + 1, g.z0, g.x1, g.floor + g.height, g.z1, 0);
  c.box(g.x0, g.floor, g.z0, g.x1, g.floor, g.z1, B("salt_brick"));
  for (const x of [g.x0, g.x1]) c.set(x, g.floor + 1, g.z0, B("salt_lamp"));
  c.set(...g.chest, B("vault_chest")); c.set(...g.shrine, B("shrine_dark")); c.set(...g.book, B("link_book_home"));
  const steps = SALT_STAIR.perSegment * SALT_STAIR.segments;
  for (let j = 0; j < steps; j++) { const {y, z} = stepAt(j); c.box(-SALT_STAIR.half, y + 1, z, SALT_STAIR.half, y + STAIR_HEADROOM, z, 0); }
}

/** Command. The valves, their dim channels, the crystal stub and the arrival's home book. */
function drawMachine(c) {
  SALT_VALVES.forEach((v, k) => {
    for (const p of channelCells(k)) c.set(...p, B("brine_dim"));
    c.set(...v.at, B("salt_valve_shut"));
  });
  c.set(...SALT_SEED, B("crystal_rose"));
  c.set(...SALT_ARRIVAL.lectern, B("link_book_home"));
}

/**
 * Query. The Saltcellar generator.
 *
 * @param {number} seed - base seed
 * @returns {{column: Function, surfaceY: Function}}
 */
export function saltGenerator(seed) {
  const reach = SALT.rx + DRIFT.end;
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawRock(c, seed);
      if (c.hits(-reach, -reach, reach, reach)) {
        drawDrift(c); drawShaft(c); drawLamps(c); drawGallery(c); drawMachine(c);
        placeNotes(c, NOTES);
      }
      return c.finish();
    },
    surfaceY: (x, z) => hallCeiling(x, z) === undefined ? SALT.surface : F,
  };
}
