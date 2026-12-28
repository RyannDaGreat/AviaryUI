/**
 * Home specs: turns a style's vocabulary (the walls, roofs, doors and habits of one kind of village) and a size into one `drawHome` spec,
 * deciding storeys, roof, and additions up front so the lot knows how much room the house needs. Pure of its random stream.
 */
import {pick} from "../kit.js";
import {storeyShapes, ladderFits, STOREY} from "./homes.js";

/** Chance that a pitched roof runs across the house (ridge along its width) instead of along its depth. */
const CROSS_RIDGE_CHANCE = 0.3;
/** Roof kinds of a pitched roof on a square-ish small house: a pyramid reads better than a gable. */
const HIP_MAX_HW = 1;
/** A house this wide or wider may take a lean-to. */
const LEANTO_MIN_D = 5;

/**
 * Pure function. A weighted pick from `[[value, weight], ...]` using a random float.
 *
 * @example weighted([["a", 1], ["b", 3]], 0.9) // "b"
 * @example weighted([["a", 1], ["b", 3]], 0.1) // "a"
 */
export function weighted(table, r) {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let t = r * total;
  for (const [v, w] of table) { if (t < w) return v; t -= w; }
  return table[table.length - 1][0];
}

/**
 * Pure function of the random stream. One home spec.
 *
 * @param {() => number} rnd - random floats
 * @param {{hw: number, d: number, L: number}} size - ground half width, depth, floor y
 * @param {object} v - vocabulary: walls [[main, upper], ...], beams, floors, doors, panes, roofs [[{kind, family, deck?, rim?}, weight], ...], storeys [[n, weight], ...],
 *   modes [[mode, weight], ...] (storeyShapes modes), chimney, balcony, stairs, leanTo, flowers: chances 0..1; stilts; spawns
 * @returns {object} drawHome spec with `margins` {l, r, f, b}: extra cells the house wants beside it
 */
export function homeSpec(rnd, {hw, d, L}, v) {
  const walls = pick(v.walls, Math.floor(rnd() * 1000));
  let n = weighted(v.storeys, rnd());
  let shapes = storeyShapes(hw, d, n, weighted(v.modes ?? [["plain", 1]], rnd()), Math.floor(rnd() * 4294967296));
  if (n > 1 && !ladderFits(shapes)) shapes = storeyShapes(hw, d, n, "plain");
  if (n > 1 && !ladderFits(shapes)) { n = 1; shapes = storeyShapes(hw, d, 1, "plain"); } // a house too small for a ladder column keeps one storey
  let roof = {...weighted(v.roofs, rnd())};
  if (roof.kind === "gable" && rnd() < CROSS_RIDGE_CHANCE) roof.kind = "gableX";
  if (roof.kind === "gable" && hw <= HIP_MAX_HW) roof.kind = "hip";
  if (roof.kind === "gable" && d <= 2 * hw + 1) roof.kind = "hip"; // a square plan gets a pyramid
  const stairsWanted = n > 1 && rnd() < (v.stairs ?? 0);
  const stairs = stairsWanted ? (2 * hw + 1 >= STOREY + 3 && rnd() < 0.5 ? "front" : d >= STOREY + 3 ? "side" : null) : null;
  const leanTo = !stairs && d >= LEANTO_MIN_D && rnd() < (v.leanTo ?? 0), balcony = n > 1 && !stairs && rnd() < (v.balcony ?? 0);
  const spec = {
    L, hw, d, storeys: n, shapes, walls, beam: pick(v.beams, Math.floor(rnd() * 1000)), floor: pick(v.floors, Math.floor(rnd() * 1000)),
    pane: pick(v.panes, Math.floor(rnd() * 1000)), door: pick(v.doors, Math.floor(rnd() * 1000)), roof, variant: Math.floor(rnd() * 3),
    chimney: roof.kind !== "flat" ? rnd() < (v.chimney ?? 0) : rnd() < (v.chimney ?? 0) / 2, balcony, stairs, leanTo, flowers: rnd() < (v.flowers ?? 0), stilts: !!v.stilts,
    stairFamily: v.stairFamily, spawns: rnd() < (v.spawnChance ?? 0.5) ? 1 : 0,
  };
  spec.margins = marginsOf(spec);
  return spec;
}

/**
 * Pure function. The free cells a home wants beside its walls: left (a chimney), right (a lean-to or a side stair), front (a balcony), back.
 *
 * @example marginsOf({chimney: true, leanTo: false, stairs: "side", balcony: false}) // {l: 1, r: 1, f: 0, b: 0}
 * @example marginsOf({chimney: false, leanTo: true, stairs: null, balcony: true}) // {l: 0, r: 3, f: 1, b: 0}
 * @example marginsOf({balcony: true, shapes: [{v0: 0}, {v0: -1}]}) // {l: 0, r: 0, f: 2, b: 0}  (the balcony stands one row beyond the storey it is on, and that storey hangs one row out)
 * @example marginsOf({shapes: [{v0: 0}, {v0: -1}]}) // {l: 0, r: 0, f: 1, b: 0}  (a jetty hangs its upper storeys one row out over the front)
 */
export const marginsOf = s => {
  const shapes = s.shapes ?? [], overhang = -Math.min(0, ...shapes.map(sh => sh.v0)), balconyReach = s.balcony ? 1 - (shapes[1]?.v0 ?? 0) : 0;
  return {l: s.chimney ? 1 : 0, r: s.leanTo ? 3 : s.stairs === "side" ? 1 : 0, f: Math.max(overhang, balconyReach, s.stairs === "front" ? 1 : 0), b: 0};
};
