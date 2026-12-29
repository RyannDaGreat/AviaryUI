/**
 * Market towns. A town is a lattice of streets (a road graph: intersections joined by street edges) with a block of buildings in every
 * mesh: a plaza with a Lantern Shrine in the centre, markets, a night market, a town hall, shops, parks, yards and rows of houses of several kinds.
 * Streets leave the town through gates, where the roads to other towns (roads.js) join them. `planTown` is a pure layout; the returned
 * parts draw themselves into whichever column they touch.
 *
 * Geometry: street lines run every STREET_GAP blocks, offset half a gap from the centre so the middle block (the plaza) sits between
 * four streets. Block (bi, bj) is the 11 x 11 square centred (bi * STREET_GAP, bj * STREET_GAP) from the town centre.
 */
import {ID} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {makeFrame, levelTerrain, pick, discTarget, STEP, turnFacing} from "./kit.js";
import {atLeast, ERA_FACING} from "../world/era.js";
import {drawHouse, HOUSE_HEIGHTS} from "./buildings.js";
import {drawTownhouse, drawPlaza, drawHall, drawMarket, drawPark, drawYard, drawLotYard, drawGate} from "./townparts.js";
import {lookFor, paletteAt} from "../doors/palettes.js";
import {kindsFor, picker, tierOfK, cultureOf, chooseShopSides} from "../shops/placement.js";
import {SEA} from "../constants.js";
import {KIND} from "../shops/kinds.js";
import {festiveOf, festiveParts} from "./finds/festive.js";
import {signalTownParts} from "../signals/town.js";
import {drawNightMarket} from "../sundries/nightmarket.js";
import {SHOP_KEYS} from "../trades.js";

/** Distance between street lines, street half width (street is 3 wide), and half size of a block (blocks are 11 wide). */
export const STREET_GAP = 14, STREET_HALF = 1, BLOCK_HALF = 5;
/** Streets reach this far past the last block row (gate stubs). */
export const STREET_STUB = 6;
/** Terrain blend width around the flat town (roads grade onto the levelled ground, roads.js), and sky clearing height. */
export const BLEND = 7;
const CLEAR_ABOVE = 30;
/** House depth (front at v = 0) used by every row house and shop. */
const HOUSE_DEPTH = 5;
/** A block belongs to the town when its centre is within (K + this) street gaps of the middle. */
const ROUND_OFF = 0.35;
const SALT = 7300;
/** Block (bi, bj) of the night market (sundries/nightmarket.js), in towns with a day market: two rows south of the plaza. */
const NIGHT_MARKET_BLOCK = [0, 2];
/**
 * Half width of a wide shop (7 wide, alone on its row) and of a grand shop (9 wide and 9 deep, nearly the whole block), and how far each is moved off the
 * middle of the block: a street lamp stands on the kerb at the middle of every block, and a door must not open onto it.
 */
const WIDE_HALF_WIDTH = 3, GRAND_HALF_WIDTH = 4, GRAND_DEPTH = 9, WIDE_OFFSET = 2, GRAND_OFFSET = 1;
/** Local u of the two houses side by side in a row (each hw 2): their walls leave one cell between them, which the eave of one of them roofs. */
const PAIR_OFFSET = 3;
/** Block sides offered to shops beyond the number of kinds: a grand shop takes both sides of its block, so the kind that would have stood on the other side still finds a place. */
const SPARE_SIDES = 2;
/** Steps of the jitter that spreads shops (a number in [0, 1) is a hash over this many steps), and how far past the town's edge the land is read for its culture (blocks). */
const JITTER_STEPS = 1000, LAND_LOOK = 12, LAND_SAMPLES = 8;
/** A lot: half width of a house or shop on it (5 wide), and how far its middle is from the middle of the block (two lots side by side with one block of gap between them). */
const LOT_HALF_WIDTH = 2, LOT_OFFSET = 3;
/** A big house is 7 wide; this share of house sides have one. A house side keeps a fenced yard on one lot this share of the time; a shop's neighbour lot is a yard this share. How many yard layouts there are. */
const BIG_HALF_WIDTH = 3, BIG_HOUSE_CHANCE = 0.3, HOUSE_YARD_CHANCE = 0.35, SHOP_NEIGHBOUR_YARD = 0.4, YARD_VARIANTS = 3;
/** Share of houses that take the look's accent wall instead of its main wall. */
const ACCENT_WALL_CHANCE = 0.3;
/** Chance a plain house (no shop) is one cell shallower than HOUSE_DEPTH (variety295: a row of houses of one size was most of what a town showed). */
const SHORT_HOUSE_CHANCE = 0.35;

