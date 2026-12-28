/**
 * Tallow Moor generator: a heather moor round a dark bog, under thick fog. Four stone cairns stand far apart on the moor, each with
 * pale bands of chalk and a tallow lamp in a niche; a trail of flat stones passes them (not in the order of their bands). In the bog lies
 * an island with a stone chandlery whose door is barred; only stumps show where a causeway once ran to it. mech/moor.js raises the
 * causeway, pushes the fog back and opens the door as the cairns are lit in order.
 */
import {makeColumn} from "../kit.js";
import {makeNoise, fbm2, smoothstep} from "../../noise.js";
import {B, scatter, placeNotes} from "./common.js";
import {AGES} from "../catalog.js";
import {MOOR, MOOR_CAIRNS, MOOR_TRAIL, MOOR_CAIRN_H, MOOR_CAIRN_R, MOOR_CAUSEWAY, MOOR_CHANDLERY, MOOR_ARRIVAL, MOOR_BOTHY} from "../placeLayouts.js";
import {cairnLamp} from "./moorShapes.js";

const NOTES = AGES.find(a => a.id === "moor").notes;
const G = MOOR.ground, BOG = MOOR.bog;
/** Shore wobble and its noise scale; the flat ring beyond the shore before the hills start; hill noise scale; flat pads round sites. */
const WOBBLE = 3, WOBBLE_SCALE = 18, FLAT_RING = 14, HILL_SCALE = 55, PAD = 7;
/** Bog floor relief, tussock threshold (noise) and the open lane each side of the causeway that stays water. */
const FLOOR_RELIEF = 1, TUSSOCK = 0.55, LANE = 3;
/** Plant chances on the moor: heather bloom, bracken, dry grass. */
const BLOOM = 0.05, BRACKEN = 0.04, GRASS = 0.08;
/** Half width of the trail and the share of its cells that hold a flat stone. */
const TRAIL_HALF = 0.9, TRAIL_STONE = 0.75;
const SITES = [...MOOR_CAIRNS, [MOOR_BOTHY.x + 3, MOOR_BOTHY.z + 3], [MOOR_ARRIVAL.spawn[0], MOOR_ARRIVAL.spawn[2]]];

/**
 * Pure function. Distance from point p to the segment a-b in the plane.
 *
 * @example segDist([0, 0], [10, 0], [5, 2]) // 2
 */
function segDist(a, b, p) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2));
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]);
}

/** Pure function. Whether a cell lies on the trail. @example onTrail(0, 44) // true */
const onTrail = (x, z) => MOOR_TRAIL.some((p, i) => i > 0 && segDist(MOOR_TRAIL[i - 1], p, [x, z]) <= TRAIL_HALF);

/** Query. Moor ground height at a cell outside the bog: flat by the shore and at the sites, hills further out. */
function moorHeight(n, x, z, d) {
  const ramp = smoothstep(BOG.r + FLAT_RING, BOG.r + FLAT_RING + MOOR.hillRamp, d);
  const pad = Math.min(...SITES.map(([sx, sz]) => Math.hypot(x - sx, z - sz)));
  const keep = smoothstep(PAD, PAD * 2, pad);
  return G + Math.round(MOOR.hills * ramp * keep * (0.5 + 0.5 * fbm2(n.n2, x / HILL_SCALE, z / HILL_SCALE, 3)));
}

/** Command. Moor, bog and island ground of one column, with the plants and the trail. */
function drawGround(c, n, seed) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const lane = Math.abs(x) <= LANE && z > 0; // the causeway lane: a fixed shore and a level floor, so the segments meet land and water exactly
    const d = Math.hypot(x - BOG.x, z - BOG.z), shore = lane ? BOG.r - 0.5 : BOG.r + WOBBLE * n.n2(x / WOBBLE_SCALE, z / WOBBLE_SCALE);
    c.set(x, 0, z, B("bedrock"));
    if (d <= MOOR.island.r) { c.layers(x, z, 1, MOOR.island.top, [[B("heather"), 1], [B("peat"), 3], [B("stone"), 99]]); continue; }
    if (d < shore) { // the bog: mud floor, black water, tussocks of heather away from the causeway lane
      const floor = lane ? BOG.floor : BOG.floor + Math.round(FLOOR_RELIEF * n.n2(x / 7, z / 7)), tuss = Math.abs(x) > LANE && n.n2(x / 5 + 40, z / 5) > TUSSOCK;
      c.layers(x, z, 1, tuss ? BOG.water : floor, [[B(tuss ? "heather" : "mud"), 1], [B("peat"), 2], [B("stone"), 99]]);
      if (!tuss) c.box(x, floor + 1, z, x, BOG.water, z, B("water_8"));
      else if (scatter(seed, x, 7, z) < 0.4) c.set(x, BOG.water + 1, z, B(scatter(seed, z, 7, x) < 0.5 ? "cattail" : "reed"));
      continue;
    }
    const h = d < shore + 2 ? G - 1 : moorHeight(n, x, z, d), trail = onTrail(x, z);
    c.layers(x, z, 1, h, [[B(trail && scatter(seed, x, 3, z) < TRAIL_STONE ? "gravel" : "heather"), 1], [B("peat"), 2], [B("stone"), 99]]);
    if (trail) continue;
    const v = scatter(seed, x, h, z);
    if (v < BLOOM) c.set(x, h + 1, z, B("flower_lavender"));
    else if (v < BLOOM + BRACKEN) c.set(x, h + 1, z, B("bracken"));
    else if (v < BLOOM + BRACKEN + GRASS) c.set(x, h + 1, z, B("grass_dry"));
  }
}

