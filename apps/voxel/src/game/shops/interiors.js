/**
 * The inside and the sign of a generated shop (owner msg 278): what stands on the counter, on top of the shelves and in the corners of each shop
 * kind, bigger rooms for the grand kinds, and the sign over the door with the shop's picture and name. townparts.js `drawTownhouse` calls
 * `drawShopDressing` after it has put in the walls, the counter row and the shelf row. Every function is a Command on a frame (structures/kit.js).
 */
import {ID} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {KIND} from "./kinds.js";
import {ruleApplies, signTextFor, spawnKeyOf} from "../signs/rule.js";

/**
 * Pure function. The row (v) the keeper of a town shop of depth d stands in: behind the counter, at most 3 rows in (structures/townparts.js spawns it there, and
 * the sign rule names the sign after the keeper that stands there).
 *
 * @example shopKeeperV(7) // 3
 * @example shopKeeperV(5) // 2
 */
export const shopKeeperV = d => Math.min(d - 3, 3);

/** Height of the awning's top above the ground block (the sign never dips below it), and the ranges of a sign's height (blocks), lift over the awning, depth (how far it leans back onto the wall) and swing and tilt (radians). */
const AWNING_TOP = 4, SIGN_HEIGHT = [0.9, 1.3], SIGN_LIFT = [0, 0.3], SIGN_LEAN = [0.1, 0.5], SIGN_SWING = 0.08, SIGN_TILT = 0.03;
/** How many signs of a shop's own width fit: the sign is up to this many blocks narrower than the front, and the plank is the keeper's tunic darkened to this share. */
const SIGN_NARROW = 0.9, SIGN_PLANK_SHARE = 0.5;
/** Hash salt of the sign of one shop. */
const SIGN_SALT = 7315;
/** A sign is this much narrower than the shop front (blocks), so it does not touch the corner posts. */
const SIGN_MARGIN = 0.4;
/** Storey height in blocks (the same as townparts.js STOREY: a floor row and three rows of room). */
const STOREY = 4;

/**
 * What each kind puts out: `top` on the shelf row (y + 1 over the shelf), `counter` on the counter row, `corners` on the floor at the front corners,
 * `island` on the floor of a grand shop in two rows (tables and stands to walk round). Block keys of blocks.js.
 */
