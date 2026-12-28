/**
 * Tokyo, a dense neon district (a natural structure kind, "tokyo", new worlds only: ERA_TOKYO). One plan is one district, 201 blocks square, drawn in a frame turned a hashed
 * quarter turn (layout.js says what lies where): a grid of avenues and lanes with the big scramble crossing in the middle, towers with neon signs and big screens, a konbini, vending
 * machines, a rail viaduct with a station and trains, a lantern alley of tiny bars, a small shrine hidden between two towers and a red-and-white lattice tower in a park.
 *
 * Where it stands: beside Kyoto. A Tokyo is planned only in a cell that holds a Kyoto (the same grid, kyoto/plan.js), a few hundred blocks from it, on a dry, fairly level site that has
 * the room, with the same ground rules as Kyoto's: no Kyoto, no Tokyo. The ground is levelled to one plateau that blends into the land over BLEND blocks (structures/kit.js levelTerrain),
 * filled to solid ground so nothing hovers. Built of existing blocks only; its crowd is spawn points (folk.js). `forcedTokyo` makes the same district at a chosen spot for tests and demos.
 */
import {hash3} from "../noise.js";
import {SEA} from "../constants.js";
import {atLeast, ERA_TOKYO} from "../world/era.js";
import {makeFrame, levelTerrain, localRect, rotateOffset, growRect} from "../structures/kit.js";
import {CLAIM_MARGIN} from "../structures/claims.js";
import {touchesGymSite} from "../structures/gymsites.js";
import {touchesFixedSiteIn} from "../universe/fixedboxes.js";
import {touchesParts, poiPart, siteRng, medianOf} from "../structures/finds/common.js";
import {BIOME} from "../biomes.js";
import {KYOTO_GRID} from "../kyoto/layout.js";
import {MAX_BAD, MAX_OFF, NEAR_LEVEL, MAX_DEPTH, DRY_MARGIN, KEEP_CLEAR_OF as KYOTO_KEEP_CLEAR_OF} from "../kyoto/plan.js";
import {HALF, MARGIN, TALLEST, BLOCK_SPANS, TOWER_AT, TOWER_BLOCK, ALLEY_BLOCK, RAIL_V, TOKYO_GRID, TOWER_H, viewOf} from "./layout.js";
import {tilesOf, drawStreetTile} from "./streets.js";
import {lotsOf, drawLot, roofHeight} from "./buildings.js";
import {drawKonbini} from "./konbini.js";
import {drawTower, drawPlaza} from "./tower.js";
import {drawStation, DECK, DECK_HALF} from "./station.js";
import {drawShrine, ALLEY} from "./shrine.js";
import {drawYokocho} from "./yokocho.js";
import {crowdSpots} from "./folk.js";

/** Ground samples of a site: a grid over the district in local u and v. Passing means the same as Kyoto's (kyoto/plan.js siteOf): dry everywhere, few bad cells, level to within NEAR_LEVEL, never more than MAX_DEPTH from the median. */
const SAMPLE = [-HALF, -50, 0, 50, HALF];
/** The samples taken first (all are also in the grid above). */
const SCREEN = [[-HALF, -HALF], [HALF, -HALF], [-HALF, HALF], [HALF, HALF], [0, 0]];
/** The kinds before Tokyo in structures/kinds.js NATURAL that its district keeps clear of: Kyoto's list, the airport and Kyoto itself. Every kind after it yields to Tokyo. */
export const KEEP_CLEAR_OF = [...KYOTO_KEEP_CLEAR_OF, "airport", "kyoto"];
/** How far from the middle of its Kyoto a Tokyo's anchor lies: at least the two radii and a gap (so the districts do not touch), at most this much farther (so it is "beside" it). */
const KYOTO_RADIUS = 110, GAP = 80, NEAR_BAND = 280;
/** Blocks the plateau blends into the land beyond the district, the sky cleared over the plateau (trees, water), and the margin a part's rectangle is grown by (signs, trees, roofs). */
const BLEND = 10, PAD = 3;
/** The sky cleared over the plateau: the tallest thing and some blocks more, so no tree canopy is left floating when its trunk is cut (a giant tree reaches farther: its canopy beyond this stays). */
const CLEAR_ABOVE = TALLEST + 6;
/** Highest y a plan may reach: structures stop at Y_MAX of kit.js (126); the ground must leave room for the tower. */
const MAX_GROUND = 126 - TALLEST - 2;
/** Blocks on a side of a tile of the streets and of the crowd (a column draws only the tiles it touches). */
const TILE = 25;
/** The mast, parapet and red light above a roof slab (buildings.js drawLot), counted in the part's height. */
const ROOF_GEAR = 8;