/** Command. A cairn: stacked discs of rubble narrowing upward, `bands` rings of pale chalk, and the dark lamp in its niche. */
function drawCairn(c, [x, z], bands, lamp) {
  for (let k = 0; k < MOOR_CAIRN_H; k++) {
    const r = MOOR_CAIRN_R * (1 - k / (MOOR_CAIRN_H + 1)), band = k >= 1 && k <= bands;
    c.disc(x, z, r, G + 1 + k, G + 1 + k, B(band ? "chalk_brick" : k % 2 ? "rubble" : "stone"));
  }
  c.set(x, G + MOOR_CAIRN_H + 1, z, B("rubble"));
  c.set(...lamp, B("tallow_lamp_off"));
}

/** Command. Stumps of the old causeway: posts of rubble each side of it, standing out of the water. */
function drawStumps(c) {
  for (const [za] of MOOR_CAUSEWAY.segments) for (const x of [-2, 2]) c.box(x, BOG.floor, za, x, MOOR_CAUSEWAY.top + 1, za, B("rubble"));
}

/** Command. The chandlery on the island: stone walls, a thatch roof, a barred door south, a dark lamp, the vault things. */
function drawChandlery(c) {
  const h = MOOR_CHANDLERY, y0 = h.floor + 1, y1 = h.floor + h.height;
  c.shell(h.x0, h.floor, h.z0, h.x1, y1, h.z1, B("stone_brick"), 0); // from the floor row: a shell that starts above it fills the room with a block floor one row too high (things set at floor+1 end up inside it)
  c.box(h.x0, h.floor, h.z0, h.x1, h.floor, h.z1, B("rubble_brick"));
  for (let k = 0; k <= 3; k++) c.box(h.x0 - 1 + k, y1 + 1 + k, h.z0 - 1, h.x1 + 1 - k, y1 + 1 + k, h.z1 + 1, B("thatch"));
  for (const [x, y, z] of h.gate) c.set(x, y, z, B("iron_gate"));
  for (const x of [h.x0, h.x1]) c.set(x, y0 + 1, 0, B("window_lit"));
  c.set(...h.lamp, B("tallow_lamp_off")); c.set(...h.chest, B("vault_chest")); c.set(...h.shrine, B("shrine_dark")); c.set(...h.book, B("link_book_mirrormere"));
  c.set(h.lamp[0], h.lamp[1] - 1, h.lamp[2], B("polished"));
  c.set(-6, G + 1, 6, B("snag_log")); c.set(-6, G + 2, 6, B("snag_log")); c.set(-6, G + 3, 6, B("snag_log"));
}

/** Command. The shepherd's bothy: a low rubble hut with a turf roof and an open door east. */
function drawBothy(c) {
  const {x, z} = MOOR_BOTHY;
  c.shell(x, G, z, x + 6, G + 3, z + 5, B("rubble"), 0); // from the floor row: a shell that starts above it fills the room with a block floor one row too high (things set at floor+1 end up inside it)
  c.box(x - 1, G + 4, z - 1, x + 7, G + 4, z + 6, B("heather"));
  c.box(x + 6, G + 1, z + 2, x + 6, G + 2, z + 3, 0);
  c.set(x + 1, G + 1, z + 4, B("hay_bale")); c.set(x + 1, G + 1, z + 1, B("candle_holder"));
}

/** Command. The arrival: the home book on its lectern and a guide stone with a candle. */
function drawArrival(c) {
  c.set(...MOOR_ARRIVAL.lectern, B("link_book_home"));
  c.box(5, G + 1, 44, 5, G + 2, 44, B("stone")); c.set(5, G + 3, 44, B("candle_holder"));
}

/**
 * Query. The Tallow Moor generator.
 *
 * @param {number} seed - base seed
 * @returns {{column: Function, surfaceY: Function}}
 */
export function moorGenerator(seed) {
  const n = makeNoise(seed, "moor"), reach = 64;
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawGround(c, n, seed);
      if (c.hits(-reach, -reach, reach, reach)) {
        MOOR_CAIRNS.forEach((p, i) => drawCairn(c, p, i + 1, cairnLamp(i)));
        drawStumps(c); drawChandlery(c); drawBothy(c); drawArrival(c);
        placeNotes(c, NOTES);
      }
      return c.finish();
    },
    surfaceY: (x, z) => { const d = Math.hypot(x, z); return d <= MOOR.island.r ? MOOR.island.top : d < BOG.r ? BOG.water : G; },
  };
}
