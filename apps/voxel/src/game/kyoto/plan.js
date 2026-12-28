/**
 * Kyoto, a Kyoto-style old town with a hill of a thousand gates (a natural structure kind, "kyoto", new worlds only: ERA_KYOTO). One plan is one district, 160 blocks wide and
 * 270 deep, drawn in a frame turned a hashed quarter turn (layout.js says what lies where): the town at the south, the hill with its serpentine path of 1000 vermilion
 * gates in the middle and the temple terrace on top. The plan levels ground like every other site (structures/kit.js levelTerrain): the whole district stands on one plateau that
 * blends into the land over BLEND blocks, filled to solid ground (fillToGround) so nothing hovers, on a dry, fairly level site that has the room to stand clear of the other kinds.
 * Built of existing blocks only; its thousand people are spawn points (folk.js).
 *
 * Notes (notes.js) are the district's few words. `forcedKyoto` makes the same district at a chosen spot for tests and demos.
 */
import {hash3} from "../noise.js";
import {SEA} from "../constants.js";
import {atLeast, ERA_KYOTO} from "../world/era.js";
import {makeFrame, levelTerrain, localRect, rotateOffset, growRect} from "../structures/kit.js";
import {CLAIM_MARGIN} from "../structures/claims.js";
import {touchesGymSite} from "../structures/gymsites.js";
import {touchesFixedSiteIn} from "../universe/fixedboxes.js";
import {touchesParts, poiPart, siteRng, medianOf} from "../structures/finds/common.js";
import {BIOME} from "../biomes.js";
import {KYOTO_GRID, MARGIN, HALF_U, V_FRONT, V_BACK, TALLEST, GATE_ROWS, hillRise, ROW0_V, SHRINE_AT, GARDEN_BOX, GROVE_BOX, CASTLE_AT} from "./layout.js";
import {P} from "./palette.js";
import {drawRow, drawFoot, drawTerrace} from "./hill.js";
import {slotsOf, ROWS, drawHouse, drawStreets, drawCanal, drawShrine, drawGarden, drawGrove, drawCastle, drawMarket} from "./town.js";
import {crowdSpots} from "./folk.js";
import {NOTE_SPOTS, notesOf} from "./notes.js";
import {drawBar, drawTable, BAR_AT, BAR_W, BAR_D, TABLE_AT, TABLE_LEN, TABLE_ROOF} from "./nook.js";
import {drawTree} from "./trees.js";

/**
 * Ground samples of a site: a grid over the district in local u and v. A site is good when the land is dry everywhere, at most MAX_BAD samples are canyon, island or landmark
 * ground (the plateau fills them), at most MAX_OFF samples are more than NEAR_LEVEL from the median ground and none more than MAX_DEPTH (the plateau cuts or fills
 * that much, and the skirt blends it into the land). Measured over 400 random anchors of the sample world: about one in twenty passes, so a cell of the grid finds a site in its 30 tries about three times in four.
 */
const SAMPLE_U = [-HALF_U, -60, -30, 0, 30, 60, HALF_U], SAMPLE_V = [V_BACK, -170, -130, -90, -50, -10, 20, V_FRONT];
/** The samples taken first (all are also in the grid above). */
const SCREEN = [[-HALF_U, V_BACK], [HALF_U, V_BACK], [-HALF_U, V_FRONT], [HALF_U, V_FRONT], [0, -90]];
export const MAX_BAD = 4, MAX_OFF = 8, NEAR_LEVEL = 9, MAX_DEPTH = 24, DRY_MARGIN = 3;
/** The kinds before Kyoto in structures/kinds.js NATURAL: a district keeps clear of every part of their plans (+ the claim margin), as they are planned without it. Every kind after it yields to Kyoto. */
export const KEEP_CLEAR_OF = ["village", "tower", "ruin", "bridge", "shrine", "city", "town", "road"];

