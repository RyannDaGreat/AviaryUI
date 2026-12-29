/**
 * Lantern City: a district of glass towers on a street grid that grew around the Great Lantern, a tall lamp tower on a round plaza in the
 * middle. Around it: the Galleria mall (working escalators, themed shops), rings of glass towers with open lobbies and elevators, a bank, market, offices, flats and a restaurant inside, a roof garden on top,
 * mid-rise blocks, rows of three-storey shops and gardens, with paved streets, sidewalks and lamp posts.
 *
 * Geometry: street lines run every PITCH blocks, half a pitch off the middle, so block (0, 0) sits in the centre between four streets.
 * Block (bi, bj) is the BLOCK_SIZE square centred (bi * PITCH, bj * PITCH) from the middle.
 */
import {ID} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {drawFlagpole, flagRow} from "../flags/blocks.js";
import {makeFrame, levelTerrain, discTarget, pick} from "./kit.js";
import {SHOP_KEYS} from "../trades.js";
import {houseSpec, drawOneHouse} from "./town.js";
import {cityRowKind, CITY_ROW_SHOPS} from "../shops/placement.js";
import {lookFor} from "../doors/palettes.js";
import {planStore, storeSide} from "../superstore/index.js";
import {drawStreetMarket} from "./citymarket.js";
import {cityCharacter, towerFloors, crownOf} from "./skyline.js";
import {drawAquarium, aquariumView} from "./aquarium.js";
import {drawTower, drawMall, drawGreatLantern, drawCityGarden, floorsFor, mallArcadeView, TOP_LIMIT, STOREY} from "./citybuildings.js";

/** Street spacing, half width of a block (blocks are 2 * this + 1 wide) and half width of a street (5 wide: kerb, two lanes, kerb). */
export const PITCH = 22, BLOCK_HALF = 8, STREET_HALF = 2;
/** Where a visitor stands to watch the street: on the street one street line east of the middle, this many blocks of PITCH south of it (mid-block, between two crossings), looking north, a little up. */
const STREET_VIEW_BLOCKS = 2, STREET_VIEW_PITCH = 0.05;
/** The street air the view looks at: this high above the street and this far ahead (blocks), with the towers on both sides. */
const STREET_FOCUS_HEIGHT = 8, STREET_FOCUS_AHEAD = 30;
/** The district has blocks out to this many pitches from the middle (the mask is a rounded square). */
export const RADIUS_BLOCKS = 3, ROUND_OFF = 0.45;
/** Flat disc radius, terrain blend width, and sky clearing height. */
export const PLATEAU = 90, BLEND = 14, CLEAR_ABOVE = 70;
/** Lamp posts stand every LAMP_SPACING blocks along a sidewalk, LAMP_OFFSET blocks after the crossing. */
const LAMP_SPACING = 11, LAMP_OFFSET = 5;
/** Taller towers near the middle: wanted storeys by block ring (distance in blocks from the Great Lantern block). */
/** A midrise block has this share of the floors its place would give a tower, and never fewer than MIDRISE_MIN. */
const MIDRISE_SHARE = 0.5, MIDRISE_MIN = 3;
const PIERS = ["basalt_brick", "chalk_brick", "deep_brick", "stone_brick", "slate_tile"];
/** Shares (percent, cumulative) of tower, shop rows and mid-rise blocks among the outer blocks; the rest are gardens. */
const OUTER_SHARES = [40, 65, 80];
/** Height of the Great Lantern in blocks above the plaza (capped by the world lid), and room above it kept clear. */
const LANTERN_HEIGHT = 40, LANTERN_HEADROOM = 14;
/** Shops per row in the shop-row blocks, their half width, and offsets along the row. */
const ROW_SLOTS = [-6, 0, 6], ROW_HALF_WIDTH = 2;
const SALT = 7800;
/** Half width (blocks) of the coaster corridor lane: a track's point stays this near the street's centre line: the bore (2.4 blocks) clears the street's five cells and no more, so a wall cell at the kerb is cleared once the track is 0.1 off. */
const CORRIDOR_HALF = 0.5;
/** The exempt strip of a corridor reaches this far (blocks) past the levelled disc at each end: the bore and its lining reach about 3.6 blocks beyond the track's point (coasters/fit.js boreReach), the test samples lie 2 blocks apart, and a rectangle takes in its last cell. */
const EXEMPT_ENDS = 7;
/** Flagpoles round the Great Lantern plaza (offsets inside its radius 9 disc, clear of the lamps, basins and altar), their height in cells, and the first
 * flags (the rest are picked per city). */
