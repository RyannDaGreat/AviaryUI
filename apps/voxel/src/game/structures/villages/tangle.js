/**
 * Tangle village: a dense, many-storey cluster of small colourful houses packed along crooked alleys, with flat roofs, roof ladders and
 * wash lines of lamps. The ground is levelled to one height over a disc that fades into the land; every house turns its door to an open
 * alley cell, and a house whose door cannot be reached on foot from the edge of the cluster is dropped.
 */
import {hash3} from "../../noise.js";
import {ID} from "../../blocks.js";
import {STEP, growRect, rectsOverlap, median, localRect} from "../kit.js";
import {vocabFor} from "./vocab.js";
import {homeItem} from "./items.js";
import {lotOf, cellsIn} from "./lots.js";
import {B} from "./homes.js";
import {groundTo, pickWeighted, SURFACES} from "./pads.js";
import {finishPlan, itemParts} from "./assemble.js";

/** Radius of the levelled disc, and the width of the band over which it fades into the land (the plan stays within 33 of the centre). */
const CORE = 22, FADE = 8;
/** Placement tries, and the house sizes drawn (half width, depth). */
const TRIES = 1500, HW = [1, 1, 2, 2, 3], DEPTH = [4, 5, 5, 6, 7];
/** Half width of the main street that crosses the disc (cells kept free of houses). */
const STREET_HALF = 1;
/** Cells of clear air above the levelled ground. */
const CLEAR = 24;
/** Storey weights in the middle of the cluster and at its edge: [[storeys, weight], ...], and the radius where the middle ends. */
const TALL = [[3, 2], [4, 3], [5, 2]], LOW = [[2, 3], [3, 3], [4, 1]], MIDDLE_RADIUS = 10;
/** Wall pairs (ground, upper): the colours of the walls. */
const WALLS = [["plaster_blue", "plaster_white"], ["plaster_yellow", "plaster_pink"], ["plaster_green", "plaster_white"], ["plaster_red", "plaster_yellow"], ["plaster_pink", "plaster_blue"], ["plaster_white", "plaster_green"]];
/** Flat roof decks and the pitched roofs mixed in. */
const ROOFS = [[{kind: "flat", deck: "slate_tile", rim: "stone_wall"}, 3], [{kind: "flat", deck: "copper_dulled", rim: "stone_wall"}, 2], [{kind: "flat", deck: "iron_plate", rim: "stone_wall"}, 2], [{kind: "gable", family: "shingle_red"}, 1]];
/** One alley lamp on a reached cell where (x * 5 + z * 7) is a multiple of this. */
const LAMP_SPACING = 17;

/**
 * Pure function. Cells reached by a flood fill through open cells.
 *
 * @param {number[][]} starts - [x, z] cells to start from
 * @param {(x: number, z: number) => boolean} open - whether a cell can be walked
 * @returns {Set<string>} keys "x,z" of reached cells
 *
 * @example [...flood([[0, 0]], (x, z) => x >= 0 && x < 2 && z === 0)] // ["0,0", "1,0"]
 */
export function flood(starts, open) {
  const seen = new Set(), queue = starts.filter(([x, z]) => open(x, z));
  queue.forEach(([x, z]) => seen.add(`${x},${z}`));
  for (let i = 0; i < queue.length; i++) {
    for (const [dx, dz] of STEP) {
      const x = queue[i][0] + dx, z = queue[i][1] + dz, k = `${x},${z}`;
      if (!seen.has(k) && open(x, z)) { seen.add(k); queue.push([x, z]); }
    }
  }
  return seen;
}

/**
 * Pure function. The ground height wanted at a distance `r` from the centre of a levelled area: the level up to `core`, fading to the natural
 * height over `fade` cells.
 *
 * @example target(10, 20, 5, 22, 8) // 10
 * @example target(10, 20, 40, 22, 8) // 20
 */
export function target(level, natural, r, core = CORE, fade = FADE) {
  const t = Math.min(1, Math.max(0, (r - core) / fade)), s = t * t * (3 - 2 * t);
  return Math.round(level + (natural - level) * s);
}

/**
 * Query. Plans a tangle village.
 *
 * @param {object} site - assemble.makeSite result
 * @returns {object} plan record
 */
