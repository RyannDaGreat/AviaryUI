/**
 * Shopfronts (owner msg 389, shopfronts295): the building every seller stands in. A seller never stands in the open with a floating sign: a market stall, a fair
 * booth, a tent, a cart or a kiosk is drawn round the keeper, with a counter, a back wall or an inside, goods on show from shops/interiors.js, a lamp, props, a place
 * to queue and a sign that is mounted ON the thing at its own height, depth and angle.
 *
 * `frontSpec` (pure) rolls every trait of one front from a seed: its type, size, materials, roof, awning pattern, sign style and wear. `drawFront` (command)
 * builds a spec into a frame. tests/shopfronts.mjs draws 200 fronts of every role into a recorder and counts how often the same picture comes back.
 *
 * Footprint (local frame, front at v = 0, street toward -v): u -2..2, v -1..3 (v = -1 is the awning's overhang and the place to queue), up to FRONT_CLEAR blocks
 * high. A caller with a lot of at least that size may draw any front in it. Roles: a plain shop kind (shops/kinds.js) or a fair role (FAIR_ROLES).
 */
import {ID, blocks} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {stairId, slabId} from "../structures/kit.js";
import {KIND, KINDS} from "./kinds.js";
import {DECO, darken} from "./interiors.js";
import {ruleApplies, signTextFor, spawnKeyOf} from "../signs/rule.js";

/** The lot of a front (local cells, inclusive) and how many blocks above the ground it may use (the tallest is a banner pole). */
export const LOT = {u0: -2, u1: 2, v0: -1, v1: 3}, FRONT_CLEAR = 12;
/** The types of front. */
export const TYPES = ["stall", "booth", "tent", "cart", "kiosk"];
/** The types each context draws (a type listed twice is twice as likely): a fair is booths and tents, a market is mostly open stalls. */
export const CONTEXT_TYPES = {
  fair: ["booth", "booth", "tent", "tent", "kiosk", "cart"],
  market: ["stall", "stall", "stall", "tent", "cart", "cart", "booth"],
  village: ["stall", "stall", "booth", "booth", "cart", "tent"],
  city: ["kiosk", "kiosk", "stall", "stall", "booth", "cart"],
  camp: ["tent", "tent", "tent", "cart", "stall"],
  dock: ["booth", "booth", "stall", "cart"],
};
/** The ways a sign can be mounted, by type: on the front edge of the roof ("board"), flat under the eave ("fascia"), swung from a pole, hung as a tall banner, or on an easel. */
const SIGN_MODES = {stall: ["board", "pole", "banner", "easel"], tent: ["board", "pole", "banner", "easel"], cart: ["board", "pole", "banner", "easel"],
  booth: ["fascia", "board", "pole", "banner", "easel"], kiosk: ["board", "pole", "banner", "easel"]};

/**
 * What a fair sells (the fair draws these, not the shop kinds that do not belong at a fair): a role has the shop kind whose stock and prices it trades, the words on
 * the sign, the sign's emblem item, and what stands on its counter (`counter`), on show (`top`) and in the corners.
 */
export const FAIR_ROLES = {
  cotton: {shop: "candy", title: "COTTON CANDY", emblem: "lollipop_red", top: ["fluff_pink", "fluff_white", "fluff_pink"], counter: ["fluff_pink", "goods_candles", "fluff_white"], corners: ["barrel", "fluff_pink"]},
  candyapple: {shop: "greengrocer", title: "CANDY APPLES", emblem: "apple", top: ["watermelon", "pumpkin", "fluff_red"], counter: ["pumpkin", "fluff_red"], corners: ["barrel", "hay_bale"]},
  donuts: {shop: "bakery", title: "HOT DONUTS", emblem: "cookie", top: ["goods_pans", "hay_bale"], counter: ["goods_pans", "goods_mugs"], corners: ["barrel", "crate"]},
  hotfood: {shop: "provisions", title: "HOT FOOD", emblem: "meat_pie", top: ["goods_mugs", "goods_pans"], counter: ["goods_mugs", "goods_pans"], corners: ["barrel", "crate"]},
  balloons: {shop: "toys", title: "BALLOONS", emblem: "toy_bear", top: ["fluff_red", "fluff_yellow", "fluff_blue", "fluff_green"], counter: ["toy_bear", "toy_blocks"], corners: ["toy_chest", "beanbag_red"]},
  ringtoss: {shop: "toys", title: "RING TOSS", emblem: "toy_blocks", top: ["toy_bear", "toy_blocks", "fluff_yellow"], counter: ["toy_blocks", "bell"], corners: ["toy_chest", "beanbag_blue"]},
  gallery: {shop: "weaponsmith", title: "SHOOTING GALLERY", emblem: "pebble_pistol", top: ["goods_toys", "gun_rack"], counter: ["goods_toys", "lantern"], corners: ["gun_rack", "crate"]},
  fortune: {shop: "curio", title: "FORTUNE TELLER", emblem: "old_compass", top: ["candle_holder", "statue"], counter: ["lt_bottle_glass", "candle_holder"], corners: ["old_urn", "statue"]},
  cider: {shop: "greengrocer", title: "CIDER", emblem: "cider", top: ["goods_mugs", "barrel"], counter: ["goods_mugs", "goods_mugs"], corners: ["barrel", "hay_bale"]},
};
/** The fair roles in a fixed order. */
export const FAIR_ROLE_KEYS = Object.keys(FAIR_ROLES);