/**
 * Pure function. Block rectangle [x0, z0, x1, z1] of block (bi, bj) of a town centred at (cx, cz).
 *
 * @example blockRect(100, 100, 0, 0) // [95, 95, 105, 105]
 * @example blockRect(100, 100, 1, -1) // [109, 81, 119, 91]
 */
export const blockRect = (cx, cz, bi, bj) => [cx + bi * STREET_GAP - BLOCK_HALF, cz + bj * STREET_GAP - BLOCK_HALF, cx + bi * STREET_GAP + BLOCK_HALF, cz + bj * STREET_GAP + BLOCK_HALF];

/**
 * Pure function. Whether (x, z) is on a street of a lattice with its middle at (cx, cz): within STREET_HALF of a street line in either
 * direction and inside the town radius.
 *
 * @param {number} dx - x - cx
 * @param {number} dz - z - cz
 * @param {number} reach - streets end at this distance from the middle
 *
 * @example isStreet(7, 0, 50) // true (a street line runs at +7)
 * @example isStreet(0, 0, 50) // false (the plaza, between four streets)
 * @example isStreet(7, 80, 50) // false (beyond the end of the streets)
 */
export function isStreet(dx, dz, reach) {
  if (Math.hypot(dx, dz) > reach) return false;
  const near = t => { const m = t - STREET_GAP / 2, line = Math.round(m / STREET_GAP) * STREET_GAP + STREET_GAP / 2; return Math.abs(t - line) <= STREET_HALF; };
  return near(dx) || near(dz);
}

/**
 * Pure function. Distance of a coordinate offset from the middle to the nearest street line (lines run at half a gap plus whole gaps).
 *
 * @example lineDistance(7) // 0
 * @example lineDistance(9) // 2
 * @example lineDistance(-7) // 0
 */
export const lineDistance = t => Math.abs(t - (Math.round((t - STREET_GAP / 2) / STREET_GAP) * STREET_GAP + STREET_GAP / 2));

/**
 * Pure function. Whether a street cell carries a lamp post: on the kerb of a street (one off its line), in the middle of the block it runs along
 * (offset along the street a whole gap from the middle), and not in a crossing.
 *
 * @example isLampSpot(8, 14) // true (kerb of the x = 7 street, level with block row 1)
 * @example isLampSpot(8, 7) // false (that is a crossing)
 */
export function isLampSpot(dx, dz) {
  const kerbX = lineDistance(dx) === STREET_HALF && lineDistance(dz) > STREET_HALF && dz % STREET_GAP === 0;
  const kerbZ = lineDistance(dz) === STREET_HALF && lineDistance(dx) > STREET_HALF && dx % STREET_GAP === 0;
  return kerbX || kerbZ;
}

/**
 * Query. Plans a market town.
 *
 * @param {object} gen - terrain generator (seed, hashAt)
 * @param {{x: number, z: number, L: number, K: number}} spec - centre, ground level, size (blocks out from the middle: 1 hamlet, 2 town, 3 large town)
 * @returns {{rect: number[], parts: object[], centre: number[], radius: number, level: number, K: number, gates: Array<{x: number, z: number, dx: number, dz: number}>, shrine: {x: number, y: number, z: number}}}
 */