/** Pure function. The `levelTerrain` target of the district: the level L inside the box and a smooth blend into the natural ground outside it. */
const targetOf = (ox, oz, rot, L) => (x, z, g) => {
  const [u, v] = rotateOffset(x - ox, z - oz, (4 - rot) & 3);
  const d = Math.hypot(Math.max(Math.abs(u) - HALF, 0), Math.max(Math.abs(v) - HALF, 0));
  if (d <= 0) return L;
  if (d >= BLEND) return null;
  const t = d / BLEND, s = t * t * (3 - 2 * t);
  return Math.round(L + (g - L) * s);
};

/**
 * Query. The ground survey of a district anchored at (x, z) turned `rot`: its level (the median) when the site is good, else null.
 *
 * @param {object} gen @param {number} x @param {number} z @param {number} rot
 * @returns {{L: number}|null}
 */
export function siteOf(gen, x, z, rot) {
  const ys = [];
  let bad = 0;
  /** Command (fills `ys`, counts `bad`). Samples one local cell; false when the site is known to fail (wet ground, or too many bad cells). */
  const sample = (u, v) => {
    const [du, dv] = rotateOffset(u, v, rot), X = x + du, Z = z + dv, p = gen.profile(X, Z), y = gen.surfaceY(X, Z);
    if (p.biome === BIOME.BAY || y < SEA + DRY_MARGIN) return false;
    if (p.canF > 0 || p.isl || p.lm) bad++;
    ys.push(y);
    return bad <= MAX_BAD;
  };
  for (const [u, v] of SCREEN) if (!sample(u, v)) return null;
  if (Math.max(...ys) - Math.min(...ys) > 2 * MAX_DEPTH) return null;
  for (const v of SAMPLE) for (const u of SAMPLE) if (!SCREEN.some(([su, sv]) => su === u && sv === v) && !sample(u, v)) return null;
  const L = medianOf(ys);
  if (L > MAX_GROUND || ys.some(y => Math.abs(y - L) > MAX_DEPTH) || ys.filter(y => Math.abs(y - L) > NEAR_LEVEL).length > MAX_OFF) return null;
  return {L};
}

/** Query. Whether a district's rectangle is free of the earlier kinds, the Buddy gyms and the fixed sites of the universe. */
const roomAt = (gen, near, rect) => { const grown = growRect(rect, CLAIM_MARGIN + 1); return !touchesGymSite(grown) && !touchesFixedSiteIn(gen.seed, grown) && !KEEP_CLEAR_OF.some(kind => near(kind, grown).some(plan => touchesParts(plan, grown))); };

/** Pure function. A part: local rectangle (grown by PAD) -> world rect, with the drawing run in a frame. `top` makes the column tall enough (structures.js structureTop). */
const part = (x, z, rot, L, [u0, v0, u1, v1], top, draw) => ({rect: localRect(x, z, rot, u0 - PAD, v0 - PAD, u1 + PAD, v1 + PAD), top: L + top, draw: b => draw(makeFrame(b, x, z, rot), b)});

/** Command. Puts the people of a list of spots (folk.js) into the frame as spawn points: everyday gnome folk of every age (the village mix). */
const drawFolk = (f, L, spots) => { for (const s of spots) f.spawn("gnome", s.u, L + s.dy, s.v, {}); };

/** Query. The parts of a district, in draw order: the ground first, then the streets, the buildings, the landmarks and the crowd. */
function partsOf(x, z, rot, L, seed) {
  const blocks = BLOCK_SPANS.flatMap((_, i) => BLOCK_SPANS.map((__, j) => lotsOf(i, j, seed)));
  const out = [{rect: localRect(x, z, rot, -HALF, -HALF, HALF, HALF), top: L + CLEAR_ABOVE, draw: b => levelTerrain(b, targetOf(x, z, rot, L), CLEAR_ABOVE, 4)}];
  const add = (box, top, draw) => out.push(part(x, z, rot, L, box, top, draw));
  for (const tile of tilesOf(TILE)) add(tile, 6, f => drawStreetTile(f, L, tile, seed));
  for (const lots of blocks) for (const lot of lots) {
    add([lot.u0 - 1, lot.v0 - 1, lot.u1 + 1, lot.v1 + 1], roofHeight(lot.storeys) + ROOF_GEAR, f => { drawLot(f, L, lot, lots); if (lot.konbini) drawKonbini(f, L, lot); });
  }
  const [tu, tv] = TOWER_AT, [bu0, bu1] = BLOCK_SPANS[TOWER_BLOCK[0]], [bv0, bv1] = BLOCK_SPANS[TOWER_BLOCK[1]];
  add([bu0, bv0, bu1, bv1], TOWER_H + 4, f => { drawPlaza(f, L, [bu0, bv0, bu1, bv1], tu, tv, seed); drawTower(f, L, tu, tv); });
  add([-HALF, RAIL_V - DECK_HALF, HALF, RAIL_V + DECK_HALF], DECK + 20, f => drawStation(f, L));
  add([ALLEY.u0 - 1, ALLEY.v0, ALLEY.u1 + 1, ALLEY.v1], 12, f => drawShrine(f, L));
  const [au0, au1] = BLOCK_SPANS[ALLEY_BLOCK[0]], [av0, av1] = BLOCK_SPANS[ALLEY_BLOCK[1]];
  add([au0, av0, au1, av1], 12, f => drawYokocho(f, L, seed));
  const spots = crowdSpots(seed, blocks);
  for (const tile of tilesOf(TILE)) add(tile, DECK + 4, f => drawFolk(f, L, spots.filter(s => s.u >= tile[0] && s.u <= tile[2] && s.v >= tile[1] && s.v <= tile[3])));
  return out;
}

