/**
 * Pieces of the market towns, drawn through a local frame (see kit.js): multi-storey town houses and shops, the plaza with its
 * Lantern Shrine, the town hall, parks, workshop yards, street lamps and gates. Local north is -v; the front of a building is v = 0
 * and its depth grows toward +v. Every function is a Command: it writes blocks into the frame's column.
 */
import {compassWord} from "../pets/rules.js"; // the finger post to the vet (pets/)
import {ID} from "../blocks.js";
import {buildTree} from "../trees.js";
import {hash3, rng} from "../noise.js";
import {townKeyOf} from "../finds/hue.js";
import {stairId, slabId, torchId, ladderId, townBoardId, pick} from "./kit.js";
import {drawLamp, drawWell, PLASTERS, DEFAULT_DOOR} from "./buildings.js";
import {frontSpec, drawFront} from "../shops/fronts.js";
import {SHOP_KEYS} from "../trades.js";
import {KINDS} from "../shops/kinds.js";
import {drawShopDressing, drawLedgerBoard, shopKeeperV} from "../shops/interiors.js";
import {paneKeyOf} from "../shapes/materials.js";
import {furnishLiving, furnishUpperRoom} from "../furniture/interiors.js";

/** Height of one storey in blocks: a floor row, then three rows of room. */
export const STOREY = 4;
/** Roof overhang past the walls. */
const EAVE = 1;
/** Roof families for gabled roofs. */
export const ROOF_FAMILIES = ["shingle_red", "shingle_blue", "shingle_green", "thatch", "slate_tile"];
/** Wall plasters and timber used by the town houses. */
export const WALL_PLASTERS = PLASTERS;
export const TOWN_BEAMS = ["oak_log", "pine_log", "cloud_log"];
/** Window glass choices. */
const PANES = ["glass", "glass", "glass_amber", "glass_blue"];

/** Hash salt of the market stalls' fronts (shops/fronts.js). */
const MARKET_SALT = 7311;

/** Height above the hall floor (blocks) of the middle of the Town ledger board on the back wall. */
const HALL_BOARD_Y = 4.3;

/**
 * Per shop theme: the awning colours, the stock props on the counter and shelf, and the floor block. One row per shop kind of shops/kinds.js.
 * counter: blocks placed on the counter row (cycled across the counter cells).
 */
export const SHOP_LOOK = Object.fromEntries(KINDS.map(k => [k.key, k.look]));
if (SHOP_KEYS.some(k => !SHOP_LOOK[k])) throw new Error("townparts.js: every shop theme in trades.js needs a SHOP_LOOK entry");

/**
 * Command. A gabled roof over a box: stairs climb from the eaves to a ridge along v, the gable ends are filled with `wall`.
 *
 * @param {object} f - frame
 * @param {{y0: number, hw: number, d: number, family: string, wall: string, noEave?: number, noBackEave?: boolean}} s - noEave -1 or 1: the side (local u) that gets no eave, noBackEave: none over the back wall; y0 = y of the lowest roof row (the eave); the row of `wall` under the first course at both gable ends starts here
 */
export function drawGableRoof(f, s) {
  const {y0, hw, d} = s, end = d - 1 + (s.noBackEave ? 0 : EAVE); // last row of the roof along v
  if (s.noEave) f.fill(s.noEave * hw, y0, 0, s.noEave * hw, y0, d - 1, ID[s.wall]); // the wall top on the bare side, under the first course
  for (let j = hw + EAVE; j >= 0; j--) {
    const y = y0 + (hw + EAVE - j);
    if (j === 0) f.fill(0, y, -EAVE, 0, y, end, ID[s.family]);
    else {
      const bare = j === hw + EAVE ? s.noEave : 0; // the side without an eave: a neighbour's eave covers the gap (town.js planRows)
      if (bare !== -1) f.fill(-j, y, -EAVE, -j, y, end, stairId(s.family, f.face(1)));
      if (bare !== 1) f.fill(j, y, -EAVE, j, y, end, stairId(s.family, f.face(3)));
    }
    if (j <= hw) for (const v of [0, d - 1]) { f.fill(-j, y0, v, -j, y - 1, v, ID[s.wall]); f.fill(j, y0, v, j, y - 1, v, ID[s.wall]); } // from y0: the row under the first course is the gable's base, or the end wall has a slit
  }
}