/** What the traits are drawn from: wood of the posts, planks and plasters of walls, roofs, floors, fluff colours of canopies, awning patterns, hems, lamps, props. */
const POSTS = ["oak_log", "pine_log", "cloud_log", "bog_log", "redwood_log"];
const PLANKS = ["oak_planks", "pine_planks", "cloud_planks", "bog_planks"];
const PLASTER = ["white", "yellow", "orange", "pink", "teal", "blue", "green", "red"];
const ROOFS = ["thatch", "shingle_red", "shingle_blue", "shingle_green", "oak_planks", "pine_planks", "slate_tile", "red_brick"];
const FLOORS = ["oak_planks", "pine_planks", "gravel", "pavers", "chalk_brick", "flagstone", "cloud_planks"];
const FLUFF = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "white"];
const PATTERNS = ["stripe", "tri", "solid", "checker", "wide"];
const FRINGES = ["none", "scallop", "lanterns", "flags"];
const LAMPS = {lantern: "hang_lantern", paper_warm: "lantern_paper_warm", paper_red: "lantern_paper_red", brass: "lantern_chained", none: null};
const PROPS = ["barrel", "crate", "hay_bale", "planter_box", "bench_oak", "lamp_floor_brass", "toy_chest", "flower_pot", "fish_tank", "old_urn", "fence"];
/** Sign colours of the fair (planks, letters) and how far a shop's tunic colour is darkened for its sign plank. */
const FAIR_SIGNS = [["#a8281e", "#ffe9a0"], ["#1c3f7a", "#ffd84a"], ["#5a2a7a", "#ffe0f0"], ["#0c6a62", "#fff2c0"], ["#c8641a", "#1c1008"], ["#e8d8a0", "#7a1c1c"]];
const TUNIC_DARKEN = 0.5, EDGE_DARKEN = 0.5, CHALK_SIGN = {bg: "#26302a", fg: "#e8e2c8", edge: "#6a4a28"};
/** Percent of fronts that are new, weathered and old (old fronts have holes and grey patches). */
const WEAR_SHARE = [45, 35];
/** Share of a wear level's cells that are holes and that are patches (percent per level). */
const HOLE_PER_LEVEL = 6, PATCH_PER_LEVEL = 10;
/** Share of shop fronts that keep their kind's own awning colours. */
const OWN_COLOURS_SHARE = 0.7;
/** The ways a sign can be set: lean range (how far it stands off the wall), swing and tilt steps (radians), widths and heights. */
const LEAN_MIN = 0.1, LEAN_STEP = 0.12, SWING_STEP = 0.09, TILT_STEP = 0.03, SIGN_W_MIN = 2, SIGN_W_STEP = 0.45, SIGN_H_MIN = 1, SIGN_H_STEP = 0.2, LIFT_STEP = 0.1, LIFT_STEPS = 14;
/** Most a sign leans back when it hangs flat under an eave: more would put it inside the wall. */
const FASCIA_LEAN_MAX = 0.45;

/**
 * Pure function. The shop kind row and the fair role of a role key.
 *
 * @example roleOf("cotton").kind.key // "candy"
 * @example roleOf("bakery").title // "BAKERY"
 */
export function roleOf(key) {
  const fair = FAIR_ROLES[key];
  if (fair) return {key, fair, kind: KIND[fair.shop], title: fair.title, emblem: fair.emblem};
  if (!KIND[key]) throw new Error(`fronts: unknown shop role "${key}"`);
  return {key, fair: null, kind: KIND[key], title: KIND[key].name.toUpperCase(), emblem: KIND[key].emblem};
}