const PLAZA_FLAGS = [[-8, -3], [-8, 3], [8, -3], [8, 3], [-3, -8], [3, -8], [-3, 8], [3, 8]], PLAZA_POLE = 8, PLAZA_FIRST = ["us", "rainbow", "trans"];

/**
 * Pure function. Distance of a coordinate offset from the middle to the centre line of the nearest street.
 *
 * @example streetLineDistance(11) // 0
 * @example streetLineDistance(0) // 11
 * @example streetLineDistance(-11) // 0
 */
export const streetLineDistance = t => Math.abs(t - (Math.round((t - PITCH / 2) / PITCH) * PITCH + PITCH / 2));

/**
 * Pure function. The coaster corridor of a district whose middle is (cx, cz) (owner R234: a coaster may cross a city only through a corridor the city reserves): the east-west street
 * one block row south of the middle (its centre cell is cz + PITCH / 2, so the centre line is at z = cz + PITCH / 2 + 0.5). The street is kept clear of buildings (a block is STREET_HALF + 3 from its centre line), paved and lit, and its air is cleared
 * ROAD_CLEAR blocks high, so a track lifted over that runs along it between the faces of the blocks. `half` is how far (blocks) from the centre line a track's point may be;
 * `exempt` is the strip [x0, z0, x1, z1] over the whole levelled disc (the plateau and its blend) where a track on the centre line is no trespass on the district's parts.
 *
 * @param {number} cx @param {number} cz
 * @returns {{z: number, x0: number, x1: number, half: number, exempt: number[]}} the street's centre line at z, from x0 to x1 (the streets' ends), the half width of the lane, and the exempt strip
 * @example coasterCorridor(0, 0) // {z: 11.5, x0: -76, x1: 76, half: 0.5, exempt: [-111, 8.5, 111, 14.5]}
 */
export const coasterCorridor = (cx, cz) => {
  const reach = (RADIUS_BLOCKS + 0.5) * PITCH, along = Math.floor(Math.sqrt(reach * reach - (PITCH / 2) ** 2));
  const z = cz + PITCH / 2 + 0.5, full = PLATEAU + BLEND;
  return {z, x0: cx - along, x1: cx + along, half: CORRIDOR_HALF, exempt: [cx - full - EXEMPT_ENDS, z - 3, cx + full + EXEMPT_ENDS, z + 3]};
};

/**
 * Pure function. What a cell offset (dx, dz) from the middle is: "road" (kerb-to-kerb inner lanes), "walk" (sidewalk), or null off the streets.
 *
 * @param {number} reach - streets end at this distance from the middle
 * @example streetCell(11, 40, 100) // "road"
 * @example streetCell(13, 40, 100) // "walk"
 * @example streetCell(0, 0, 100) // null
 */
export function streetCell(dx, dz, reach) {
  if (Math.hypot(dx, dz) > reach) return null;
  const d = Math.min(streetLineDistance(dx), streetLineDistance(dz));
  return d < STREET_HALF ? "road" : d === STREET_HALF ? "walk" : null;
}

/**
 * Pure function. A lamp post stands on a sidewalk cell when the cell is mid-block along the street (not at a crossing).
 *
 * @example isCityLamp(13, 5) // true (sidewalk of the x = 11 street, mid-block)
 * @example isCityLamp(13, 11) // false (a crossing)
 */
export function isCityLamp(dx, dz) {
  const walkX = streetLineDistance(dx) === STREET_HALF && streetLineDistance(dz) > STREET_HALF && ((dz % LAMP_SPACING) + LAMP_SPACING) % LAMP_SPACING === LAMP_OFFSET;
  const walkZ = streetLineDistance(dz) === STREET_HALF && streetLineDistance(dx) > STREET_HALF && ((dx % LAMP_SPACING) + LAMP_SPACING) % LAMP_SPACING === LAMP_OFFSET;
  return walkX || walkZ;
}