export const DECO = {
  bakery: {top: ["goods_pans", "hay_bale"], counter: ["pumpkin", "goods_mugs"], corners: ["barrel", "hay_bale"], island: ["crate", "barrel"]},
  lamps: {top: ["lantern", "candle_holder", "lantern_paper_warm"], counter: ["candle_holder", "lantern"], corners: ["lamp_floor_brass", "lamp_floor_white"], island: ["lamp_floor_brass", "candle_holder"]},
  outfitter: {top: ["fluff_blue", "fluff_white"], counter: ["fluff_red", "fluff_green"], corners: ["coat_rack", "mirror_standing"], island: ["armor_stand", "fluff_blue"]},
  smith: {top: ["goods_pans", "goods_toys"], counter: ["anvil", "goods_mugs"], corners: ["whetwheel", "anvil"], island: ["anvil", "crate"]},
  maps: {top: ["clock_light", "lantern_paper_blue"], counter: ["map_table", "goods_plants"], corners: ["map_table", "mirror_standing"], island: ["map_table", "crate"]},
  toys: {top: ["toy_bear", "toy_blocks", "fluff_yellow"], counter: ["toy_blocks", "toy_bear"], corners: ["toy_chest", "beanbag_red"], island: ["toy_chest", "beanbag_blue"]},
  grocer: {top: ["watermelon", "pumpkin"], counter: ["goods_plants", "pumpkin"], corners: ["barrel", "hay_bale"], island: ["crate", "barrel"]},
  gadgets: {top: ["goods_toys", "lantern"], counter: ["goods_toys", "lantern"], corners: ["tinker_table", "workbench"], island: ["tinker_table", "crate"]},
  potion: {top: ["lt_bottle_glass", "glowcap", "lt_bottle_glass"], counter: ["lt_bottle_glass", "flower_pot"], corners: ["cauldron", "plant_fern"], island: ["cauldron", "plant_fern"]},
  vet: {top: ["lt_bottle_glass", "goods_candles", "toy_bear"], counter: ["toy_bear", "lt_bottle_glass"], corners: ["hay_bale", "coat_rack"], island: ["hay_bale", "plant_fern"]},
  clinic: {top: ["lt_bottle_glass", "goods_candles", "lt_bottle_glass"], counter: ["goods_plants", "lt_bottle_glass"], corners: ["plant_fern", "coat_rack"], island: ["cauldron", "plant_fern"]},
  candy: {top: ["fluff_pink", "fluff_white", "fluff_red"], counter: ["goods_candles", "fluff_pink"], corners: ["barrel", "fluff_pink"], island: ["crate", "fluff_pink"]},
  provisions: {top: ["goods_mugs", "hay_bale"], counter: ["goods_mugs", "pumpkin"], corners: ["barrel", "crate"], island: ["crate", "barrel"]},
  butcher: {top: ["goods_pans", "goods_toys"], counter: ["goods_pans", "goods_mugs"], corners: ["barrel", "crate"], island: ["crate", "barrel"]},
  fishmonger: {top: ["goods_mugs", "goods_toys"], counter: ["fish_tank", "goods_mugs"], corners: ["fish_tank", "barrel"], island: ["fish_tank", "barrel"]},
  greengrocer: {top: ["watermelon", "pumpkin", "goods_plants"], counter: ["goods_plants", "pumpkin"], corners: ["hay_bale", "crate"], island: ["crate", "hay_bale"]},
  weaponsmith: {top: ["goods_toys", "whetwheel"], counter: ["anvil", "goods_toys"], corners: ["gun_rack", "armor_stand"], island: ["gun_rack", "armor_stand"]},
  armourer: {top: ["goods_toys", "mirror_standing"], counter: ["mirror_standing", "goods_toys"], corners: ["armor_stand", "anvil"], island: ["armor_stand", "anvil"]},
  bookshop: {top: ["goods_candles", "goods_plants"], counter: ["goods_plants", "lantern"], corners: ["bookcase_oak", "chair_oak"], island: ["bookcase_oak", "table_round_oak"]},
  linking: {top: ["lantern", "candle_holder"], counter: ["candle_holder", "lantern"], corners: ["bookcase_oak", "lamp_floor_brass"], island: ["bookcase_oak", "lamp_floor_brass"]},
  pets: {top: ["hay_bale", "toy_bear"], counter: ["toy_bear", "goods_toys"], corners: ["hay_bale", "crate"], island: ["hay_bale", "crate"]},
  garden: {top: ["goods_plants", "plant_bush"], counter: ["flower_pot", "goods_plants"], corners: ["planter_box", "compost_bin"], island: ["planter_box", "hay_bale"]},
  jeweller: {top: ["lantern", "mirror_standing"], counter: ["lumen", "lantern"], corners: ["lamp_floor_brass", "mirror_standing"], island: ["cabinet_glass_oak", "lamp_floor_brass"]},
  tailor: {top: ["fluff_red", "fluff_blue", "fluff_yellow"], counter: ["fluff_pink", "fluff_teal"], corners: ["loom", "mirror_standing"], island: ["loom", "fluff_purple"]},
  furnishing: {top: ["lamp_table_white", "plant_ficus"], counter: ["lamp_desk", "goods_plants"], corners: ["armchair_blue", "plant_palm"], island: ["sofa_gray", "table_coffee_oak"]},
  music: {top: ["music_box", "bell"], counter: ["music_box", "bell"], corners: ["jukebox", "speaker_box"], island: ["jukebox", "speaker_box"]},
  curio: {top: ["bell", "statue"], counter: ["bell", "lantern"], corners: ["statue", "old_urn"], island: ["statue", "old_urn"]},
  tavern: {top: ["goods_mugs", "goods_mugs"], counter: ["goods_mugs", "candle_holder"], corners: ["barrel", "rumour_board"], island: ["table_round_oak", "stool_oak"]},
  pawn: {top: ["clock_dark", "goods_toys"], counter: ["clock_dark", "lantern"], corners: ["trunk", "crate"], island: ["trunk", "crate"]},
  spaceoutfit: {top: ["lab_light", "goods_toys"], counter: ["lab_button", "lantern"], corners: ["lab_case", "armor_stand"], island: ["lab_case", "crate"]},
  boatshop: {top: ["rope_rail", "goods_toys"], counter: ["fish_tank", "rope_rail"], corners: ["barrel", "crate"], island: ["crate", "barrel"]},
};
/** Blocks a kind needs that may not exist: none; the shop tests check every key of DECO and of the kind looks against the block registry. */

/** Pure function. A hex colour "#rrggbb" scaled toward black. @example darken("#ff8000", 0.5) // "#804000" */
export const darken = (hex, k) => "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

/**
 * Command. Puts the sign over the shop door: a plank sign with the picture of the shop's emblem item and the shop's name, on the front wall above
 * the awning, facing the street. Every shop rolls its own from where it stands: its height over the awning, its depth, a little swing and tilt, its
 * width and the plank colour (the keeper's tunic, darkened), so a street of shops has signs at many heights and angles.
 *
 * @param {object} f - frame (front at v = 0)
 * @param {number} L - ground y
 * @param {number} hw - half width of the shop
 * @param {string} key - shop kind key
 * @param {number} d - depth of the shop (where its keeper stands: shopKeeperV)
 *
 * Era ERA_SIGNS and later (signs/rule.js): most shops have no sign; one that has it names its keeper ("TILLY'S"), a tavern its pub. Older worlds: the shop's name, always.
 */