/**
 * Pure function. Every trait of one front, rolled from the seed. The same (role, seed, context) always gives the same front.
 *
 * @param {string} role - a shop kind key or a FAIR_ROLES key
 * @param {number} seed - uint32 (a hash of where the front stands)
 * @param {string} [context] - a key of CONTEXT_TYPES (decides the types)
 * @param {string} [type] - force a type
 * @returns {object} spec: role, shop (the trade key), title, emblem, type, hw (half width), d (depth), and the traits drawFront reads
 *
 * @example frontSpec("bakery", 7, "market").shop // "bakery"
 * @example frontSpec("cotton", 7, "fair").title // "COTTON CANDY"
 * @example JSON.stringify(frontSpec("smith", 5, "village")) === JSON.stringify(frontSpec("smith", 5, "village")) // true
 */
export function frontSpec(role, seed, context = "market", type = null) {
  const {fair, kind, title, emblem} = roleOf(role), r = rng(hash3(seed, 17, 29, 0x5f0f));
  const ri = n => Math.floor(r() * n), chance = p => r() < p, any = list => list[ri(list.length)];
  const types = CONTEXT_TYPES[context] ?? CONTEXT_TYPES.market, enclosed = types.filter(t => t === "booth" || t === "kiosk");
  type ??= any(fair || kind.stall ? types : enclosed.length ? enclosed : ["booth"]); // a smith or a jeweller keeps the stock under a roof and walls, not on an open table
  const hw = type === "cart" ? 1 : type === "booth" || type === "kiosk" ? 2 : chance(0.55) ? 2 : 1, d = type === "booth" ? 3 + ri(2) : 4, look = kind.look;
  const awning = fair ? [any(FLUFF), any(FLUFF)] : chance(OWN_COLOURS_SHARE) ? [...look.awning] : [any(FLUFF), look.awning[ri(2)]];
  if (awning[0] === awning[1]) awning[1] = awning[0] === "white" ? "red" : "white";
  const wallKind = any(["planks", "planks", "plaster", "plaster", "log"]), palette = fair ? any(FAIR_SIGNS) : [darken(kind.tunic, TUNIC_DARKEN), "#f4ead0"];
  const wearRoll = ri(100), wear = wearRoll < WEAR_SHARE[0] ? 0 : wearRoll < WEAR_SHARE[0] + WEAR_SHARE[1] ? 1 : 2;
  return {
    role, shop: kind.key, title, emblem, type, hw, d, fair: !!fair, context, seed,
    post: any(POSTS), wallKind, wall: wallKind === "plaster" ? any(PLASTER) : any(PLANKS), roof: any(ROOFS), floor: any(FLOORS),
    awning, pattern: any(PATTERNS), fringe: any(FRINGES), slope: ri(3), counter: ri(look.counter.length), shelf: look.shelf,
    sign: {mode: any(SIGN_MODES[type]), side: chance(0.5) ? -1 : 1, lift: ri(LIFT_STEPS) * LIFT_STEP, lean: LEAN_MIN + ri(6) * LEAN_STEP, yaw: (ri(9) - 4) * SWING_STEP, tilt: (ri(5) - 2) * TILT_STEP,
      w: Math.round((SIGN_W_MIN + ri(5) * SIGN_W_STEP + (hw === 2 ? 0.4 : 0)) * 10) / 10, h: SIGN_H_MIN + ri(3) * SIGN_H_STEP, colors: {bg: palette[0], fg: palette[1], edge: darken(palette[0], EDGE_DARKEN)}},
    lamp: any(Object.keys(LAMPS)), lampSide: chance(0.5) ? -1 : 1, bunting: chance(0.35), queue: chance(0.45),
    props: [any(PROPS), any(PROPS)], propsAt: [ri(2), ri(2)], wear, wearSeed: ri(0x7fffff), goodsAt: ri(4),
  };
}

/** Pure function. The fluff colour key of a canopy cell. @example canopyColour({awning: ["red", "white"], pattern: "stripe"}, 1, 0) // "white" */
export function canopyColour(s, u, v) {
  const [a, b] = s.awning;
  switch (s.pattern) {
    case "solid": return a;
    case "checker": return (u + v) & 1 ? b : a;
    case "wide": return Math.floor((u + 8) / 2) & 1 ? b : a;
    case "tri": return [a, b, a === "red" || a === "orange" ? "yellow" : "red"][(u + 9) % 3];
    default: return u & 1 ? b : a;
  }
}

/** Pure function. The goods lists (top, counter, corners) of a front: a fair role's own, or the shop kind's DECO. @example goodsOf(frontSpec("cotton", 1, "fair")).top[0] // "fluff_pink" */
export const goodsOf = s => (s.fair ? FAIR_ROLES[s.role] : DECO[s.shop]);