/** Query. Whether a district's rectangle is free of the earlier kinds, the Buddy gyms and the fixed sites of the universe. */
const roomAt = (gen, near, rect) => { const grown = growRect(rect, CLAIM_MARGIN + 1); return !touchesGymSite(grown) && !touchesFixedSiteIn(gen.seed, grown) && !KEEP_CLEAR_OF.some(kind => near(kind, grown).some(plan => touchesParts(plan, grown))); };

/** Blocks the plateau blends into the land beyond the district, and the sky cleared over the plateau (trees, water). */
const BLEND = 10, CLEAR_ABOVE = 24;
/** Highest y a plan may reach: structures stop at Y_MAX of kit.js (126); the ground must leave room for the pagoda. */
const MAX_GROUND = 126 - TALLEST - 2;
/** Blocks past a part that its trees and roofs may reach (the part's rectangle is grown by this). */
const PAD = 3;

/** Pure function. The `levelTerrain` target of the district: the town's level L, the hill's steps over it, and a smooth blend into the natural ground outside the box. */
const targetOf = (ox, oz, rot, L) => (x, z, g) => {
  const [u, v] = rotateOffset(x - ox, z - oz, (4 - rot) & 3);
  const d = Math.hypot(Math.max(-HALF_U - u, 0, u - HALF_U), Math.max(V_BACK - v, 0, v - V_FRONT));
  if (d <= 0) return L + hillRise(u, v);
  if (d >= BLEND) return null;
  const t = d / BLEND, s = t * t * (3 - 2 * t);
  return Math.round(L + (g - L) * s);
};

/**
 * Query. The ground survey of a district anchored at (x, z) turned `rot`: its level (the median) when the site is good (see SAMPLE_U), else null.
 *
 * @param {object} gen @param {number} x @param {number} z @param {number} rot
 * @returns {{L: number}|null}
 */
export function siteOf(gen, x, z, rot) {
  const ys = [];
  let bad = 0;
  /** Command (fills `ys`, counts `bad`). Samples one local cell; false when the site is already known to fail (wet ground, or too many bad cells). */
  const sample = (u, v) => {
    const [du, dv] = rotateOffset(u, v, rot), X = x + du, Z = z + dv, p = gen.profile(X, Z), y = gen.surfaceY(X, Z);
    if (p.biome === BIOME.BAY || y < SEA + DRY_MARGIN) return false;
    if (p.canF > 0 || p.isl || p.lm) bad++;
    ys.push(y);
    return bad <= MAX_BAD;
  };
  // the corners and the middle first: most sites fail there (a spread of more than twice MAX_DEPTH puts some sample past MAX_DEPTH of the median), at a tenth of the cost
  for (const [u, v] of SCREEN) if (!sample(u, v)) return null;
  if (Math.max(...ys) - Math.min(...ys) > 2 * MAX_DEPTH) return null;
  for (const v of SAMPLE_V) for (const u of SAMPLE_U) if (!SCREEN.some(([su, sv]) => su === u && sv === v) && !sample(u, v)) return null;
  const L = medianOf(ys);
  if (L > MAX_GROUND || ys.some(y => Math.abs(y - L) > MAX_DEPTH) || ys.filter(y => Math.abs(y - L) > NEAR_LEVEL).length > MAX_OFF) return null;
  return {L};
}

/** Pure function. A part: local rectangle (grown by PAD) -> world rect, with the drawing run in a frame. `top` makes the column tall enough (structures.js structureTop). */
const part = (x, z, rot, L, [u0, v0, u1, v1], top, draw) => ({rect: localRect(x, z, rot, u0 - PAD, v0 - PAD, u1 + PAD, v1 + PAD), top: L + top, draw: b => draw(makeFrame(b, x, z, rot), b)});