export function planTown(gen, spec) {
  const {x: cx, z: cz, L, K} = spec;
  const rnd = rng(hash3(gen.seed, cx, cz, SALT));
  const reach = (K + 0.5) * STREET_GAP + STREET_STUB, plateau = reach + 2, full = plateau + BLEND;
  const rect = [cx - full, cz - full, cx + full, cz + full];
  const parts = [];
  const look = lookFor(paletteAt(gen, cx, cz), hash3(gen.seed, cx, cz, SALT + 11)); // one look for the whole town (doors/palettes.js)
  const culture = cultureOf(...landAround(gen, cx, cz, full + LAND_LOOK), tierOfK(K), rnd());
  const kinds = kindsFor(tierOfK(K), rnd, culture), shopPick = picker(kinds, kinds.length); // the shop kinds of this settlement (shops/placement.js): by size and culture; each kind has one shop
  const stallKinds = (kinds.some(k => k.stall) ? kinds.filter(k => k.stall) : kinds).map(k => k.key);
  const shopsA = pick(stallKinds, Math.floor(rnd() * 999)), shopsB = pick(stallKinds.filter(k => k !== shopsA).length ? stallKinds.filter(k => k !== shopsA) : stallKinds, Math.floor(rnd() * 999));
  const shopDoors = []; // where each shop's door is: {kind, x, z} on the street (the economy's deliveries walk to these)

  parts.push({rect, draw: b => levelTerrain(b, discTarget(cx, cz, L, plateau, BLEND), CLEAR_ABOVE)});

  // streets: paved cells at ground level, lamp posts at every crossing corner
  parts.push({rect: [cx - reach, cz - reach, cx + reach, cz + reach], draw: b => {
    for (let z = Math.max(b.z0, cz - reach); z <= Math.min(b.z1, cz + reach); z++) for (let x = Math.max(b.x0, cx - reach); x <= Math.min(b.x1, cx + reach); x++) {
      if (!isStreet(x - cx, z - cz, reach)) continue;
      const h = gen.hashAt(x, L, z, 3) % 10;
      b.set(x, L, z, h < 6 ? ID.rubble_brick : h < 9 ? ID.gravel : ID.stone_brick);
      b.fill(x, L + 1, z, x, L + 6, z, 0, id => id !== 0);
    }
    for (let z = Math.max(b.z0, cz - reach); z <= Math.min(b.z1, cz + reach); z++) for (let x = Math.max(b.x0, cx - reach); x <= Math.min(b.x1, cx + reach); x++) {
      if (isStreet(x - cx, z - cz, reach) && isLampSpot(x - cx, z - cz)) { b.fill(x, L + 1, z, x, L + 3, z, ID.fence); b.set(x, L + 4, z, ID.lantern); }
    }
  }});

  // gates: an arch across each of the eight street ends
  const gates = [];
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const s of [-1, 1]) {
    const line = s * STREET_GAP / 2, gx = cx + ax * (reach - 1) + (ax === 0 ? line : 0), gz = cz + az * (reach - 1) + (az === 0 ? line : 0);
    gates.push({x: gx, z: gz, dx: ax, dz: az});
  }
  for (const g of gates) {
    const gr = [g.x - 4, g.z - 4, g.x + 4, g.z + 4];
    parts.push({rect: gr, draw: b => drawGate(makeFrame(b, g.x, g.z, g.dx !== 0 ? 1 : 0), L, look)});
  }

  // blocks
  const inTown = (bi, bj) => Math.hypot(bi, bj) <= K + ROUND_OFF;
  const civicTurn = hash3(gen.seed, cx, cz, SALT + 31) & 3; // variety295: the civic blocks (hall, markets, park, night market) turn together by this many quarter turns about the plaza, so towns differ in which side their hall faces
  const blocks = []; // what each block is, for the variety measurement (tests/variety295.mjs): {bi, bj, kind}
  const rowBlocks = []; // the blocks of rows (houses and shops): their shops are chosen once all are known, so shops spread out
  for (let bj = -K; bj <= K; bj++) for (let bi = -K; bi <= K; bi++) {
    if (!inTown(bi, bj)) continue;
    const bx = cx + bi * STREET_GAP, bz = cz + bj * STREET_GAP, brect = [bx - BLOCK_HALF - 3, bz - BLOCK_HALF - 3, bx + BLOCK_HALF + 3, bz + BLOCK_HALF + 3];
    const seed = hash3(gen.seed, bx, bz, SALT + 1);
    const ring = Math.max(Math.abs(bi), Math.abs(bj));
    const add = draw => parts.push({rect: brect, draw});
    const [ci, cj] = turnCell(0, 0, bi, bj, (4 - civicTurn) & 3); // this block's place in the unturned layout
    if (bi === 0 && bj === 0) { blocks.push({bi, bj, kind: "plaza"}); add(b => { drawPlaza(makeFrame(b, bx, bz, 0), L, () => shopDoors.find(d => d.kind === "vet")); // the finger post to the vet reads the shop doors once the plan is whole
       b.prop("poi", bx + 0.5, L + 1, bz + 0.5, {type: K >= 2 ? "town" : "hamlet", name: townName(gen, cx, cz, K)}); }); continue; }
    if (K >= 2 && cj === 0 && Math.abs(ci) === 1) { blocks.push({bi, bj, kind: "market"}); add(b => drawMarket(makeFrame(b, bx, bz, civicTurn), L, rng(seed), {a: shopsA, b: shopsB})); continue; }
    if (ci === 0 && cj === -1 && K >= 2) { blocks.push({bi, bj, kind: "hall"}); add(b => drawHall(makeFrame(b, ...turnCell(bx, bz, bx, bz + BLOCK_HALF, civicTurn), (2 + civicTurn) & 3), L, `town:${cx},${cz}`)); continue; }
    if (ci === 0 && cj === 1) { blocks.push({bi, bj, kind: "park"}); add(b => drawPark(b, makeFrame(b, bx, bz, civicTurn), L, seed)); continue; }
    if (K >= 2 && ci === NIGHT_MARKET_BLOCK[0] && cj === NIGHT_MARKET_BLOCK[1]) { blocks.push({bi, bj, kind: "night"}); add(b => drawNightMarket(makeFrame(b, bx, bz, civicTurn), L)); continue; }
    const roll = rng(seed)();
    if (ring >= 2 && roll < 0.12) { blocks.push({bi, bj, kind: "park"}); add(b => drawPark(b, makeFrame(b, bx, bz, 0), L, seed)); continue; }
    if (ring >= 2 && roll < 0.27) { blocks.push({bi, bj, kind: "yard"}); add(b => drawYard(makeFrame(b, bx, bz, 0), L, seed & 1)); continue; }
    blocks.push({bi, bj, kind: "rows"});
    rowBlocks.push({bx, bz, seed, ring, wantsShops: ring <= 1 || roll < 0.45});
  }
  // shops: one per kind, on a side of a block (north or south row) that may hold one, round the middle first; every other building is a house or a yard
  const sideSlots = rowBlocks.flatMap((blk, i) => blk.wantsShops ? [[i, 0], [i, 1]] : []);
  const chosen = chooseShopSides(sideSlots.map(([i]) => ({ring: rowBlocks[i].ring})), kinds.length + SPARE_SIDES, n => (hash3(gen.seed, cx + n, cz, SALT + 13) % JITTER_STEPS) / JITTER_STEPS);
  const shopSides = rowBlocks.map(() => [false, false]);
  for (const n of chosen) { const [i, side] = sideSlots[n]; shopSides[i][side] = true; }
  rowBlocks.forEach((blk, i) => {
    for (const row of planRows(rng(blk.seed), blk.bx, blk.bz, shopSides[i], blk.ring, look, shopPick, blockTurn(gen, blk.bx, blk.bz))) { parts.push({rect: row.rect, house: row.house, draw: b => row.draw(b, L)}); if (row.shop) shopDoors.push({kind: row.shop, x: row.door[0], z: row.door[1], ...row.at, L}); }
  });
  // signs, banners and pots outside the gates (signals/town.js)
  parts.push(...signalTownParts({L, gates, name: townName(gen, cx, cz, K)}));
  // festive towns (world finds): fairy lights, a lit tree, wreaths; they draw last so a bulb only takes an air cell
  parts.push(...festiveParts({cx, cz, L, K, reach, gates, fest: festiveOf(gen, cx, cz), seed: hash3(gen.seed, cx, cz, SALT + 9), geo: {STREET_GAP, BLOCK_HALF, STREET_HALF, isStreet, isLampSpot, lineDistance}}));
  return {rect, parts, centre: [cx, cz], radius: full, level: L, K, gates, shrine: {x: cx, y: L + 3, z: cz}, kind: "town", culture, blocks, shopKinds: [...new Set(shopDoors.map(d => d.kind))], shopDoors};
}