/** Pure function. What wear does to a cell: null (nothing), 0 (a hole) or "patch" (grey or mossy). Worn fronts lose a few cells; old ones lose more. */
function worn(s, u, v, y) {
  if (!s.wear) return null;
  const h = hash3(s.wearSeed, u, y, v) % 100;
  return h < HOLE_PER_LEVEL * s.wear ? 0 : h < (HOLE_PER_LEVEL + PATCH_PER_LEVEL) * s.wear ? "patch" : null;
}

/** Pure function. A wall block id of a front (planks, plaster or logs) with the wear of its cell. */
function wallBlock(s, u, v, y) {
  const w = worn(s, u, v, y);
  if (w === 0) return 0;
  if (w === "patch") return ID[s.wallKind === "plaster" ? "plaster_gray" : "bog_planks"];
  return s.wallKind === "plaster" ? ID[`plaster_${s.wall}`] : s.wallKind === "log" ? ID[s.post] : ID[s.wall];
}

/** Pure function. A canopy block id of a cell with its wear: holes and grey patches in an old awning. */
function canopyBlock(s, u, v, y) {
  const w = worn(s, u, v, y);
  return w === 0 ? 0 : w === "patch" ? ID.fluff_gray : ID[`fluff_${canopyColour(s, u, v)}`];
}

/** Command. The counter row and what is on it: counter blocks, goods on top at every other cell. `y` is the counter's height, `v` its row. */
function drawCounter(f, s, y, v, u0, u1) {
  const look = KIND[s.shop].look, goods = standingGoods(f, goodsOf(s).counter);
  const open = look.counter.filter(name => !blocks[ID[name]].container), counterBlocks = open.length ? open : look.counter; // a barrel or crate in the counter row would be walled in by its neighbours (a kind whose counter is all barrels keeps them)
  const narrow = ruleApplies(f.era) && u1 - u0 + 1 <= NARROW_COUNTER; // a narrow counter shows goods on every cell beside the keeper: with no label over it, the goods are how a booth says what it sells
  for (let u = u0; u <= u1; u++) {
    f.set(u, y, v, ID[counterBlocks[(Math.abs(u) + s.counter) % counterBlocks.length]]);
    if (goods.length && u !== 0 && (narrow || (Math.abs(u) + s.goodsAt) % 2 === 0)) f.set(u, y + 1, v, ID[goods[(Math.abs(u) + s.goodsAt) % goods.length]]);
  }
}

/**
 * Query. The goods (block keys) that can stand on a counter or a shelf top: those that rest on the floor of their cell. A block with `attached: null` (the default, which every
 * goods block has) is one of them. Before ERA_SIGNS the test was `["floor", undefined]`, which dropped every good (nothing has `attached: undefined`): no front showed any goods.
 * Older worlds keep that (their fronts are not changed); a new world shows the goods, because with no label over the door the goods are how a front says what it sells (signs/rule.js).
 *
 * @param {object} f - frame (its era) @param {string[]} names - block keys
 * @returns {string[]}
 */
function standingGoods(f, names) {
  const standing = ruleApplies(f.era) ? ["floor", undefined, null] : ["floor", undefined];
  return names.filter(name => standing.includes(blocks[ID[name]].attached));
}

/** Command. A shelf wall: shelf blocks with goods on show on top. `y` is the shelf row, `v` the row of the back. Goods that hang from a wall or a ceiling (a clock, a paper lantern) stay off a shelf top: nothing holds them there. */
function drawShelves(f, s, y, v, u0, u1) {
  const top = standingGoods(f, goodsOf(s).top);
  for (let u = u0; u <= u1; u++) { f.set(u, y, v, ID[s.shelf]); if (top.length) f.set(u, y + 1, v, ID[top[(Math.abs(u) + s.goodsAt) % top.length]]); }
}

/** Command. The edge of a canopy at its front (row v = -1): plain, a scalloped hem (every other cell hangs one lower), paper lanterns, or little flags. `y` is the canopy's front height. */
function drawHem(f, s, y, u0, u1) {
  for (let u = u0; u <= u1; u++) {
    if (!(u & 1)) continue;
    if (s.fringe === "scallop") f.set(u, y - 1, -1, ID[`fluff_${s.awning[1]}`]);
    else if (s.fringe === "lanterns") { if (f.get(u, y, -1) !== 0) f.set(u, y - 1, -1, ID[s.lamp === "paper_red" ? "lantern_paper_red" : "lantern_paper_warm"]); } // a lantern hangs only under a canopy cell (wear may have made a hole)
    else if (s.fringe === "flags") f.set(u, y - 1, -1, ID[`fluff_${canopyColour(s, u + 1, -1)}`]);
  }
}