/**
 * Command. A town house or shop. Ground storey in `base` blocks, upper storeys in plaster, timber corner posts, glass windows, a front door
 * at u = 0, a gabled or flat roof, optional striped awning, counter with a storekeeper spawn, balcony and chimney.
 *
 * @param {object} f - frame (front at v = 0, body toward +v)
 * @param {object} s - spec: L ground y, hw half width (width 2hw+1), d depth (>= 4), floors 1..3, wall/base/beam block keys, roof family key or null for flat,
 *   shop theme key or null, balcony bool, chimney bool, pane glass key
 */
export function drawTownhouse(f, s) {
  const {L, hw, d, floors} = s, top = L + STOREY * floors;
  const wall = ID[s.wall], base = ID[s.base], beam = ID[s.beam], pane = ID[paneKeyOf(s.pane ?? "glass")]; // window glass becomes thin panes that join the wall (shapes/)
  const look = s.shop ? SHOP_LOOK[s.shop] : null;
  const floorKey = look ? s.shopFloor ?? look.floor : s.floor ?? "oak_planks";
  f.fill(-hw, L, 0, hw, L, d - 1, ID[floorKey]);
  for (const [u0, v0, u1, v1] of [[-hw, 0, hw, 0], [-hw, d - 1, hw, d - 1], [-hw, 0, -hw, d - 1], [hw, 0, hw, d - 1]]) {
    f.fill(u0, L + 1, v0, u1, L + STOREY - 1, v1, base);
    if (floors > 1) f.fill(u0, L + STOREY, v0, u1, top - 1, v1, wall);
  }
  f.fill(-hw + 1, L + 1, 1, hw - 1, top, d - 2, 0);
  for (const [u, v] of [[-hw, 0], [hw, 0], [-hw, d - 1], [hw, d - 1]]) f.fill(u, L + 1, v, u, top - 1, v, beam);
  // storey floors with a ladder hole in the back corner
  for (let k = 1; k < floors; k++) {
    f.fill(-hw + 1, L + STOREY * k, 1, hw - 1, L + STOREY * k, d - 2, ID[s.floor ?? "oak_planks"]);
    f.set(hw - 1, L + STOREY * k, d - 2, 0);
  }
  if (floors > 1) f.fill(hw - 1, L + 1, d - 2, hw - 1, top - 1, d - 2, ladderId(f.face(0)));
  // windows on every storey: both front sides, side walls, back
  for (let k = 0; k < floors; k++) {
    const y = L + STOREY * k + 2;
    if (k > 0 || !look) for (const u of [-(hw - 1), hw - 1]) if (u !== 0) f.set(u, y, 0, pane);
    for (const v of d >= 7 ? [2, d - 3] : [Math.floor(d / 2)]) { f.set(-hw, y, v, pane); f.set(hw, y, v, pane); }
    f.set(0, y, d - 1, pane);
  }
  // the big shop window on the ground storey, then the front door over it (a wide sliding door takes a pane or two)
  if (look) {
    for (let u = -hw + 1; u <= hw - 1; u++) if (u !== 0) f.fill(u, L + 2, 0, u, L + 3, 0, pane);
    f.set(0, L + 3, 0, pane);
    const [ca, cb] = look.awning;
    for (let u = -hw; u <= hw; u++) for (const v of f.rot & 2 ? [-1] : [-1, -2]) f.set(u, L + 3, v, ID[`fluff_${Math.abs(u) % 2 === 0 ? ca : cb}`]); // across a street the awnings of the other row would meet: it gets the shallow one
    for (const u of [-hw - 1, hw + 1]) drawLamp(f, u, L, -1);
    // counter across the shop, shelves on the back wall, storekeeper behind the counter
    for (let u = -hw + 1; u <= hw - 1; u++) if (u !== 0) f.set(u, L + 1, 2, ID[look.counter[(u + hw) % look.counter.length]]);
    for (let u = -hw + 1; u <= hw - 1; u++) if (!(floors > 1 && u === hw - 1)) f.set(u, L + 1, d - 2, ID[look.shelf]);
    f.set(0, L + 1, d - 2, 0);
    f.spawn("gnome", 0, L + 1, shopKeeperV(d), {shop: s.shop});
  } else f.fill(0, L + STOREY - 1, 0, 0, L + STOREY - 1, 0, pane);
  f.mb((look ? s.shopDoor : null) ?? s.door ?? DEFAULT_DOOR, 0, L + 1, 0, 0, {corner: true});
  f.set(-1, L + 3, 1, torchId(f.face(2))); f.set(1, L + 3, 1, torchId(f.face(2)));
  if (!look) furnishLiving(f, L, hw, d);
  for (let k = 1; k < floors; k++) furnishUpperRoom(f, L + STOREY * k, hw, d);
  if (look) drawShopDressing(f, s); // goods on the counter and shelves, the sign over the door, a grand shop's floor stands (shops/interiors.js)
  // balcony: a railed ledge over the door on the first upper storey
  if (s.balcony && floors > 1) {
    for (let u = -1; u <= 1; u++) f.set(u, L + STOREY, -1, slabId("oak_planks"));
    for (const u of [-1, 1]) f.set(u, L + STOREY + 1, -1, ID.fence); // the rail leaves the middle open: a fence in front of the door shuts it
    f.mb(s.door ?? DEFAULT_DOOR, 0, L + STOREY + 1, 0, 0, {corner: true}); // the balcony door (a bare gap in the wall was a hole)
  }
  // roof
  if (s.roof) drawGableRoof(f, {y0: top, hw, d, family: s.roof, wall: s.wall, noEave: s.noEave, noBackEave: s.noBackEave});
  else {
    f.fill(-hw, top, 0, hw, top, d - 1, ID.polished);
    for (const [u0, v0, u1, v1] of [[-hw, 0, hw, 0], [-hw, d - 1, hw, d - 1], [-hw, 0, -hw, d - 1], [hw, 0, hw, d - 1]]) f.fill(u0, top + 1, v0, u1, top + 1, v1, ID.stone_wall);
    f.set(hw - 1, top + 1, d - 2, ID.lantern);
  }
  if (s.chimney) { f.fill(hw + 1, L + 1, d - 2, hw + 1, top + hw + 1, d - 2, ID.rubble_brick); f.set(hw + 1, top + hw + 2, d - 2, ID.stone_wall); }
}