/**
 * Pure function. The kind of a block from its position and a hash: "lantern" (middle), "mall", "market" (the street market beside the mall), "aquarium" (south of the middle), "garden", "tower", "rows" or "midrise".
 *
 * @param {number} bi - block x index
 * @param {number} bj - block z index
 * @param {number} h - uint32 hash of the block
 * @param {number[]} [mix] - cumulative shares of the outer blocks that are towers, rows and midrises (skyline.js BLOCK_MIXES); the district's own mix
 *
 * @example blockKind(0, 0, 5) // "lantern"
 * @example blockKind(1, 0, 5) // "mall"
 * @example blockKind(-1, 0, 5) // "market"
 * @example blockKind(0, 1, 5) // "aquarium"
 * @example blockKind(1, 1, 5) // "tower"
 */
export function blockKind(bi, bj, h, mix = OUTER_SHARES) {
  const ring = Math.max(Math.abs(bi), Math.abs(bj));
  if (!ring) return "lantern";
  if (bi === 1 && bj === 0) return "mall";
  if (bi === -1 && bj === 0) return "market";
  if (bi === 0 && bj === 1) return "aquarium"; // the block south of the Great Lantern, its front door facing the plaza (aquarium.js)
  if (ring === 1) return "tower";
  const roll = h % 100;
  return roll < mix[0] ? "tower" : roll < mix[1] ? "rows" : roll < mix[2] ? "midrise" : "garden";
}

/** A district has at least this many blocks of shop rows: 6 blocks of 6 shops go along all of the shop kinds (shops/placement.js cityRowKind), so a city has every kind. */
const MIN_ROW_BLOCKS = 6;

/**
 * Query. The blocks (as "bi,bj") of a district that are shop rows: those the dice made, and as many more outer blocks (in reading order) as it takes
 * to reach MIN_ROW_BLOCKS.
 */
function rowBlockCells(gen, cx, cz, mix) {
  const rows = new Set(), spare = [];
  for (let bj = -RADIUS_BLOCKS; bj <= RADIUS_BLOCKS; bj++) for (let bi = -RADIUS_BLOCKS; bi <= RADIUS_BLOCKS; bi++) {
    if (Math.hypot(bi, bj) > RADIUS_BLOCKS + ROUND_OFF || Math.max(Math.abs(bi), Math.abs(bj)) < 2) continue;
    const kind = blockKind(bi, bj, hash3(gen.seed, cx + bi * PITCH, cz + bj * PITCH, SALT) >>> 3, mix);
    if (kind === "rows") rows.add(`${bi},${bj}`); else spare.push(`${bi},${bj}`);
  }
  for (const key of spare) if (rows.size < MIN_ROW_BLOCKS) rows.add(key);
  return rows;
}

/** Command. Draws the streets of a district into a column: paving, sidewalks, lamp posts. */
function drawStreets(gen, b, cx, cz, L, reach) {
  for (let z = Math.max(b.z0, cz - reach); z <= Math.min(b.z1, cz + reach); z++) for (let x = Math.max(b.x0, cx - reach); x <= Math.min(b.x1, cx + reach); x++) {
    const kind = streetCell(x - cx, z - cz, reach);
    if (!kind) continue;
    b.set(x, L, z, kind === "walk" ? ID.chalk_brick : gen.hashAt(x, L, z, 5) % 4 ? ID.basalt_brick : ID.deep_brick);
    b.fill(x, L + 1, z, x, L + 8, z, 0, id => id !== 0);
    if (isCityLamp(x - cx, z - cz)) { b.fill(x, L + 1, z, x, L + 4, z, ID.fence); b.set(x, L + 5, z, ID.lantern); }
  }
}

/** Blocks of clear air kept above the paving of every street (cars are up to 4 tall with a roof sign; shop awnings and signs used to hang into the lanes). */
const ROAD_CLEAR = 6;

/**
 * Command. Clears the air over the road cells of the streets, after the blocks are drawn: a shop awning or a sign that leans out over the paving is cut at the kerb. Sidewalks keep theirs.
 *
 * @param {object} b - column builder
 */