/**
 * Query. The land round a settlement, for its culture (shops/placement.js cultureOf): the share of LAND_SAMPLES points on a ring of `reach` blocks that lie at or under
 * sea level, and the highest minus the lowest of their ground heights.
 *
 * @param {object} gen - terrain generator (surfaceY) @param {number} cx @param {number} cz - middle of the settlement @param {number} reach - ring radius
 * @returns {[number, number]} [wetShare 0..1, relief in blocks]
 */
function landAround(gen, cx, cz, reach) {
  const ys = Array.from({length: LAND_SAMPLES}, (_, k) => { const a = k / LAND_SAMPLES * 2 * Math.PI; return gen.surfaceY(Math.round(cx + Math.cos(a) * reach), Math.round(cz + Math.sin(a) * reach)); });
  return [ys.filter(y => y <= SEA).length / ys.length, Math.max(...ys) - Math.min(...ys)];
}

/** Query. The name of a town for the map: its region's first word and "Town" or "Hamlet". */
export const townName = (gen, x, z, K) => `${gen.regionName(gen.regionAt(x, z).region).split(" ")[0]} ${K >= 2 ? "Town" : "Hamlet"}`;

/**
 * Pure function. A cell turned clockwise (seen from above) about a block's middle by quarter turns.
 *
 * @example turnCell(100, 100, 100, 95, 1) // [105, 100]  (the north edge turns to the east edge)
 * @example turnCell(100, 100, 103, 95, 0) // [103, 95]
 * @example turnCell(100, 100, 103, 95, 2) // [97, 105]
 */