export function planTangle(site) {
  const {gen, cx, cz, rnd, survey} = site, reach = CORE + FADE;
  const discCells = cellsIn([cx - CORE, cz - CORE, cx + CORE, cz + CORE]).filter(([x, z]) => Math.hypot(x - cx, z - cz) <= CORE);
  const level = median(discCells.filter((_, i) => i % 5 === 0).map(([x, z]) => survey.h(x, z)));
  const desert = site.palette === "desert"; // adobe walls and flat sandstone roofs of the palette instead of colourful plaster
  const mk = storeys => vocabFor(desert ? "desert" : "lowland", {...(desert ? {} : {walls: WALLS, roofs: ROOFS}), storeys, modes: [["plain", 2], ["jetty", 3], ["stacked", 1]], chimney: 0.3, balcony: 0.5, stairs: 0.3, leanTo: 0.3, flowers: 0.3, spawnChance: 0.5});
  const tall = mk(TALL), low = mk(LOW);
  const alongX = rnd() < 0.5, off = Math.round((rnd() * 2 - 1) * 5);
  const street = alongX ? [cx - CORE, cz + off - STREET_HALF, cx + CORE, cz + off + STREET_HALF] : [cx + off - STREET_HALF, cz - CORE, cx + off + STREET_HALF, cz + CORE];
  const houses = [], cores = [growRect(street, -1)]; // the street counts one cell narrower: houses may stand right at its kerb
  const inDisc = r => [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]].every(([x, z]) => Math.hypot(x - cx, z - cz) <= CORE - 1);
  for (let n = 0; n < TRIES; n++) {
    const x = cx + Math.round((rnd() * 2 - 1) * CORE), z = cz + Math.round((rnd() * 2 - 1) * CORE), rot = Math.floor(rnd() * 4);
    const hw = HW[Math.floor(rnd() * HW.length)], d = DEPTH[Math.floor(rnd() * DEPTH.length)];
    const v = Math.hypot(x - cx, z - cz) < MIDDLE_RADIUS ? tall : low;
    const h = {...homeItem(rnd, {hw, d}, v), ox: x, oz: z, rot, L: level, pad: false};
    const lot = lotOf(h, 0), m = h.margins, core = localRect(x, z, rot, -h.hw - m.l, -m.f, h.hw + m.r, h.d - 1 + m.b); // body and margins: the lot minus its free ring (shrinking the lot by one cut off the back wall row, and back to back houses shared it)
    if (!inDisc(lot) || cores.some(r => rectsOverlap(core, r))) continue;
    houses.push({...h, lot}); cores.push(core);
  }
  const bodyOf = h => localRect(h.ox, h.oz, h.rot, -h.hw, 0, h.hw, h.d - 1);
  const bodies = houses.map(bodyOf);
  const blocked = (x, z) => bodies.some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
  const open = (x, z) => Math.hypot(x - cx, z - cz) <= CORE && !blocked(x, z);
  const ends = alongX ? [[cx - CORE + 1, cz + off], [cx + CORE - 1, cz + off]] : [[cx + off, cz - CORE + 1], [cx + off, cz + CORE - 1]];
  const reached = flood(ends, open);
  const kept = houses.filter(h => reached.has(`${h.ox + STEP[h.rot][0]},${h.oz + STEP[h.rot][1]}`));
  const keptBodies = kept.map(bodyOf);
  const covered = (x, z) => keptBodies.some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
  const lamps = [...reached].map(k => k.split(",").map(Number)).filter(([x, z]) => !covered(x, z) && (x * 5 + z * 7 + 1000 * LAMP_SPACING) % LAMP_SPACING === 0);
  const ground = {rect: [cx - reach, cz - reach, cx + reach, cz + reach], draw: b => {
    for (let z = Math.max(b.z0, cz - reach); z <= Math.min(b.z1, cz + reach); z++) for (let x = Math.max(b.x0, cx - reach); x <= Math.min(b.x1, cx + reach); x++) {
      const r = Math.hypot(x - cx, z - cz);
      if (r > reach) continue;
      const open = r <= CORE;
      groundTo(b, x, z, target(level, b.groundAt(x, z), r), {top: open ? pickWeighted(SURFACES.cobble, hash3(gen.seed, x, z, 4)) : null, clear: CLEAR});
    }
  }};
  const lampPart = {rect: [cx - CORE, cz - CORE, cx + CORE, cz + CORE], draw: b => { for (const [x, z] of lamps) if (b.inside(x, z)) { b.set(x, level + 1, z, B("fence")); b.set(x, level + 2, z, B("fence")); b.set(x, level + 3, z, ID.lantern); } }};
  return finishPlan(site, [ground, ...itemParts(kept), lampPart], {rect: ground.rect, houses: kept.length, radius: reach, level, layout: []});
}