function clearRoads(b, cx, cz, L, reach) {
  for (let z = Math.max(b.z0, cz - reach); z <= Math.min(b.z1, cz + reach); z++) for (let x = Math.max(b.x0, cx - reach); x <= Math.min(b.x1, cx + reach); x++) {
    if (streetCell(x - cx, z - cz, reach) === "road") b.fill(x, L + 1, z, x, L + ROAD_CLEAR, z, 0, id => id !== 0);
  }
}

/** Command. A three-storey shop row block: lawn courtyard with a row of shops along the north and south edges. `rowIdx` counts the shop row blocks of the city: they go along the list of shop kinds in turn (shops/placement.js), so a city has every kind. */
function drawShopRows(gen, b, f, L, seed, rowIdx) {
  drawCityGarden(b, f, L, seed);
  const r = rng(seed), look = lookFor("city", seed);
  let slot = 0;
  for (const [turns, v] of [[0, -BLOCK_HALF], [2, BLOCK_HALF]]) for (const u of ROW_SLOTS) {
    const spec = {...houseSpec(r, ROW_HALF_WIDTH, cityRowKind(rowIdx, slot++).key, 1, look), floors: 3, roof: null, L};
    drawOneHouse(makeFrame(b, f.wx(u, v), f.wz(u, v), (f.rot + turns) & 3), spec);
  }
}

/**
 * Query. Plans a Lantern City district.
 *
 * @param {object} gen - terrain generator (seed, hashAt)
 * @param {{x: number, z: number, L: number, store?: boolean, cell?: number}} spec - middle and ground level; `store` adds the Nookery superstore (cell: size of the grid cell, for the side)
 * @returns {{rect: number[], parts: object[], centre: number[], radius: number, level: number, kind: string, slots: object}}
 */