export const turnCell = (bx, bz, x, z, turns) => {
  let dx = x - bx, dz = z - bz;
  for (let k = ((turns % 4) + 4) % 4; k > 0; k--) [dx, dz] = [-dz, dx];
  return [bx + dx, bz + dz];
};

/**
 * Pure function of the seed. How many quarter turns the rows of a block take: 0 keeps the rows on the north and south streets, 1 puts them on the west and
 * east streets (so a town's doors face all four ways). Worlds before ERA_FACING keep every block as it was (0).
 *
 * @example blockTurn({seed: 1, era: 13}, 5, 7) // 0
 * @example [0, 1].includes(blockTurn({seed: 1, era: 14}, 5, 7)) // true
 */
export const blockTurn = (gen, bx, bz) => (atLeast(gen, ERA_FACING) ? hash3(gen.seed, bx, bz, SALT + 21) & 1 : 0);

/**
 * Pure function of the random stream. Plans the lots along the two street-facing edges of a block: north row facing north, south row facing south. A side that
 * holds a shop (shopSides) has one shop, with a house or a yard beside it; the other sides hold houses, a big house, or a house with a fenced yard (owner msg 342:
 * lots with yards and gaps, not a wall of fronts).
 *
 * @param {() => number} r - random function
 * @param {number} bx - block centre x
 * @param {number} bz - block centre z
 * @param {boolean[]} shopSides - [north row, south row]: whether that side holds a shop
 * @param {number} ring - distance of the block from the middle in blocks (taller buildings near the middle)
 * @param {object} look - the town's look (doors/palettes.js lookFor)
 * @param {{next: () => object, budget: number}} shopPick - the settlement's shop kinds in turn (shops/placement.js picker); a shop takes the next kind while its budget lasts
 * @param {number} [turn] - quarter turns of the whole block about its middle (blockTurn): 1 puts the rows on the west and east streets
 * @returns {Array<{rect: number[], draw: (b: object, L: number) => void, shop?: string, door?: number[]}>} one entry per lot; a shop also says its kind and the street cell at its door
 */