/** The ages of the people of the gates: grown-ups (the owner asked for 1000 gay people; children are left out). */
const PEOPLE_AGES = ["adult", "elder"];
/** Command. Puts the people of a list of spots (folk.js) into the frame as spawn points: everyday gnome folk (a couple has one presentation, so it is a same-sex couple), the geisha in their kimono. */
const drawFolk = (f, L, spots) => { for (const s of spots) f.spawn("gnome", s.u, L + s.dy, s.v, s.zone === "geisha" ? {role: "kimono", hat: "none"} : {ages: PEOPLE_AGES, ...(s.presentation ? {presentation: s.presentation, household: s.household} : {})}); };

/** Query. The parts of a district, in draw order: the ground first, then the town, the hill and the temple. */
function partsOf(x, z, rot, L, seed) {
  const spots = crowdSpots(seed), zone = name => spots.filter(s => s.zone === name);
  const rows = Array.from({length: GATE_ROWS}, (_, k) => k), at = (...r) => r;
  const out = [{rect: localRect(x, z, rot, -HALF_U, V_BACK, HALF_U, V_FRONT), top: L + TALLEST, draw: b => levelTerrain(b, targetOf(x, z, rot, L), CLEAR_ABOVE, 4)}];
  const add = (box, top, draw) => out.push(part(x, z, rot, L, box, top, draw));
  add(at(-HALF_U, -27, HALF_U, V_FRONT), 8, f => { drawStreets(f, L); drawCanal(f, L); drawMarket(f, L); });
  ROWS.forEach((row, ri) => { for (const side of [-1, 1]) for (const s of slotsOf(ri, side, 4)) {
    const v0 = Math.min(row.front, row.front + row.dir * (row.depth - 1)), v1 = Math.max(row.front, row.front + row.dir * (row.depth - 1));
    add(at(s.u0 - 1, v0 - 1, s.u0 + s.w, v1 + 1), 14, f => drawHouse(f, L, s, row));
  } });
  add(at(SHRINE_AT[0] - 15, SHRINE_AT[1] - 8, SHRINE_AT[0] + 15, SHRINE_AT[1] + 6), 12, f => drawShrine(f, L, SHRINE_AT[0], SHRINE_AT[1]));
  add(GARDEN_BOX, 14, f => drawGarden(f, L, GARDEN_BOX, seed));
  add(GROVE_BOX, 18, f => drawGrove(f, L, GROVE_BOX, seed));
  add(at(CASTLE_AT[0] - 16, CASTLE_AT[1] - 16, CASTLE_AT[0] + 16, CASTLE_AT[1] + 14), 36, f => drawCastle(f, L, CASTLE_AT[0], CASTLE_AT[1]));
  add(at(-HALF_U, ROW0_V + 4, HALF_U, -24), 14, f => { drawFoot(f, L); for (let u = -76; u <= 76; u += 16) if (Math.abs(u) > 24 && Math.abs(u + 40) > 16) drawTree(f, u, L, ROW0_V + 8 + (u & 3), (u % 7 + 7) / 14, "maple"); });
  for (const k of rows) add(at(-HALF_U, ROW0_V - 6 * k - 3, HALF_U, ROW0_V - 6 * k + 3), k + 12, f => drawRow(f, k, L));
  add(at(-HALF_U, V_BACK, HALF_U, ROW0_V - 6 * GATE_ROWS + 3), TALLEST, f => drawTerrace(f, L));
  add(at(BAR_AT[0] - 1, BAR_AT[1] - 2, BAR_AT[0] + BAR_W + 2, BAR_AT[1] + BAR_D), 12, f => drawBar(f, L));
  add(at(TABLE_AT[0] - 2, TABLE_AT[1] - 3, TABLE_AT[0] + TABLE_LEN + 1, TABLE_AT[1] + 3), TABLE_ROOF + 2, f => drawTable(f, L));
  // the notes: a story block at each spot (the text is in the plan's table, notes.js)
  for (const [u, dy, v] of NOTE_SPOTS) add(at(u, v, u, v), dy + 1, f => f.set(u, L + dy, v, P.note));
  // the people: one part per zone (a thousand records in all)
  for (const k of rows) add(at(-HALF_U, ROW0_V - 6 * k - 3, HALF_U, ROW0_V - 6 * k + 3), k + 12, f => drawFolk(f, L, spots.filter(s => s.zone === "row" && s.v >= ROW0_V - 6 * k - 3 && s.v <= ROW0_V - 6 * k + 3)));
  add(at(-HALF_U, -27, HALF_U, V_FRONT), 8, f => drawFolk(f, L, [...zone("street"), ...zone("garden"), ...zone("geisha")]));
  add(at(-HALF_U, V_BACK, HALF_U, ROW0_V - 6 * GATE_ROWS + 3), TALLEST, f => drawFolk(f, L, zone("temple")));
  return out;
}