/**
 * Command. A gabled roof over rows v0..v1 (ridge along u, u from u0 to u1) starting at height y0: stairs climb toward the ridge in the middle. The wall under it is
 * filled with the block `fill`: at the two ends (u = -hw and hw) up to the roof, and a frieze along the front wall (v = 0). Returns the ridge's height.
 */
function drawRidge(f, s, y0, v0, v1, u0, u1, hw, fill) {
  const mid = (v0 + v1) / 2, toBack = stairId(s.roof, f.face(2)), toFront = stairId(s.roof, f.face(0));
  let top = y0;
  for (let v = v0; v <= v1; v++) {
    const y = y0 + Math.floor(Math.min(v - v0, v1 - v)), ridge = v === Math.floor(mid) || v === Math.ceil(mid);
    top = Math.max(top, y);
    f.fill(u0, y, v, u1, y, v, ridge ? ID[s.roof] : v < mid ? toBack : toFront);
    if (v >= 0 && y > y0) for (const u of [-hw, hw]) f.fill(u, y0, v, u, y - 1, v, fill);
    if (v === 0 && y > y0) f.fill(-hw, y0, 0, hw, y - 1, 0, fill);
  }
  return top;
}

/** Pure function. The first and last u of a canopy over a front of half width hw: one cell past the posts, never outside the lot. @example spanOf(1) // [-2, 2] */
const spanOf = hw => [-Math.min(2, hw + 1), Math.min(2, hw + 1)];

/** A counter this many cells wide or less (a booth, a cart, a kiosk: three cells) shows goods on both cells beside the keeper in a new world, not on every other cell. */
const NARROW_COUNTER = 3;
/** Where the keeper stands in each type: blocks above the ground and the row v (the sign rule needs it before the front is drawn, to know the keeper's name). */
const KEEPER_AT = {stall: {up: 1, v: 2}, booth: {up: 1, v: 1}, tent: {up: 1, v: 2}, cart: {up: 2, v: 2}, kiosk: {up: 1, v: 1}};

/**
 * The drawers of the types. Each draws the structure, the counter and the goods and returns where the keeper stands (keeperY, keeperV), `edgeY` (the height of the
 * top of its front edge at row v = -1, which a sign can stand on and a lamp can hang under) and `topY` (the highest block).
 */
