/**
 * The homestead (owner msg 253): a plowland and an apiary on one levelled plot in the country. A fenced field of six rows where a farmer and an ox
 * plow, sow and cut over a three-day cycle (work/scenes.js plays it and changes the rows), a yard with a hay stack, and three straw hives on a bench
 * among flower beds where a beekeeper works. This file is the plan and the drawing; the people and the field's changes are the `homestead` prop.
 *
 * Frame (local u east, v south at rotation 0; origin = the middle of the levelled disc): field cells u -6..5, v -8..-3; fence u -11..10, v -10..2
 * with a gate at u 0 on the south side; yard to the south.
 */
import {ID} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {makeFrame, levelTerrain, discTarget} from "../structures/kit.js";
import {stageKeys} from "../gaps/larder/blockdefs.js";
import {ROWS, LENGTH, CYCLE_DAYS} from "./rules.js";

/** Radius of the flat disc, the blend back into the land, and the sky clearing height. The fence corners lie 15 blocks from the middle. */
export const PLATEAU = 16, BLEND = 4, CLEAR_ABOVE = 20;
/** Blocks from the middle that a plan reaches. */
export const HOMESTEAD_REACH = PLATEAU + BLEND;
/** Crops a plowland grows (the ones that have a block per growth stage). */
const CROPS = ["wheat", "carrot", "potato"];
const SALT = 7090;
/** Local cell of the field's first cell (row 0, cell 0); rows run along u, one row per v. */
const FIELD_U = -6, FIELD_V = -8;
/** The fence: [u0, v0, u1, v1], and the gate's u on the v1 side. */
const FENCE = [-11, -10, 10, 2], GATE_U = 0;
/** Local [u, v] of the three hives (on a plank bench at v = 5) and of the flower beds the bees fly to. */
const HIVES = [[3, 5], [5, 5], [7, 5]], PATCHES = [[3, 8], [7, 9], [11, 5]];
/** Where the beekeeper stands to open a hive: blocks in front (north, -v) of it. */
const STAND_OFF = 1.6;
/** Flowers of the beds, repeated along a bed. */
const FLOWERS = [ID.flower_bluebell, ID.flower_sunpoppy, ID.flower_pinkwhorl];
/** Tunics of the farmer, by seed. */
const TUNICS = ["#7a8a3a", "#8a5a2a", "#3a6a8a"];

/**
 * Command. Draws the homestead: the field (the state the plan starts in is young crops; the prop moves it on from the world clock), the fence and
 * gate, the yard with hay, the bench of hives and the flower beds, and emits the `homestead` prop with everything it needs in world coordinates.
 *
 * @param {object} b - column builder @param {object} f - frame @param {number} L - ground level @param {() => number} r - seeded random
 */
function drawHomestead(b, f, L, r) {
  const crop = CROPS[Math.floor(r() * CROPS.length)], young = ID[stageKeys(crop)[1]], tunic = TUNICS[Math.floor(r() * TUNICS.length)];
  const [u0, v0, u1, v1] = FENCE, fieldU1 = FIELD_U + LENGTH - 1, fieldV1 = FIELD_V + ROWS - 1;
  f.fill(FIELD_U, L, FIELD_V, fieldU1, L, fieldV1, ID.tilled);
  f.fill(FIELD_U, L + 1, FIELD_V, fieldU1, L + 1, fieldV1, young);
  f.fill(u0, L + 1, v0, u1, L + 1, v0, ID.fence); f.fill(u0, L + 1, v1, u1, L + 1, v1, ID.fence);
  f.fill(u0, L + 1, v0, u0, L + 1, v1, ID.fence); f.fill(u1, L + 1, v0, u1, L + 1, v1, ID.fence);
  f.mb("gate_oak", GATE_U, L + 1, v1, 0);
  f.fill(-9, L + 1, 5, -8, L + 2, 5, ID.hay_bale); f.set(-9, L + 3, 5, ID.hay_bale); f.set(-8, L + 1, 7, ID.barrel);
  const bench = [HIVES[0][0] - 1, HIVES.at(-1)[0] + 1];
  f.fill(bench[0], L + 1, 5, bench[1], L + 1, 5, ID.oak_planks);
  for (const [u, v] of HIVES) f.set(u, L + 2, v, ID.beehive);
  PATCHES.forEach(([u, v], k) => { for (let d = -1; d <= 1; d++) f.set(u + d, L + 1, v, FLOWERS[(k + d + 3) % FLOWERS.length]); });
  const wx = (u, v) => f.wx(u, v), wz = (u, v) => f.wz(u, v);
  const U = [wx(1, 0) - wx(0, 0), wz(1, 0) - wz(0, 0)], V = [wx(0, 1) - wx(0, 0), wz(0, 1) - wz(0, 0)];
  const corner = [wx(FIELD_U, FIELD_V) + 0.5 - (U[0] + V[0]) / 2, wz(FIELD_U, FIELD_V) + 0.5 - (U[1] + V[1]) / 2];
  f.prop("homestead", 0, L + 1, 0, {
    crop, tunic, phase: Math.floor(r() * 1000),
    field: {origin: corner, u: U, v: V, y: L, offset: Math.floor(r() * CYCLE_DAYS)},
    gate: [wx(GATE_U, v1 + 1) + 0.5, wz(GATE_U, v1 + 1) + 0.5],
    hives: HIVES.map(([u, v]) => [wx(u, v), L + 2, wz(u, v)]),
    stands: HIVES.map(([u, v]) => [wx(u, v - STAND_OFF) + 0.5, wz(u, v - STAND_OFF) + 0.5]),
    patches: PATCHES.map(([u, v]) => [wx(u, v), L + 1, wz(u, v)]),
    home: [wx(5, 3) + 0.5, wz(5, 3) + 0.5],
  });
}

/**
 * Query. Plans a homestead.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L: number}} spec - middle and ground level
 * @returns {{rect: number[], parts: object[], kind: string, centre: number[], radius: number}}
 */
export function planHomestead(gen, {x, z, L}) {
  const seed = hash3(gen.seed, x, z, SALT), rect = [x - HOMESTEAD_REACH, z - HOMESTEAD_REACH, x + HOMESTEAD_REACH, z + HOMESTEAD_REACH], rot = seed & 3;
  const draw = b => {
    levelTerrain(b, discTarget(x, z, L, PLATEAU, BLEND), CLEAR_ABOVE);
    drawHomestead(b, makeFrame(b, x, z, rot), L, rng(seed));
  };
  return {rect, parts: [{rect, draw}], kind: "homestead", centre: [x, z], radius: HOMESTEAD_REACH};
}