export function planCity(gen, spec) {
  const {x: cx, z: cz, L} = spec, full = PLATEAU + BLEND, reach = (RADIUS_BLOCKS + 0.5) * PITCH;
  let rect = [cx - full, cz - full, cx + full, cz + full];
  const parts = [];
  parts.push({rect, draw: b => levelTerrain(b, discTarget(cx, cz, L, PLATEAU, BLEND), CLEAR_ABOVE)});
  parts.push({rect: [cx - reach, cz - reach, cx + reach, cz + reach], draw: b => drawStreets(gen, b, cx, cz, L, reach)});
  const lanternHeight = Math.min(LANTERN_HEIGHT, TOP_LIMIT - L - LANTERN_HEADROOM);
  const character = cityCharacter(hash3(gen.seed, cx, cz, SALT), PIERS.length), rowCells = rowBlockCells(gen, cx, cz, character.mix);
  let rowBlocks = 0;
  const flags = flagRow(hash3(gen.seed, cx, cz, SALT), PLAZA_FLAGS.length, PLAZA_FIRST); // the plaza's flags: the lantern block is the middle block (bi = bj = 0), drawn from this very seed below
  const shopKinds = new Set(); // the shop kinds of the district's shop row blocks
  const blocks = []; // what each block is, for the variety measurement (tests/variety295.mjs): {bi, bj, kind, floors, hw, pier}
  for (let bj = -RADIUS_BLOCKS; bj <= RADIUS_BLOCKS; bj++) for (let bi = -RADIUS_BLOCKS; bi <= RADIUS_BLOCKS; bi++) {
    if (Math.hypot(bi, bj) > RADIUS_BLOCKS + ROUND_OFF) continue;
    const bx = cx + bi * PITCH, bz = cz + bj * PITCH, seed = hash3(gen.seed, bx, bz, SALT), kind = rowCells.has(`${bi},${bj}`) ? "rows" : blockKind(bi, bj, seed >>> 3, character.mix);
    const pad = BLOCK_HALF + 3, brect = [bx - pad, bz - pad, bx + pad, bz + pad], ring = Math.max(Math.abs(bi), Math.abs(bj));
    const pier = pick(PIERS, seed >>> 5), shop = (seed >>> 9) & 1 ? pick(SHOP_KEYS, seed >>> 11) : null;
    const frame = b => makeFrame(b, bx, bz, 0);
    let draw, tower = null;
    if (kind === "lantern") draw = b => {
      const f = frame(b);
      drawGreatLantern(f, L, lanternHeight);
      const designs = flagRow(seed, PLAZA_FLAGS.length, PLAZA_FIRST); // no design twice round the plaza
      PLAZA_FLAGS.forEach(([u, v], i) => drawFlagpole((pu, py, pv, id) => f.set(pu, py, pv, id), ID, u, L + 1, v, PLAZA_POLE, designs[i]));
    };
    else if (kind === "mall") draw = b => drawMall(b, frame(b), {L, pier, themes: [0, 1, 2, 3, 4, 5].map(i => pick(SHOP_KEYS, (seed >>> 3) + i * 7))});
    else if (kind === "aquarium") draw = b => drawAquarium(b, frame(b), {L, seed});
    else if (kind === "garden") draw = b => drawCityGarden(b, frame(b), L, seed);
    else if (kind === "market") draw = b => drawStreetMarket(b, frame(b), L, seed);
    else if (kind === "rows") { const rowIdx = rowBlocks++; draw = b => drawShopRows(gen, b, frame(b), L, seed, rowIdx); for (let i = 0; i < CITY_ROW_SHOPS; i++) shopKinds.add(cityRowKind(rowIdx, i).key); }
    else {
      const wanted = towerFloors(character, bi, bj, seed >>> 13), floors = floorsFor(L, kind === "midrise" ? Math.max(MIDRISE_MIN, Math.round(wanted * MIDRISE_SHARE)) : wanted);
      const hw = character.hwBase + ((seed >>> 15) & 1), towerPier = PIERS[character.piers[(seed >>> 5) & 1]], crown = crownOf(seed >>> 7);
      draw = b => drawTower(gen, frame(b), {L, hw, floors, pier: towerPier, shop, seed, crown});
      tower = {floors, hw, pier: towerPier, crown: crown.kind};
    }
    blocks.push({bi, bj, kind, ...tower});
    parts.push({rect: brect, draw});
  }
  parts.push({rect: [cx - reach, cz - reach, cx + reach, cz + reach], draw: b => clearRoads(b, cx, cz, L, reach)}); // after the blocks: nothing hangs into a lane
  parts.push({rect: [cx, cz, cx, cz], draw: b => b.prop("poi", cx + 0.5, L + 1, cz + 0.5, {type: "city", name: `${gen.regionName(gen.regionAt(cx, cz).region).split(" ")[0]} City`})});
  let storeView = null, storeViews = null;
  if (spec.store) { // the Nookery superstore beside the district (superstore/)
    const store = planStore(gen, {cx, cz, L, side: storeSide(cx, spec.cell, gen.era)});
    if (store) { storeView = store.view; storeViews = {basement: store.basementView, seam: store.seamView}; parts.push(...store.parts); rect = [Math.min(rect[0], store.rect[0]), Math.min(rect[1], store.rect[1]), Math.max(rect[2], store.rect[2]), Math.max(rect[3], store.rect[3])]; }
  }
  const launch = {x: cx + (RADIUS_BLOCKS + 1) * PITCH, z: cz, radius: PITCH / 2};
  const arcadeView = mallArcadeView(cx + PITCH, cz, L), aquarium = aquariumView(cx, cz + PITCH, L), streetView = {x: cx + PITCH / 2 + 0.5, y: L + 1, z: cz + STREET_VIEW_BLOCKS * PITCH + 0.5, yaw: 0, pitch: STREET_VIEW_PITCH, focus: {at: [cx + PITCH / 2 + 0.5, L + STREET_FOCUS_HEIGHT, cz + STREET_VIEW_BLOCKS * PITCH - STREET_FOCUS_AHEAD], size: 3}};
  return {rect, parts, centre: [cx, cz], radius: full, level: L, kind: "city", corridor: coasterCorridor(cx, cz), flags, culture: "market", slots: {launch}, storey: STOREY, storeView, storeViews, arcadeView, aquariumView: aquarium, streetView, shopKinds: [...shopKinds], blocks};
}