const DRAWERS = {
  /** Open stall: four posts, a sloped striped canopy with a hem, a counter, a shelf wall with goods at the back. */
  stall(f, L, s) {
    const {hw, d} = s, [c0, c1] = spanOf(hw);
    const rise = v => (s.slope === 0 ? 0 : s.slope === 1 ? (v >= 2 ? 1 : 0) : Math.min(2, Math.max(0, Math.floor((v + 1) / 2))));
    f.fill(-hw, L, -1, hw, L, d - 1, ID[s.floor]);
    for (const [u, v] of [[-hw, 0], [hw, 0], [-hw, d - 1], [hw, d - 1]]) f.fill(u, L + 1, v, u, L + 3 + rise(v), v, ID[s.post]);
    for (let v = -1; v <= d - 1; v++) for (let u = c0; u <= c1; u++) f.set(u, L + 4 + rise(v), v, canopyBlock(s, u, v, 0));
    drawHem(f, s, L + 4, c0, c1);
    drawCounter(f, s, L + 1, 1, -hw, hw);
    drawShelves(f, s, L + 1, d - 1, -hw + 1, hw - 1);
    for (const u of [-hw, hw]) f.set(u, L + 1, d - 2, wallBlock(s, u, d - 2, 1));
    return {keeperY: L + KEEPER_AT.stall.up, keeperV: KEEPER_AT.stall.v, edgeY: L + 4, topY: L + 4 + rise(d - 1)};
  },

  /** Booth: walls on three sides, a serving window with a counter in the front wall, a gable roof with an overhang. */
  booth(f, L, s) {
    const {hw, d} = s, plaster = ID[s.wallKind === "plaster" ? `plaster_${s.wall}` : s.wall];
    f.fill(-hw, L, -1, hw, L, d - 1, ID[s.floor]);
    for (let y = L + 1; y <= L + 3; y++) {
      for (let v = 1; v <= d - 1; v++) for (const u of [-hw, hw]) f.set(u, y, v, wallBlock(s, u, v, y));
      for (let u = -hw + 1; u <= hw - 1; u++) f.set(u, y, d - 1, wallBlock(s, u, d - 1, y));
    }
    for (const u of [-hw, hw]) f.fill(u, L + 1, 0, u, L + 4, 0, ID[s.post]);
    for (let u = -hw + 1; u <= hw - 1; u++) f.set(u, L + 4, 0, wallBlock(s, u, 0, 4)); // the lintel over the window
    drawCounter(f, s, L + 1, 0, -hw + 1, hw - 1);
    if (d === 4) drawShelves(f, s, L + 1, 2, -hw + 1, hw - 1);
    const top = drawRidge(f, s, L + 5, -1, d - 1, -hw, hw, hw, plaster);
    if (s.sign.mode !== "fascia") drawHem(f, s, L + 5, -hw, hw);
    return {keeperY: L + KEEPER_AT.booth.up, keeperV: KEEPER_AT.booth.v, edgeY: L + 5, topY: top};
  },

  /** Tent: a stepped canvas roof, striped, with canvas side walls and a canvas back, an open front with a counter, and a finial with a lantern on top. */
  tent(f, L, s) {
    const {hw, d} = s, [c0, c1] = spanOf(hw);
    f.fill(-hw, L, -1, hw, L, d - 1, ID[s.floor]);
    for (let y = L + 1; y <= L + 2; y++) {
      for (let v = 2; v <= d - 1; v++) for (const u of [-hw, hw]) f.set(u, y, v, canopyBlock(s, u + 3, v, y));
      for (let u = -hw + 1; u <= hw - 1; u++) f.set(u, y, d - 1, canopyBlock(s, u, d - 1, y));
    }
    for (const u of [-hw, hw]) f.fill(u, L + 1, 0, u, L + 2, 0, ID[s.post]);
    let top = L + 3;
    for (let k = 0; ; k++) {
      const u0 = c0 + k, u1 = c1 - k, v0 = -1 + k, v1 = d - 1 - k;
      if (u0 > u1 || v0 > v1) break;
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) f.set(u, L + 3 + k, v, canopyBlock(s, u, v, k));
      top = L + 3 + k;
    }
    const poleV = Math.floor((d - 2) / 2);
    f.fill(0, top + 1, poleV, 0, top + 2, poleV, ID.fence);
    f.set(0, top + 3, poleV, s.lamp === "none" ? ID.fluff_yellow : ID.lantern);
    drawHem(f, s, L + 3, c0, c1);
    drawCounter(f, s, L + 1, 1, -hw, hw);
    return {keeperY: L + KEEPER_AT.tent.up, keeperV: KEEPER_AT.tent.v, edgeY: L + 3, topY: top + 3};
  },

  /** Cart: a wagon body with a counter on its side, two big wheels, a hooped canvas cover and handles behind. */
  cart(f, L, s) {
    const d = s.d, deck = ["gravel", "flagstone", "pavers"].includes(s.floor) ? "oak_planks" : s.floor, side = ID[s.wallKind === "plaster" ? `plaster_${s.wall}` : s.wall];
    f.fill(-1, L + 1, 0, 1, L + 1, d - 1, ID[deck]);
    for (let v = 2; v <= d - 1; v++) for (const u of [-1, 1]) f.set(u, L + 2, v, wallBlock(s, u, v, 2));
    f.fill(-1, L + 2, d - 1, 1, L + 2, d - 1, side);
    drawCounter(f, s, L + 2, 1, -1, 1);
    for (const u of [-2, 2]) { // a wheel: a log hub in a ring of fence, in the plane of the cart's side
      f.set(u, L + 2, 1, ID.oak_log);
      for (const [v, y] of [[0, L + 2], [2, L + 2], [1, L + 3], [1, L + 1]]) f.set(u, y, v, ID.fence);
    }
    for (const u of [-1, 1]) { f.fill(u, L + 3, 0, u, L + 4, 0, ID[s.post]); f.fill(u, L + 3, d - 1, u, L + 4, d - 1, ID[s.post]); }
    for (let v = -1; v <= d - 1; v++) {
      for (const u of [-1, 0, 1]) f.set(u, L + 5, v, canopyBlock(s, u, v, 5));
      if (v >= 1 && v < d - 1) for (const u of [-1, 1]) f.set(u, L + 4, v, canopyBlock(s, u, v, 4)); // canvas curtains down the sides
    }
    drawShelves(f, s, L + 2, d - 1, -1, 1);
    return {keeperY: L + KEEPER_AT.cart.up, keeperV: KEEPER_AT.cart.v, edgeY: L + 5, topY: L + 5};
  },

  /** Kiosk: a small walled room with a window and a side doorway, a serving hatch in the front with an awning, a roof of its own and a chimney. */
  kiosk(f, L, s) {
    const hw = 2, d = 4, wallTop = L + 4, plaster = ID[s.wallKind === "plaster" ? `plaster_${s.wall}` : s.wall], door = s.sign.side;
    f.fill(-hw, L, -1, hw, L, d - 1, ID[s.floor === "gravel" ? "oak_planks" : s.floor]);
    for (let y = L + 1; y <= wallTop; y++) {
      for (let v = 1; v <= d - 1; v++) for (const u of [-hw, hw]) f.set(u, y, v, wallBlock(s, u, v, y));
      for (let u = -hw + 1; u <= hw - 1; u++) f.set(u, y, d - 1, wallBlock(s, u, d - 1, y));
    }
    for (const u of [-hw, hw]) f.fill(u, L + 1, 0, u, wallTop, 0, ID[s.post]);
    for (let u = -hw + 1; u <= hw - 1; u++) f.set(u, wallTop, 0, plaster); // the hatch is open at L+2 and L+3, the counter under it
    f.fill(door * hw, L + 1, 2, door * hw, L + 2, 2, 0); // a doorway in the side wall
    for (const v of [1, 3]) f.set(-door * hw, L + 2, v, ID.glass);
    drawCounter(f, s, L + 1, 0, -hw + 1, hw - 1);
    drawShelves(f, s, L + 1, 2, -hw + 1, hw - 1);
    const flat = s.slope === 1, top = flat ? wallTop + 2 : drawRidge(f, s, wallTop + 1, -1, d - 1, -hw, hw, hw, plaster);
    if (flat) { // a flat roof with a parapet of fluff along the front
      f.fill(-hw, wallTop + 1, -1, hw, wallTop + 1, d - 1, slabId(s.wallKind === "plaster" ? `plaster_${s.wall}` : "oak_planks"));
      for (let u = -hw; u <= hw; u++) f.set(u, wallTop + 2, -1, canopyBlock(s, u, -1, 7));
    }
    f.fill(-door * (hw - 1), wallTop + 1, d - 1, -door * (hw - 1), top + 1, d - 1, ID.stone_wall); // the chimney
    for (let u = -hw + 1; u <= hw - 1; u++) f.set(u, wallTop, -1, canopyBlock(s, u, -1, 3)); // an awning over the hatch
    drawHem(f, s, wallTop, -hw + 1, hw - 1);
    return {keeperY: L + KEEPER_AT.kiosk.up, keeperV: KEEPER_AT.kiosk.v, edgeY: flat ? wallTop + 2 : wallTop + 1, topY: top + 1};
  },
};

