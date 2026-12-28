/**
 * The sky ruin: a tall square tower of dark stone with a flared foot, bare of any door. A long ladder climbs its south face to a wide ruined
 * platform at the top: broken pillars, a ring of worn tiles that give way, two chests on a dais and moon glass that shines at night.
 * Seen from far away, it is a thin line with a lamp on top.
 */
import {ID} from "../../../blocks.js";
import {ladderId, slabId, Y_MAX} from "../../kit.js";
import {dryFlatSite} from "../common.js";
import {planFixed, roll, inDisc} from "./shared.js";

/** The tower: half size, and the height range above the ground (the top is capped under the world's lid, see limits.js). */
const HALF = 3, TOWER_HEIGHT = [24, 34], FOOT_HALF = 5, FOOT_HEIGHT = 5;
/** The platform: radius and its thickness. */
const DECK_RADIUS = 7, DECK_THICKNESS = 2;
/** Chance a tower wall cell is mossy, and that a shaft wall cell is missing. */
const MOSSY = 0.25, MISSING = 0.04;
/** Blocks the deck's pillars, glass and lamp need above the tower top. The world has a hard lid (kit.js Y_MAX): the tower is cut short to fit under it. */
const DECK_CLEARANCE = 9;
/** The levelled rectangle (local) and the plan's half size: the rectangle's farthest edge plus the blend of shared.js (BLEND). */
const LEVEL = [-FOOT_HALF - 1, -FOOT_HALF - 1, FOOT_HALF + 1, FOOT_HALF + 1], REACH = 11;

/**
 * Pure function. The tower's height from its seed and the ground level, kept under the world's lid.
 *
 * @example towerHeight(0, 50) // 24
 * @example towerHeight(0, 100) // 17
 */
export const towerHeight = (seed, L) => Math.min(Y_MAX - DECK_CLEARANCE - L, TOWER_HEIGHT[0] + (seed >>> 8) % (TOWER_HEIGHT[1] - TOWER_HEIGHT[0] + 1));

/** Command. The sky ruin's drawing in a frame `f` at ground level L. */
function drawSpire(f, b, {L, seed}) {
  const height = towerHeight(seed, L), topY = L + height;
  const wall = (u, v, y) => { const r = roll(seed, u, v, y, 1); return r < MOSSY ? ID.mossy_brick : r < MOSSY + 0.2 ? ID.slate_tile : ID.basalt_brick; };
  // the flared foot, then the shaft up to the deck
  for (let y = L; y <= L + FOOT_HEIGHT; y++) {
    const h = y - L < FOOT_HEIGHT - 2 ? FOOT_HALF : FOOT_HALF - 1;
    for (let u = -h; u <= h; u++) for (let v = -h; v <= h; v++) f.set(u, y, v, wall(u, v, y));
  }
  for (let y = L + FOOT_HEIGHT + 1; y <= topY; y++) for (let u = -HALF; u <= HALF; u++) for (let v = -HALF; v <= HALF; v++) {
    if (y > L + FOOT_HEIGHT + 2 && Math.max(Math.abs(u), Math.abs(v)) === HALF && !(u === 0 && v === HALF) && roll(seed, u, v, y, 2) < MISSING) continue; // (0, HALF) stays: the ladder's wall
    f.set(u, y, v, wall(u, v, y));
  }
  // the ladder up the south face (a notch through the foot reaches it), through a hatch in the deck; the shaft wall is the wall behind each rung
  f.fill(0, L + 1, HALF + 1, 0, L + FOOT_HEIGHT, FOOT_HALF, 0);
  f.fill(0, L + 1, HALF + 1, 0, topY + DECK_THICKNESS, HALF + 1, ladderId(f.face(2)));
  drawDeck(f, topY, seed);
}

/** Command. The deck on top: a disc of slate with a worn-tile ring, broken pillars, a dais with two chests and glowing moon glass. */
function drawDeck(f, topY, seed) {
  const y = topY + 1;
  for (let u = -DECK_RADIUS; u <= DECK_RADIUS; u++) for (let v = -DECK_RADIUS; v <= DECK_RADIUS; v++) {
    if (!inDisc(u, v, DECK_RADIUS) || (u === 0 && v === HALF + 1)) continue; // (0, HALF + 1) is the hatch of the ladder
    const ring = inDisc(u, v, DECK_RADIUS - 1) && !inDisc(u, v, DECK_RADIUS - 3);
    f.fill(u, y, v, u, y + DECK_THICKNESS - 1, v, ID.basalt_brick);
    f.set(u, y + DECK_THICKNESS - 1, v, ring && !(u === 0 && v > 0) ? ID.crumble_tile : ID.slate_tile);
    if (!inDisc(u, v, DECK_RADIUS - 1) && roll(seed, u, v, y, 3) < 0.5) f.set(u, y + DECK_THICKNESS, v, slabId("stone_brick"));
  }
  const floor = y + DECK_THICKNESS - 1;
  for (const [u, v] of [[-5, -2], [5, -2], [-3, 4], [3, 4], [-5, 2], [5, 2]]) {
    const h = 2 + Math.floor(roll(seed, u, v, y, 4) * 4);
    f.fill(u, floor + 1, v, u, floor + h, v, ID.pillar);
  }
  f.fill(-2, floor + 1, -4, 2, floor + 1, -2, ID.polished);
  f.set(-1, floor + 2, -3, ID.vault_chest); f.set(1, floor + 2, -3, ID.vault_chest);
  f.set(0, floor + 2, -3, ID.moon_glass);
  f.fill(-4, floor + 1, -5, -4, floor + 3, -5, ID.star_marble); f.fill(4, floor + 1, -5, 4, floor + 3, -5, ID.star_marble);
  f.set(0, floor + 5, -4, ID.moon_glass); f.set(0, floor + 4, -4, ID.pillar); f.set(0, floor + 3, -4, ID.pillar); f.set(0, floor + 2, -4, ID.pillar); f.set(0, floor + 1, -4, ID.pillar);
}

/** The sky ruin type. */
export const SPIRE = {
  key: "spire", name: "Sky Ruin", weight: 2, reach: REACH, poi: "skyruin",
  site: (gen, x, z) => { const s = dryFlatSite(gen, x, z, REACH); return s && s.L + TOWER_HEIGHT[0] + DECK_CLEARANCE <= Y_MAX ? s : null; },
  plan: (gen, spec) => planFixed(spec, REACH, LEVEL, drawSpire),
};