export function drawShopSign(f, L, hw, key, d) {
  const kind = KIND[key], text = ruleApplies(f.era) ? signTextFor(spawnKeyOf("gnome", f.wx(0, shopKeeperV(d)), L + 1, f.wz(0, shopKeeperV(d))), key) : kind.name.toUpperCase();
  if (!text) return;
  const r = rng(hash3(f.ox, L, f.oz, SIGN_SALT)), between = ([lo, hi]) => lo + r() * (hi - lo);
  const h = between(SIGN_HEIGHT), width = 2 * hw + 1 - SIGN_MARGIN - r() * SIGN_NARROW, bg = darken(kind.tunic, SIGN_PLANK_SHARE);
  f.prop("textplane", 0, L + AWNING_TOP + h / 2 + between(SIGN_LIFT), -1, {text, icon: kind.emblem, rot: f.face(0), w: width, h, style: "sign", lean: between(SIGN_LEAN),
    yaw: (r() * 2 - 1) * SIGN_SWING, tilt: (r() * 2 - 1) * SIGN_TILT, colors: {bg, fg: "#f4ead0", edge: darken(bg, SIGN_PLANK_SHARE)}});
}

/**
 * Pure function. The goods standing on a shop's shelves and counter: one cell each, with the block that stands there. The runtime takes the goods
 * away (and puts them back) as the shop's stock falls and rises, so the same list draws the shop and tells what to restore.
 *
 * @param {{L: number, hw: number, d: number, floors: number, shop: string}} s - the building
 * @returns {Array<{u: number, y: number, v: number, block: string, row: "top"|"counter"}>} local cells (front at v = 0, door at u = 0)
 *
 * @example stockCells({L: 50, hw: 2, d: 7, floors: 2, shop: "potion"}).filter(c => c.row === "top").length // 1 (the cell over the ladder stays empty)
 */
export function stockCells(s) {
  const {L, hw, d, shop} = s, deco = DECO[shop], out = [];
  let i = 0;
  for (let u = -hw + 1; u <= hw - 1; u++) {
    if (u === 0) continue;
    if (!(s.floors > 1 && u === hw - 1)) out.push({u, y: L + 2, v: d - 2, block: deco.top[i % deco.top.length], row: "top"}); // goods on the shelves (not over the ladder)
    if (Math.abs(u) % 2 === 1) out.push({u, y: L + 2, v: 2, block: deco.counter[i % deco.counter.length], row: "counter"});
    i++;
  }
  return out;
}

/**
 * Command. Dresses the inside of a shop: goods on the counter and on top of the shelves, display pieces in the front corners, and for a grand
 * shop two rows of tables or stands on the floor. A tavern also gets a rumour board downstairs and beds upstairs.
 *
 * @param {object} f - frame (front at v = 0)
 * @param {{L: number, hw: number, d: number, floors: number, shop: string}} s - the building
 */
export function drawShopDressing(f, s) {
  const {L, hw, d, shop} = s, deco = DECO[shop], kind = KIND[shop];
  for (const c of stockCells(s)) f.set(c.u, c.y, c.v, ID[c.block]);
  f.set(-(hw - 1), L + 1, 1, ID[deco.corners[0]]);
  f.set(hw - 1, L + 1, 1, ID[deco.corners[1]]);
  if (kind.size === "grand") for (let u = -hw + 2; u <= hw - 2; u++) if (Math.abs(u) >= 2) for (const v of [5, 6]) if (v < d - 2) f.set(u, L + 1, v, ID[deco.island[(v + u) & 1]]);
  drawShopSign(f, L, hw, shop, d);
  if (shop === "tavern") for (let k = 1; k < s.floors; k++) for (const v of [2, d - 3]) f.set(-hw + 1, L + STOREY * k + 1, v, ID.cot);
}

/** Board size (blocks) of the Town ledger in the town hall, and how far (blocks) it stands off the wall it hangs on. */
const BOARD_W = 7, BOARD_H = 2.2, BOARD_LEAN = 0.42;

/**
 * Command (generator). Writes the spot of the Town ledger on the back wall of the hall; shops/ledgerboard.js draws it in the browser.
 *
 * @param {object} f - frame (the hall's) @param {number} y - world height of the middle of the board @param {number} v - the wall's inner cell row @param {string} townId - "town:cx,cz"
 */
export function drawLedgerBoard(f, y, v, townId) {
  f.prop("ledgerboard", 0, y, v, {rot: f.face(0), w: BOARD_W, h: BOARD_H, lean: BOARD_LEAN, town: townId});
}