/** Command. Sets a text plane prop (the sign) with the front's sign traits; `u`, `y`, `v` are local and may be fractions. */
function putSign(f, s, u, y, v, extra) {
  const g = s.sign;
  f.prop("textplane", u, y, v, {text: s.signText, icon: s.emblem, rot: f.face(0), style: "sign", colors: g.colors, w: g.w, h: g.h, yaw: g.yaw, tilt: g.tilt, lean: g.lean, front: true, ...extra});
}

/** Command. The sign, mounted on the structure in one of five ways at its own height, depth, swing and tilt, with its posts, pole or hangers. */
function drawSign(f, L, s, k) {
  const g = s.sign, width = Math.min(g.w, 2 * s.hw + 1.6);
  switch (g.mode) {
    case "none": break; // no sign: the front shows its trade through its build (signs/rule.js)
    case "fascia": { // flat under the eave, over the window
      putSign(f, s, 0, L + 4.5, -1, {w: width, h: Math.min(g.h, 1), lean: Math.min(g.lean, FASCIA_LEAN_MAX), yaw: g.yaw * 0.3});
      break;
    }
    case "pole": { // a pole at the corner, the board swung from its top
      const u = g.side * 2, top = k.edgeY + 3 + Math.ceil(g.lift * 2);
      f.fill(u, L + 1, -1, u, top, -1, ID.fence);
      putSign(f, s, u - g.side * (Math.min(g.w, 2.6) / 2), top - g.h / 2 + 0.3 - (g.lift * 2) % 1 * 0.8, -1, {w: Math.min(g.w, 2.6), yaw: g.yaw * 3, lean: 0});
      break;
    }
    case "banner": { // a tall narrow banner hung from a pole at the corner
      const u = g.side * 2, h = 3.2 - g.lift, top = k.edgeY + 2 + Math.ceil(h);
      f.fill(u, L + 1, -1, u, top, -1, ID.fence);
      putSign(f, s, u - g.side * 0.85, top - h / 2 - 0.2, -1, {w: 1.3, h, lean: 0.1});
      break;
    }
    case "easel": { // a chalk board on the ground in front, leaning back
      const u = g.side * Math.min(2, s.hw + 1);
      putSign(f, s, u, L + 1.9, -1, {w: Math.min(g.w, 2.2), h: 1.2, lean: 0.3, tilt: g.tilt * 2, yaw: g.yaw * 2, colors: CHALK_SIGN});
      f.set(u, L + 1, -1, ID.fence);
      break;
    }
    default: { // "board": on two posts standing on the front edge of the roof
      const bottom = k.edgeY + 1 + g.lift, half = Math.min(2, Math.floor(width / 2 - 0.2));
      for (const u of [-half, half]) f.fill(u, k.edgeY + 1, -1, u, Math.floor(bottom) + 1, -1, ID.fence);
      putSign(f, s, 0, bottom + g.h / 2, -1, {w: width});
    }
  }
}

