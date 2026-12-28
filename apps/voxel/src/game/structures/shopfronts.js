/**
 * The Shopfront Street (shopfronts295): two market streets and a fair row, a front of every shop role in turn, made to walk along. It is a forced place only (a Demos
 * entry, tests/shopfronts.mjs): the towns, villages, markets, camps and fairs of the world draw their own fronts through the same code (shops/fronts.js).
 *
 * Layout (x east, z south, the middle (0, 0)): four rows of fronts at a pitch of PITCH blocks, front rows facing each other across two streets of pavers. Row 0 and 1 face
 * each other (the market and village fronts), row 2 and 3 do (the city fronts and the fair booths). Rows 0 to 2 hold the shop kinds in order, 11 to a row; row 3 the fair roles.
 */
import {ID} from "../blocks.js";
import {hash3} from "../noise.js";
import {makeFrame, levelTerrain, growRect, localRect} from "./kit.js";
import {drawLamp} from "./buildings.js";
import {squareTarget} from "../themepark/plan.js";
import {KINDS} from "../shops/kinds.js";
import {FAIR_ROLE_KEYS, frontSpec, drawFront, LOT, FRONT_CLEAR} from "../shops/fronts.js";

/** Blocks between the middles of two fronts of a row (a lot is 5 wide, the rest is a gap). */
export const PITCH = 6;
/** Half width of the levelled square and the blend back to the land, and the height cleared over it. */
const HALF = 38, BLEND = 9, CLEAR_ABOVE = FRONT_CLEAR + 4;
/** Fronts per row of shop kinds, and the rows: z of the front cell's row, quarter turns (2 faces south, 0 faces north), context. The streets lie between rows 0 and 1, and 2 and 3. */
const PER_ROW = 11;
export const ROWS = [{z: -18, rot: 2, context: "market"}, {z: -9, rot: 0, context: "village"}, {z: 9, rot: 2, context: "city"}, {z: 18, rot: 0, context: "fair"}];
/** The pavers of the two streets: z from and to, between the rows (the queue cells of the front rows lie on them or beside them), and every how many fronts a lamp post stands in the gap between two. */
const STREETS = [[-17, -10], [10, 17]], LAMP_EVERY = 2;
/** Hash salt of the street's fronts. */
const SALT = 7740;

/**
 * Pure function. The fronts of the street: role, row, park position of the front cell (x, z) and turn. one for every shop kind and every fair role.
 *
 * @example streetFronts().length // 39 (30 shop kinds and 9 fair roles)
 * @example streetFronts()[0].role // "bakery"
 */
export function streetFronts() {
  const keys = KINDS.map(k => k.key), lists = [keys.slice(0, PER_ROW), keys.slice(PER_ROW, 2 * PER_ROW), keys.slice(2 * PER_ROW), FAIR_ROLE_KEYS];
  return lists.flatMap((roles, row) => roles.map((role, i) => ({role, row, x: Math.round((i - (roles.length - 1) / 2) * PITCH), z: ROWS[row].z, rot: ROWS[row].rot, context: ROWS[row].context})));
}

/**
 * Query. The plan of the street whose middle is (x, z) on ground level L.
 *
 * @param {object} gen - terrain generator (its seed rolls the fronts) @param {{x: number, z: number, L: number}} o
 * @returns {{kind: string, rect: number[], centre: number[], parts: object[], fronts: object[], view: object}}
 */
export function planShopfronts(gen, {x, z, L}) {
  const fronts = streetFronts(), O = [x, L, z];
  const ground = {rect: [x - HALF - BLEND, z - HALF - BLEND, x + HALF + BLEND, z + HALF + BLEND], draw: b => {
    levelTerrain(b, squareTarget(x, z, L, HALF, BLEND), CLEAR_ABOVE);
    const f = makeFrame(b, x, z, 0);
    for (const [z0, z1] of STREETS) f.fill(-HALF, L, z0, HALF, L, z1, ID.pavers);
    fronts.forEach((fr, i) => { if (i % LAMP_EVERY === 0) drawLamp(f, fr.x + PITCH / 2, L, fr.z + (fr.rot ? 1 : -1)); }); // a lamp in the gap beside the queue cell
  }};
  const parts = [ground, ...fronts.map(fr => ({
    rect: growRect(localRect(x + fr.x, z + fr.z, fr.rot, LOT.u0, LOT.v0, LOT.u1, LOT.v1), 1),
    draw: b => drawFront(makeFrame(b, x + fr.x, z + fr.z, fr.rot), L, frontSpec(fr.role, hash3(gen.seed, x + fr.x, z + fr.z, SALT), fr.context)),
  }))];
  return {kind: "shopfronts", rect: ground.rect, centre: [x, z], parts, fronts, park: {origin: O, L}, view: {x: x - HALF + 0.5, y: L + 2, z: z - 13 + 0.5, yaw: -Math.PI / 2, pitch: 0.05}};
}

/** Query. A forced Shopfront Street at (x, z) on the ground there. */
export const forcedShopfronts = (gen, req, L) => planShopfronts(gen, {x: req.x, z: req.z, L});