export function planRows(r, bx, bz, shopSides, ring, look, shopPick, turn = 0) {
  const out = [];
  const place = (side, u0, hw, d) => {
    const lz = side === 0 ? bz - BLOCK_HALF : bz + BLOCK_HALF, lx = bx + u0, lrect = side === 0 ? [lx - hw - 2, lz - 3, lx + hw + 2, lz + d + 3] : [lx - hw - 2, lz - d - 3, lx + hw + 2, lz + 3];
    const [ox, oz] = turnCell(bx, bz, lx, lz, turn), [ax, az] = turnCell(bx, bz, lrect[0], lrect[1], turn), [cx, cz] = turnCell(bx, bz, lrect[2], lrect[3], turn);
    return {oz, ox, rot: turnFacing(side, turn), side, hw, d, rect: [Math.min(ax, cx), Math.min(az, cz), Math.max(ax, cx), Math.max(az, cz)]};
  };
  const building = (side, u0, hw, d0, kind, paired = false) => {
    const d = kind || r() >= SHORT_HOUSE_CHANCE ? d0 : d0 - 1; // variety295: some plain houses are a row shorter
    const {oz, ox, rot, rect} = place(side, u0, hw, d), spec = {...houseSpec(r, hw, kind ? kind.key : false, ring, look), d, noBackEave: side === 2, ...(paired && u0 === PAIR_OFFSET && {noEave: side === 0 ? -1 : 1})}; // back to back, the houses of the second row get no back eave (the first row's covers the gap); of a pair, the one on +u gets no eave on the side facing its neighbour (side: the row before the block was turned; the frame turns the eaves with the house)
    out.push({rect, house: {ox, oz, rot, hw, d}, draw: (b, L) => drawOneHouse(makeFrame(b, ox, oz, rot), {...spec, L}), ...(spec.shop ? {shop: spec.shop, door: [ox + STEP[rot][0], oz + STEP[rot][1]], at: {ox, oz, rot, hw, d, floors: spec.floors}} : {})});
  };
  const yard = (side, u0) => {
    const {oz, ox, rot, rect, hw, d} = place(side, u0, LOT_HALF_WIDTH, HOUSE_DEPTH), variant = Math.floor(r() * YARD_VARIANTS);
    out.push({rect, draw: (b, L) => drawLotYard(makeFrame(b, ox, oz, rot), {L, hw, d, variant})});
  };
  const nextKind = () => (shopPick.budget-- > 0 ? shopPick.next() : null); // each kind has one shop; a side chosen after the kinds ran out holds houses
  for (const side of [0, 2]) {
    const kind = shopSides[side / 2] ? nextKind() : null;
    if (kind) {
      const size = side === 2 && kind.size === "grand" ? "wide" : kind.size; // a grand shop needs the whole block: on the second row it is built as a wide one
      if (size === "grand") { building(side, GRAND_OFFSET, GRAND_HALF_WIDTH, GRAND_DEPTH, kind); break; }
      if (size === "wide") { building(side, side === 0 ? WIDE_OFFSET : -WIDE_OFFSET, WIDE_HALF_WIDTH, HOUSE_DEPTH, kind); continue; }
      const at = r() < 0.5 ? -LOT_OFFSET : LOT_OFFSET;
      const yardBeside = r() < SHOP_NEIGHBOUR_YARD;
      building(side, at, LOT_HALF_WIDTH, HOUSE_DEPTH, kind, !yardBeside);
      if (yardBeside) yard(side, -at); else building(side, -at, LOT_HALF_WIDTH, HOUSE_DEPTH, null, true);
      continue;
    }
    if (r() < BIG_HOUSE_CHANCE) { building(side, side === 0 ? WIDE_OFFSET : -WIDE_OFFSET, BIG_HALF_WIDTH, HOUSE_DEPTH, null); continue; } // off the middle: the street lamp of the block stands there
    const yardLot = r() < HOUSE_YARD_CHANCE ? (r() < 0.5 ? -LOT_OFFSET : LOT_OFFSET) : null;
    for (const u0 of [-LOT_OFFSET, LOT_OFFSET]) if (u0 === yardLot) yard(side, u0); else building(side, u0, LOT_HALF_WIDTH, HOUSE_DEPTH, null, yardLot === null);
  }
  return out;
}

/**
 * Pure function of the random stream. Everything a house needs except the ground level: size, storeys, materials, shop theme. Materials, doors and
 * floors come from the town's look, so a town keeps to one palette (doors/palettes.js); only the main or accent wall, the sizes and the trim vary.
 */
export function houseSpec(r, hw, shop, ring, look) { // `shop`: a shop kind key, true for a random kind, false for a house
  const floors = shop ? 2 : r() < 0.55 - 0.1 * ring ? 2 : r() < 0.15 ? 3 : 1;
  const wall = look.walls[r() < ACCENT_WALL_CHANCE ? 1 : 0];
  return {hw, d: HOUSE_DEPTH, floors, wall, base: look.base, beam: look.beam, roof: floors === 3 ? null : look.roof, shop: typeof shop === "string" ? shop : shop ? pick(SHOP_KEYS, Math.floor(r() * 999)) : null,
    door: look.door, shopDoor: look.shopDoor, floor: look.floor, shopFloor: look.shopFloor,
    balcony: r() < 0.4, chimney: r() < 0.35, pane: look.pane, cottage: look.cottage && !shop && floors === 1 && r() < 0.6,
    variant: Math.floor(r() * 3), flowers: r() < 0.6, hall: HOUSE_HEIGHTS[Math.floor(r() * HOUSE_HEIGHTS.length)]};
}

/** Command. Draws one row building: a cottage (see buildings.js) or a town house or shop (see townparts.js). */
export function drawOneHouse(f, s0) {
  const s = {...s0, chimney: s0.chimney && s0.noEave !== 1}; // a chimney stands outside the wall on local +u: not on the side where the neighbour's eave is (planRows)
  if (s.cottage) {
    drawHouse(f, {L: s.L, hw: s.hw, d: s.d, H: s.hall, wall: s.wall, beam: s.beam, floor: s.floor, door: s.door, roof: s.roof, variant: s.variant, flowers: s.flowers, chimney: s.chimney, noEave: s.noEave, noBackEave: s.noBackEave});
    if (s.variant !== 1) f.spawn("gnome", 0, s.L + 1, 2);
  } else drawTownhouse(f, s);
}