/** Query. The plan of a district at a site: `view` is the arrival (layout.js viewOf). */
function makePlan(gen, x, z, rot, L) {
  const seed = hash3(gen.seed, x, z, TOKYO_GRID.salt + 1);
  return {kind: "tokyo", type: "tokyo", name: "Tokyo", pure: false, rect: localRect(x, z, rot, -HALF, -HALF, HALF, HALF), centre: [x, z], radius: Math.ceil(HALF * Math.SQRT2), L, rot, spec: {x, z, rot, L, seed},
    view: viewOf(x, z, rot, L), parts: [...partsOf(x, z, rot, L, seed), poiPart(x, L + 1, z, "wonder", "Tokyo")], notes: new Map()};
}

/**
 * Query. The natural plan of one cell of the Kyoto grid, or null: always null before ERA_TOKYO, and null in a cell with no Kyoto. Otherwise the first of TOKYO_GRID.tries anchors
 * (a hashed angle and distance from the Kyoto's middle, a hashed turn) whose site is good and has the room.
 *
 * @param {object} gen @param {number} ix @param {number} iz - cell @param {Function} near - plans of earlier kinds touching a rectangle @param {Function} at - the plan of an earlier kind's cell
 */
function planCell(gen, ix, iz, near, at) {
  if (!atLeast(gen, ERA_TOKYO)) return null;
  const kyoto = at("kyoto", ix, iz);
  if (!kyoto) return null;
  const g = KYOTO_GRID, rnd = siteRng(gen.seed, ix, iz, TOKYO_GRID.salt);
  const lo = KYOTO_RADIUS + Math.ceil(HALF * Math.SQRT2) + GAP;
  for (let t = 0; t < TOKYO_GRID.tries; t++) {
    const a = rnd() * 2 * Math.PI, r = lo + rnd() * NEAR_BAND, rot = Math.floor(rnd() * 4);
    const x = Math.round(kyoto.centre[0] + Math.cos(a) * r), z = Math.round(kyoto.centre[1] + Math.sin(a) * r);
    if (x < ix * g.cell + MARGIN || x > (ix + 1) * g.cell - MARGIN || z < iz * g.cell + MARGIN || z > (iz + 1) * g.cell - MARGIN) continue; // the district stays in the cell
    const rect = localRect(x, z, rot, -HALF, -HALF, HALF, HALF), site = siteOf(gen, x, z, rot);
    if (site && roomAt(gen, near, rect)) return makePlan(gen, x, z, rot, site.L);
  }
  return null;
}

/** The natural kind for structures/kinds.js (right after Kyoto, which it keeps clear of). `tall`: the tower makes the column taller (structures.js structureTop). */
export const TOKYO_KIND = {name: "tokyo", cell: KYOTO_GRID.cell, tall: true, plan: planCell};

/**
 * Query. A Tokyo forced at a spot (tests, demos): `{x, z, rot?, L?}`; the ground level is the median of the site survey.
 *
 * @param {object} gen @param {{x: number, z: number, rot?: number, L?: number}} req @param {number} L - ground level at (x, z) when the survey finds none
 */
export function forcedTokyo(gen, req, L) {
  const rot = req.rot ?? 0, ys = SAMPLE.flatMap(v => SAMPLE.map(u => { const [du, dv] = rotateOffset(u, v, rot); return gen.surfaceY(req.x + du, req.z + dv); }));
  return makePlan(gen, req.x, req.z, rot, req.L ?? medianOf(ys) ?? L);
}