/** Query. The plan of a district at a site: `view` is the arrival (the south end of the main road, looking north up it to the hill). */
function makePlan(gen, x, z, rot, L) {
  const seed = hash3(gen.seed, x, z, KYOTO_GRID.salt + 1);
  const rects = [[-HALF_U, V_BACK, HALF_U, V_FRONT]].map(([u0, v0, u1, v1]) => localRect(x, z, rot, u0, v0, u1, v1));
  const [du, dv] = rotateOffset(0, 30, rot), north = rotateOffset(0, -1, rot);
  return {kind: "kyoto", type: "kyoto", name: "Kyoto", pure: false, rect: rects[0], centre: [x + rotateOffset(0, -70, rot)[0], z + rotateOffset(0, -70, rot)[1]], radius: 110, L, rot, spec: {x, z, rot, L, seed},
    view: {x: x + du + 0.5, y: L + 1, z: z + dv + 0.5, yaw: Math.atan2(-north[0], -north[1]), pitch: 0.12},
    parts: [...partsOf(x, z, rot, L, seed), poiPart(x, L + 1, z, "wonder", "Kyoto")], notes: notesOf(x, z, L, rot, NOTE_SPOTS)};
}

/**
 * Query. The natural plan of one cell of the Kyoto grid, or null (always null in a world older than ERA_KYOTO).
 *
 * @param {object} gen @param {number} ix @param {number} iz - cell @param {Function} near - plans of earlier kinds touching a rectangle
 */
function planCell(gen, ix, iz, near) {
  if (!atLeast(gen, ERA_KYOTO)) return null;
  const g = KYOTO_GRID, rnd = siteRng(gen.seed, ix, iz, g.salt);
  if (rnd() >= g.chance) return null;
  const span = g.cell - 2 * MARGIN;
  for (let t = 0; t < g.tries; t++) {
    const x = ix * g.cell + MARGIN + Math.floor(rnd() * (span + 1)), z = iz * g.cell + MARGIN + Math.floor(rnd() * (span + 1)), rot = Math.floor(rnd() * 4);
    const rect = localRect(x, z, rot, -HALF_U, V_BACK, HALF_U, V_FRONT);
    const site = siteOf(gen, x, z, rot);
    if (site && roomAt(gen, near, rect)) return makePlan(gen, x, z, rot, site.L);
  }
  return null;
}

/** The natural kind for structures/kinds.js (after every kind it keeps clear of, so no older plan moves). `tall`: the hill and the pagoda make the column taller (structures.js structureTop). */
export const KYOTO_KIND = {name: "kyoto", cell: KYOTO_GRID.cell, tall: true, plan: planCell};

/**
 * Query. A Kyoto forced at a spot (tests, demos): `{x, z, rot?}`; the ground level is the median of the site survey.
 *
 * @param {object} gen @param {{x: number, z: number, rot?: number}} req @param {number} L - ground level at (x, z) when the survey finds none
 */
export function forcedKyoto(gen, req, L) {
  const rot = req.rot ?? 0, ys = SAMPLE_V.flatMap(v => SAMPLE_U.map(u => { const [du, dv] = rotateOffset(u, v, rot); return gen.surfaceY(req.x + du, req.z + dv); }));
  return makePlan(gen, req.x, req.z, rot, req.L ?? medianOf(ys) ?? L);
}
export {KYOTO_GRID};