/** Command. Round the front: a lamp under the front edge, two props outside it (clear of the walk), a rope to queue along, bunting along the front edge. */
function drawYard(f, L, s, k) {
  const under = k.edgeY - 1, side = s.lampSide, key = LAMPS[s.lamp], outer = 2;
  if (key && under >= L + 3 && f.get(side, under, -1) === 0 && f.get(side, under + 1, -1) !== 0) f.set(side, under, -1, ID[key]);
  s.props.forEach((p, i) => {
    const u = i ? outer : -outer, v = s.hw === 2 || s.type === "cart" ? -1 : 1 + s.propsAt[i];
    if (f.get(u, L + 1, v) === 0) f.set(u, L + 1, v, ID[p]);
  });
  if (s.queue) for (const u of [-1, 1]) if (f.get(u, L + 1, -1) === 0) f.set(u, L + 1, -1, ID.rope_rail);
  if (s.bunting && under >= L + 3) for (let u = -2; u <= 2; u++) if ((u & 1) && f.get(u, under, -1) === 0) f.set(u, under, -1, ID[`fluff_${canopyColour(s, u, 3)}`]);
}

/**
 * Query. The words on the sign of a front, or null for no sign. A world older than ERA_SIGNS: the front's trade label, always (as it was made). A newer world
 * (signs/rule.js): the keeper's name at SHOP_SIGN_SHARE of the fronts, nothing on the rest; a front with no keeper has none.
 *
 * @param {object} f - frame @param {number} L - ground y @param {object} s - a frontSpec @param {boolean} keeper - whether a keeper stands in it
 * @returns {string|null}
 */
function signTextOf(f, L, s, keeper) {
  if (!ruleApplies(f.era)) return s.title;
  if (!keeper) return null;
  const at = KEEPER_AT[s.type];
  return signTextFor(spawnKeyOf("gnome", f.wx(0, at.v), L + at.up, f.wz(0, at.v)), s.shop);
}

/**
 * Command. Draws a front into a frame: the structure of its type, the counter with goods, the sign, the lamp, props and rope, then the keeper. The frame's front is
 * v = 0; everything stays inside LOT and FRONT_CLEAR blocks above the ground.
 *
 * @param {object} f - frame (structures/kit.js makeFrame, or townparts.js offsetFrame)
 * @param {number} L - ground y
 * @param {object} s - a frontSpec
 * @param {{keeper?: boolean}} [o] - keeper: false leaves the gnome out
 * @returns {{keeperAt: number[]}} local [u, y, v] of the keeper
 */
export function drawFront(f, L, s, {keeper = true} = {}) {
  f.fill(LOT.u0, L + 1, LOT.v0, LOT.u1, L + FRONT_CLEAR, LOT.v1, 0, id => id !== 0);
  const text = signTextOf(f, L, s, keeper), signed = text ? {...s, signText: text} : {...s, sign: {...s.sign, mode: "none"}};
  const k = DRAWERS[s.type]?.(f, L, signed);
  if (!k) throw new Error(`fronts: unknown type "${s.type}"`);
  drawSign(f, L, signed, k);
  drawYard(f, L, s, k);
  if (keeper) f.spawn("gnome", 0, k.keeperY, k.keeperV, {shop: s.shop, front: true});
  return {keeperAt: [0, k.keeperY, k.keeperV]};
}

/**
 * Pure function. `n` role keys for a context, no repeat before every role has stood once (a fair draws FAIR_ROLES, anything else the shop kinds).
 *
 * @example rolesFor("fair", 3, 1).length // 3
 * @example new Set(rolesFor("market", KINDS.length, 5)).size === KINDS.length // true
 */
export function rolesFor(context, n, seed) {
  const list = context === "fair" ? [...FAIR_ROLE_KEYS] : KINDS.map(k => k.key), r = rng(hash3(seed, n, 3, 0x70e5));
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return Array.from({length: n}, (_, i) => list[i % list.length]);
}