/**
 * Command. The plaza: a paved square (u, v from -5 to 5) with a checker pattern, a raised dais, four pillars under a ring roof and the
 * Lantern Shrine block on a pedestal in the middle, benches, corner lamps and planters. The shrine block `shrine_dark` stands at local (0, L + 2, 0).
 *
 * @param {object} f - frame centred on the plaza centre
 * @param {number} L - ground y
 */
export function drawPlaza(f, L, vetDoor = () => null) {
  for (let u = -5; u <= 5; u++) for (let v = -5; v <= 5; v++) f.set(u, L, v, (u + v) % 2 === 0 ? ID.polished : ID.stone_brick);
  f.fill(-5, L + 1, -5, 5, L + 6, 5, 0, id => id !== 0);
  f.fill(-2, L + 1, -2, 2, L + 1, 2, ID.chalk_brick);
  for (const [u, v] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) f.fill(u, L + 2, v, u, L + 5, v, ID.pillar);
  f.fill(-2, L + 6, -2, 2, L + 6, 2, slabId("polished")); f.fill(-1, L + 6, -1, 1, L + 6, 1, 0);
  f.set(0, L + 2, 0, ID.pillar); f.set(0, L + 3, 0, ID.shrine_dark);
  for (const [u, v] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) f.set(u, L + 5, v, ID.hang_lantern); // they hang from the roof ring
  f.set(0, L + 4, 0, ID.lantern); // and one stands on the shrine block
  for (const [u, v, face] of [[0, -4, 2], [0, 4, 0], [-4, 0, 1], [4, 0, 3]]) f.set(u, L + 1, v, stairId("oak_planks", f.face(face)));
  for (const [u, v] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) drawLamp(f, u, L, v);
  for (const [u, v] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { f.set(u, L + 1, v, ID.stone_wall); f.set(u, L + 2, v, ID.flower_sunpoppy); }
  drawFindsCorner(f, L);
  drawVetPost(f, L, vetDoor());
}

/** Plaza cell of the finger post that points to the vet, its fence post, and the height of the sign's middle above the ground block (pets/). */
const VET_POST = [4, -2], VET_POST_HEIGHT = 2, VET_SIGN_MIDDLE = 3.4, VET_SIGN_SIZE = [2.4, 0.9];
/**
 * Command. A finger post on the plaza that points to the vet of the town: a sign with a bandage and the compass word of the way (the vet's shop is somewhere in the
 * town; the sign says which way, and a villager says how far). Nothing is drawn when the town has no vet (a small town).
 *
 * @param {object} f - frame centred on the plaza centre @param {number} L - ground y @param {{x: number, z: number}|null} door - the vet's door in world cells, or null
 */
function drawVetPost(f, L, door) {
  if (!door) return;
  const [u, v] = VET_POST;
  f.fill(u, L + 1, v, u, L + VET_POST_HEIGHT, v, ID.fence);
  f.prop("textplane", u, L + VET_SIGN_MIDDLE, v, {text: `VET ${compassWord(door.x - f.ox, door.z - f.oz).toUpperCase()}`, icon: "bandage", rot: f.face(1), w: VET_SIGN_SIZE[0], h: VET_SIGN_SIZE[1], style: "sign"});
}

/**
 * Command. What a town plaza holds for travellers (world finds): the rumour board, two banners that take the colour of the town's light
 * (finds/hue.js), and in about half of the towns Pell the cartographer, who sells maps and buys trinkets.
 */
function drawFindsCorner(f, L) {
  f.set(3, L + 1, -4, ID.rumour_board);
  f.set(-2, L + 1, -4, townBoardId(f.face(2))); // the notice board of the settlement, facing the plaza (shops/boardblock.js)
  const town = townKeyOf(f.ox, f.oz);
  for (const [u, v] of [[3, 3], [-3, -3]]) f.prop("banner", u, L + 1, v, {rot: f.rot, town});
  if (hash3(f.ox, 0, f.oz, PELL_SALT) % 2 === 0) f.spawn("gnome", -3, L + 1, 3, {shop: "cartographer"});
}
/** Salt of the roll that decides whether Pell sells maps in a town. */
const PELL_SALT = 7641;

/**
 * Command. A town hall: stone-brick body, a columned porch with steps, a clock tower with a lantern on top. Front at v = 0, 11 wide, 9 deep.
 *
 * @param {object} f - frame (front at v = 0, centred on u = 0)
 * @param {number} L - ground y
 */
export function drawHall(f, L, townId = null) {
  const hw = 5, d = 9, H = 6;
  f.fill(-hw, L, 0, hw, L, d - 1, ID.polished);
  for (const [u0, v0, u1, v1] of [[-hw, 2, hw, 2], [-hw, d - 1, hw, d - 1], [-hw, 2, -hw, d - 1], [hw, 2, hw, d - 1]]) f.fill(u0, L + 1, v0, u1, L + H, v1, ID.stone_brick);
  f.fill(-hw + 1, L + 1, 3, hw - 1, L + H + 4, d - 2, 0);
  f.fill(-hw, L + H + 1, 2, hw, L + H + 1, d - 1, ID.polished);
  for (const [u, v] of [[-hw, 2], [hw, 2], [-hw, d - 1], [hw, d - 1]]) f.fill(u, L + 1, v, u, L + H, v, ID.pillar);
  // porch: columns in front of the doors, a slab roof, steps
  for (const u of [-4, -2, 2, 4]) f.fill(u, L + 1, 0, u, L + H - 1, 0, ID.pillar);
  f.fill(-hw, L + H, 0, hw, L + H, 1, slabId("polished"));
  f.fill(-1, L, -1, 1, L, -1, slabId("stone_brick"));
  f.mb("door_iron", 0, L + 1, 2, 0);
  for (const u of [-3, 3, -1, 1]) for (const y of [L + 3, L + 4]) f.set(u, y, 2, ID.glass_blue);
  for (const u of [-hw, hw]) for (const v of [4, 6]) f.fill(u, L + 3, v, u, L + 4, v, ID.glass_blue);
  // clock tower: a 5 x 5 shaft on the roof with a four-faced clock and a lantern top
  f.fill(-2, L + H + 2, 4, 2, L + H + 8, 8, ID.stone_brick); f.fill(-1, L + H + 2, 5, 1, L + H + 8, 7, 0);
  for (const [u, v] of [[0, 4], [0, 8], [-2, 6], [2, 6]]) f.fill(u, L + H + 5, v, u, L + H + 6, v, ID.glass_amber);
  f.fill(-2, L + H + 9, 4, 2, L + H + 9, 8, slabId("stone_brick"));
  f.fill(0, L + H + 9, 6, 0, L + H + 11, 6, ID.fence); f.set(0, L + H + 12, 6, ID.lantern);
  f.fill(0, L + H + 2, 4, 0, L + H + 3, 4, 0); // an opening from the roof into the tower
  f.fill(0, L + H + 2, 7, 0, L + H + 8, 7, ladderId(f.face(0)));
  f.fill(4, L + 1, d - 2, 4, L + H, d - 2, ladderId(f.face(0))); f.set(4, L + H + 1, d - 2, 0); // ladder from the hall up to the roof
  // interior: a counter and shelves, a banner of the Lantern
  f.fill(-3, L + 1, 6, 3, L + 1, 6, ID.workbench); f.fill(-hw + 1, L + 1, d - 2, hw - 1, L + 2, d - 2, ID.bookshelf);
  f.set(-3, L + 1, 4, ID.crate); f.set(3, L + 1, 4, ID.crate);
  for (const u of [-3, 3]) f.set(u, L + 5, 3, ID.lantern);
  f.spawn("gnome", 0, L + 1, 4);
  f.set(-hw + 1, L + 1, 5, townBoardId(f.face(1))); // a second Town Board inside the hall, against the west wall between the crates and the counter, facing the room
  if (townId) drawLedgerBoard(f, L + HALL_BOARD_Y, d - 2, townId); // the Town ledger: goods, stock and prices of the town's shops (shops/ledgerboard.js)
}

/**
 * Command. A market block (11 x 11): four striped stalls in two rows with a walkway between, crates and lamps. Storekeepers sell by theme.
 *
 * @param {object} f - frame centred on the block centre
 * @param {number} L - ground y
 * @param {() => number} r - random function
 * @param {object} shops - {a, b} two shop theme keys used by the stalls
 */
export function drawMarket(f, L, r, shops) {
  f.fill(-5, L, -5, 5, L, 5, ID.gravel); f.fill(-5, L + 1, -5, 5, L + 6, 5, 0, id => id !== 0);
  const themes = [shops.a, shops.b, shops.b, shops.a];
  [[-3, -4], [3, -4], [-3, 1], [3, 1]].forEach(([u, v], i) => {
    drawFront(offsetFrame(f, u, v), L, frontSpec(themes[i], hash3(f.ox, u + 1000 * v, f.oz, MARKET_SALT), "market"));
  });
  for (const [u, v] of [[0, -5], [0, 5]]) drawLamp(f, u, L, v);
  f.set(0, L + 1, 0, ID.barrel); f.set(1, L + 1, 0, ID.crate); f.set(-1, L + 1, 0, ID.hay_bale);
}

/** Pure function. A frame whose origin is moved by (du, dv) in the parent's local coordinates (same rotation). @example offsetFrame(f, 2, 0).set(0, 60, 0, 1) // writes at f's u = 2 */
export function offsetFrame(f, du, dv) {
  return {...f, set: (u, y, v, id) => f.set(u + du, y, v + dv, id), get: (u, y, v) => f.get(u + du, y, v + dv), fill: (u0, y0, v0, u1, y1, v1, id, only) => f.fill(u0 + du, y0, v0 + dv, u1 + du, y1, v1 + dv, id, only), spawn: (k, u, y, v, e) => f.spawn(k, u + du, y, v + dv, e), prop: (name, u, y, v, e) => f.prop(name, u + du, y, v + dv, e), mb: (key, u, y, v, facing, opts) => f.mb(key, u + du, y, v + dv, facing, opts), wx: (u, v) => f.wx(u + du, v + dv), wz: (u, v) => f.wz(u + du, v + dv)};
}

/**
 * Command. Places a tree at a world position through the column writer (cells outside the column are dropped; leaves only fill air).
 *
 * @param {object} b - column builder
 * @param {string} kind - tree kind from trees.js
 * @param {number} seed
 * @param {number} x @param {number} y @param {number} z - trunk base (the block above the ground)
 */
export function plantTree(b, kind, seed, x, y, z) {
  for (const [dx, dy, dz, id, leaf] of buildTree(kind, rng(seed))) {
    if (!b.inside(x + dx, z + dz)) continue;
    const here = b.get(x + dx, y + dy, z + dz);
    if (here === 0 || (!leaf && here > 0)) b.set(x + dx, y + dy, z + dz, id);
  }
}

/**
 * Command. A small park block: lawn, a pond with a flower ring, benches, two trees and lamps.
 *
 * @param {object} b - column builder
 * @param {object} f - frame centred on the block centre
 * @param {number} L - ground y
 * @param {number} seed
 */
export function drawPark(b, f, L, seed) {
  const r = rng(seed);
  f.fill(-5, L, -5, 5, L, 5, ID.grass); f.fill(-5, L + 1, -5, 5, L + 9, 5, 0, id => id !== 0);
  for (let u = -5; u <= 5; u++) for (let v = -5; v <= 5; v++) { const x = r(); if (x < 0.25) f.set(u, L + 1, v, ID.tallgrass); else if (x < 0.4) f.set(u, L + 1, v, [ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl][Math.floor(r() * 3)]); }
  f.fill(-1, L, -1, 1, L, 1, ID.water_8); f.fill(-2, L, -2, 2, L, 2, ID.stone_brick, id => id === ID.grass); f.fill(-1, L, -1, 1, L, 1, ID.water_8);
  f.fill(-1, L + 1, -1, 1, L + 1, 1, 0); f.set(0, L + 1, 0, ID.moonlamp);
  for (const [u, v, face] of [[-3, 0, 1], [3, 0, 3], [0, -3, 2]]) f.set(u, L + 1, v, stairId("oak_planks", f.face(face)));
  for (const [u, v] of [[-4, -4], [4, 4]]) plantTree(b, pick(["oak", "cloud", "blossom"], Math.floor(r() * 99)), Math.floor(r() * 1e9), f.wx(u, v), L + 1, f.wz(u, v));
  for (const [u, v] of [[-5, 5], [5, -5]]) drawLamp(f, u, L, v);
}

/**
 * Command. A workshop yard: a smithy shed with a forge, a well, a woodpile and crates, fenced. Dressed by `kind` 0 smithy, 1 carpenter.
 *
 * @param {object} f - frame centred on the block centre
 * @param {number} L - ground y
 * @param {number} kind - 0 or 1
 */
export function drawYard(f, L, kind) {
  f.fill(-5, L, -5, 5, L, 5, ID.gravel); f.fill(-5, L + 1, -5, 5, L + 7, 5, 0, id => id !== 0);
  for (const [u0, v0, u1, v1] of [[-5, -5, 5, -5], [-5, 5, 5, 5], [-5, -5, -5, 5], [5, -5, 5, 5]]) f.fill(u0, L + 1, v0, u1, L + 1, v1, ID.fence);
  f.set(0, L + 1, -5, 0); f.set(0, L + 1, 5, 0);
  for (const u of [-3, 3]) for (const v of [-3, 3]) f.fill(u, L + 1, v, u, L + 3, v, ID.oak_log);
  f.fill(-3, L + 4, -3, 3, L + 4, 3, slabId("oak_planks"));
  if (kind === 0) { f.set(-2, L + 1, -2, ID.forge); f.set(-1, L + 1, -2, ID.barrel); f.set(2, L + 1, -2, ID.workbench); f.fill(-2, L + 2, -2, -2, L + 5, -2, ID.stone_wall); }
  else { f.set(-2, L + 1, -2, ID.workbench); f.set(2, L + 1, -2, ID.workbench); for (const u of [-2, -1, 0, 1, 2]) f.set(u, L + 1, 2, ID.oak_log); }
  f.set(2, L + 1, 2, ID.crate); f.set(-2, L + 1, 2, ID.barrel);
  drawWell(f, L);
  f.spawn("gnome", 0, L + 1, -3, {shop: kind === 0 ? "smith" : "gadgets"});
}

/**
 * Command. A town gate: two stone pillars with a lintel and a lantern, set across a street, with gate leaves standing open (two doubles and a
 * single fill the five-wide gap, local u -2..2; whoever wants the town shut can close them).
 *
 * @param {object} f - frame facing along the street (the gate stands at v = 0)
 * @param {number} L - ground y
 * @param {{gate: string}} look - the town's look (doors/palettes.js): `gate` is a double gate kind
 */
export function drawGate(f, L, look) {
  const double = look.gate, single = double.replace("_double", "");
  f.mb(double, -2, L + 1, 0, 0, {corner: true, open: 1}); f.mb(double, 0, L + 1, 0, 0, {corner: true, open: 1}); f.mb(single, 2, L + 1, 0, 0, {open: 1});
  for (const u of [-3, 3]) { f.fill(u, L + 1, 0, u, L + 5, 0, ID.stone_brick); f.set(u, L + 6, 0, ID.lantern); }
  f.fill(-3, L + 5, 0, 3, L + 5, 0, ID.stone_brick);
  f.fill(-2, L + 4, 0, 2, L + 4, 0, slabId("stone_brick", true));
  f.set(0, L + 4, 0, ID.hang_lantern); // it hangs from the lintel
}

/** Yard lot layouts: 0 a flower bed, 1 a woodpile with barrels, 2 a bench and a lamp. */
const YARD_BED = 0, YARD_WOOD = 1;
/** Height (blocks) cleared over a yard lot: trees and plants that grew there before the town. */
const YARD_CLEAR = 7;

/**
 * Command. A lot with no building (owner msg 342: lots with yards and gaps): the ground cleared, a fence on its back and two sides with the street side open, and a
 * small thing in it. The yard stands where a house or shop would, so the row keeps its rhythm and the street keeps its light.
 *
 * @param {object} f - frame (front at v = 0, centred on u = 0)
 * @param {{L: number, hw: number, d: number, variant: number}} s - ground y, half width, depth, layout (0 flower bed, 1 woodpile, 2 bench and lamp)
 */
export function drawLotYard(f, {L, hw, d, variant}) {
  f.fill(-hw, L + 1, 0, hw, L + YARD_CLEAR, d - 1, 0, id => id !== 0);
  for (const [u0, v0, u1, v1] of [[-hw, 1, -hw, d - 1], [hw, 1, hw, d - 1], [-hw, d - 1, hw, d - 1]]) f.fill(u0, L + 1, v0, u1, L + 1, v1, ID.fence);
  if (variant === YARD_BED) {
    for (const u of [-1, 1]) for (let v = 2; v <= d - 2; v++) { f.set(u, L, v, ID.tilled); f.set(u, L + 1, v, [ID.flower_sunpoppy, ID.flower_bluebell][(u + v) & 1]); }
  } else if (variant === YARD_WOOD) {
    f.fill(-hw + 1, L + 1, d - 2, -hw + 2, L + 2, d - 2, ID.oak_log); f.set(hw - 1, L + 1, d - 2, ID.barrel); f.set(hw - 1, L + 1, d - 3, ID.crate);
  } else {
    f.set(0, L + 1, d - 2, stairId("oak_planks", f.face(0))); drawLamp(f, hw - 1, L, 1);
  }
}
