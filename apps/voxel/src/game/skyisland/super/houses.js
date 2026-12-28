/**
 * The buildings of the super island, in a half-timbered, stone-footed, slate-roofed look (a market town of the old north: jettied upper floors, dark beams over pale plaster,
 * steep gables, red brick chimneys). Each function draws into a `Frame` (frame.js): u across the front, v away from the street, y up; the floor row of a building is `level`
 * (the ground row of its pad). They return the things the island needs afterwards: the door cell, where people stand.
 */
import {KINDS} from "../../shops/kinds.js";

/** Storey height (floor row to floor row), rows of wall per storey, and the beam row on top of each storey. */
const STOREY = 4, WALL_ROWS = 3;
/** Window spacing along a wall (cells), and the share of stone blocks that are rubble in a stone footing. */
const STUD_STEP = 3, RUBBLE_SHARE = 0.25;
/** The plaster colours of the walls and the roof families (a family has stairs, slabs and a full block). */
export const PLASTERS = ["plaster_white", "plaster_yellow", "plaster_white", "plaster_pink", "plaster_teal", "plaster_orange"];
export const SLATE_ROOFS = ["slate_tile", "slate_tile", "red_brick", "slate_tile"];
const BEAM = "bog_planks", POST = "oak_log", FLOOR = "oak_planks";

/** Pure function. A stable 0..1 number for a cell (a footing that is not a pattern). @example mix(3, 4) === mix(3, 4) // true */
export const mix = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/**
 * Command. A gable roof over a rectangle: stairs of `family` stepping up to a ridge along v, with a one cell overhang at eaves and gable ends (a thatch roof, `family: "thatch"`, is stepped full blocks).
 * The gable ends are closed with `gable` material under the roof. Rows from `base` (the eave row).
 *
 * @param {import("./frame.js").Frame} fr
 * @param {number} hw - half width (walls at u = -hw and hw)
 * @param {number} v0 @param {number} v1 - first and last wall cell along v
 * @param {number} base - eave row
 * @param {string} family @param {string} gable
 * @returns {number} the row of the ridge
 */
export function gableRoof(fr, hw, v0, v1, base, family, gable) {
  const thatch = family === "thatch";
  for (let v = v0 - 1; v <= v1 + 1; v++) for (let k = 0; k <= hw; k++) for (const side of [-1, 1]) {
    const a = hw + 1 - k;
    if (thatch) { fr.put(side * a, base + k, v, "thatch"); fr.put(side * Math.max(0, a - 1), base + k, v, "thatch"); } // two cells per tread
    else fr.stair(family, side * a, base + k, v, -side, 0);
    if (!thatch && a === 1) fr.put(0, base + k, v, family);
  }
  for (const v of [v0, v1]) for (let k = 0; k <= hw; k++) for (let u = -(hw - k); u <= hw - k; u++) fr.put(u, base + k, v, gable);
  for (let v = v0 - 1; v <= v1 + 1; v++) fr.put(0, base + hw, v, thatch ? "thatch" : family); // the ridge
  return base + hw;
}

/** Command. A door: an opening two rows high with a lintel, a step, and a lantern on each side. */
function doorway(fr, u, y, v, du, dv) {
  fr.put(u, y, v, 0); fr.put(u, y + 1, v, 0); fr.put(u, y + 2, v, BEAM);
  fr.put(u, y - 1, v + dv, "stone_brick");
}

/**
 * Command. A timber-framed house.
 *
 * @param {import("./frame.js").Frame} fr
 * @param {object} o
 * @param {number} o.level - floor row @param {number} o.w - width across (odd) @param {number} o.d - depth
 * @param {number} [o.floors] - storeys (1 to 3) @param {string} [o.footing] - ground floor wall: "stone" or "plaster"
 * @param {string} [o.wall] - plaster block @param {string} [o.roof] - roof family ("slate_tile", "red_brick", "thatch", "oak_planks")
 * @param {boolean} [o.jetty] - upper floors overhang the street by one @param {boolean} [o.chimney]
 * @returns {{door: number[], top: number}} the door's frame cell and the highest row used
 */
export function timberHouse(fr, o) {
  const {level: L, w, d, floors = 2, footing = "stone", wall = "plaster_white", roof = "slate_tile", jetty = true, chimney = true} = o, hw = (w - 1) / 2;
  const fillFloor = (y, vMin) => { for (let u = -hw; u <= hw; u++) for (let v = vMin; v < d; v++) fr.put(u, y, v, FLOOR); };
  fillFloor(L, 0);
  for (let s = 0; s < floors; s++) {
    const y0 = L + 1 + s * STOREY, vMin = s >= 1 && jetty ? -1 : 0;
    if (s >= 1) fillFloor(y0 - 1, vMin); // the floor of this storey, over the one below, leaning out over the street
    for (let u = -hw; u <= hw; u++) for (let v = vMin; v < d; v++) {
      const edge = Math.abs(u) === hw || v === vMin || v === d - 1;
      if (!edge) { for (let k = 0; k < WALL_ROWS; k++) fr.put(u, y0 + k, v, 0); continue; }
      const corner = Math.abs(u) === hw && (v === vMin || v === d - 1);
      const alongFront = v === vMin || v === d - 1, step = alongFront ? u + hw : v - vMin;
      const stud = !corner && step % STUD_STEP === 0, window = !corner && !stud && step % STUD_STEP === 1;
      for (let k = 0; k < WALL_ROWS; k++) {
        const y = y0 + k;
        let key = corner ? POST : stud ? BEAM : k === 1 && window ? "glass" : wall;
        if (s === 0 && footing === "stone" && !corner) key = k === 1 && window ? "glass" : stud ? BEAM : mix(u * 7 + v, y) < RUBBLE_SHARE ? "rubble_brick" : "stone_brick";
        fr.put(u, y, v, key);
      }
    }
    // the beam row over the wall: a dark band under the next floor or the roof
    for (let u = -hw; u <= hw; u++) for (let v = vMin; v < d; v++) if (Math.abs(u) === hw || v === vMin || v === d - 1) fr.put(u, y0 + WALL_ROWS, v, BEAM);
  }
  // posts under the jetty and a door
  if (jetty && floors >= 2) for (const u of [-hw, hw]) for (let y = L + 1; y < L + 1 + STOREY; y++) fr.put(u, y, -1, POST);
  doorway(fr, 0, L + 1, 0, 0, -1);
  fr.put(0, L, -1, "stone_brick");
  const wallTop = L + floors * STOREY, ridge = gableRoof(fr, hw, floors >= 2 && jetty ? -1 : 0, d - 1, wallTop, roof, wall);
  let top = ridge + 1;
  if (chimney) {
    const cu = hw - 1, cv = d - 2;
    for (let y = L + 1; y <= ridge + 2; y++) fr.put(cu, y, cv, "red_brick");
    fr.put(cu, ridge + 3, cv, "stone_brick_slab");
    top = ridge + 3;
  }
  // a stair to the upper floors, along the left wall behind the door
  for (let s = 0; s < floors - 1; s++) {
    const y0 = L + 1 + s * STOREY;
    for (let k = 0; k < STOREY; k++) fr.stair("oak_planks", -hw + 1, y0 + k, 1 + k, 0, 1);
    for (let k = 0; k < STOREY - 1; k++) fr.put(-hw + 1, y0 + STOREY, 1 + k, 0); // open the floor over the stair
  }
  fr.put(hw - 1, L + 1, 1, "lantern");
  return {door: [0, -1], top};
}

/** Command. Awning over a shop door: coloured cloth on two posts, with a lantern. `awning`: two cloth colours. */
export function awning(fr, level, awningColours) {
  for (const u of [-2, 2]) { fr.put(u, level + 1, -2, "fence"); fr.put(u, level + 2, -2, "fence"); }
  for (let u = -2; u <= 2; u++) for (let v = -2; v <= -1; v++) fr.put(u, level + 3, v, `fluff_${awningColours[(u + 2 + v + 2) % 2]}`);
  fr.put(0, level + 2, -2, "lantern_chained");
}

/**
 * Command. A shop: a timber house with a counter across the room, shelves on the back wall, goods, and an awning. Returns where the keeper stands.
 *
 * @param {import("./frame.js").Frame} fr @param {object} o - as timberHouse, plus `shop` (a shops/kinds.js key)
 * @returns {{door: number[], top: number, keeper: {u: number, v: number, y: number}}}
 */
export function shopHouse(fr, o) {
  const kind = KINDS.find(k => k.key === o.shop);
  if (!kind) throw new Error(`super island: no shop kind "${o.shop}"`);
  const built = timberHouse(fr, {...o, footing: o.footing ?? "stone"}), L = o.level, hw = (o.w - 1) / 2, {counter, shelf, floor} = kind.look;
  for (let u = -hw + 1; u <= hw - 1; u++) for (let v = 1; v < o.d - 1; v++) fr.put(u, L, v, floor);
  const counterV = 3;
  for (let u = -hw + 1; u <= hw - 2; u++) fr.put(u, L + 1, counterV, counter[(u + hw) % counter.length]);
  for (let u = -hw + 1; u <= hw - 1; u++) { fr.put(u, L + 1, o.d - 2, shelf); if ((u + hw) % 2) fr.put(u, L + 2, o.d - 2, shelf); }
  awning(fr, L, kind.look.awning);
  return {...built, keeper: {u: 0, v: counterV + 1, y: L + 1}};
}

/** Command. The inn: a big three-storey timber house with a long common room, a hearth, tables, and bunks above. */
export function inn(fr, o) {
  const built = shopHouse(fr, {...o, shop: "tavern", floors: 3, w: 11, d: 9, wall: "plaster_yellow", roof: "slate_tile"}), L = o.level;
  for (let u = -3; u <= 3; u += 3) for (const v of [5, 6]) fr.put(u, L + 1, v, v === 5 ? "barrel" : "crate");
  for (const u of [-3, 0, 3]) fr.put(u, L + 5, 3, "bed_single_red_head"), fr.put(u, L + 5, 4, "bed_single_red_foot");
  return built;
}

/**
 * Command. A stable: a long low timber barn, open along the front, with stalls, hay and a water trough. Returns the stall cells for the horses.
 * @returns {{door: number[], top: number, stalls: Array<{u: number, v: number, y: number}>, keeper: {u: number, v: number, y: number}}}
 */
export function stable(fr, o) {
  const {level: L, w = 13, d = 7} = o, hw = (w - 1) / 2;
  for (let u = -hw; u <= hw; u++) for (let v = 0; v < d; v++) fr.put(u, L, v, (u + v) % 3 ? "hay_bale" : "dirt");
  for (let u = -hw; u <= hw; u++) for (let v = 0; v < d; v++) {
    const edge = Math.abs(u) === hw || v === d - 1;
    for (let y = L + 1; y <= L + 3; y++) fr.put(u, y, v, edge ? (y === L + 3 || u % 3 === 0 ? POST : "oak_planks") : 0);
  }
  for (let u = -hw; u <= hw; u += 3) { fr.put(u, L + 1, 0, POST); fr.put(u, L + 2, 0, POST); fr.put(u, L + 3, 0, BEAM); }
  for (let u = -hw; u <= hw; u++) fr.put(u, L + 3, 0, BEAM);
  const ridge = gableRoof(fr, hw, 0, d - 1, L + 4, "slate_tile", "oak_planks");
  const stalls = [];
  for (let u = -hw + 2; u <= hw - 2; u += 3) { fr.put(u + 1, L + 1, 2, "fence"); fr.put(u + 1, L + 1, 3, "fence"); stalls.push({u, v: 2, y: L + 1}); }
  fr.put(hw - 1, L + 1, d - 2, "barrel"); fr.put(-hw + 1, L + 1, d - 2, "hay_bale");
  return {door: [0, -1], top: ridge, stalls, keeper: {u: hw - 2, v: 1, y: L + 1}};
}

/** Command. A farmhouse: a smaller thatched timber house with a hearth and a table of crates. */
export function farmhouse(fr, o) {
  const built = timberHouse(fr, {w: 7, d: 6, floors: 1, footing: "plaster", wall: o.wall ?? "plaster_white", roof: "thatch", jetty: false, level: o.level});
  fr.put(-1, o.level + 1, 2, "crate"); fr.put(1, o.level + 1, 3, "workbench"); fr.put(-2, o.level + 1, 4, "barrel");
  return {...built, resident: {u: 0, v: 2, y: o.level + 1}};
}

/** Command. A barn: a big plank barn with double doors, a hayloft and stacked bales. */
export function barn(fr, o) {
  const {level: L, w = 9, d = 11} = o, hw = (w - 1) / 2, rows = 4;
  for (let u = -hw; u <= hw; u++) for (let v = 0; v < d; v++) fr.put(u, L, v, FLOOR);
  for (let u = -hw; u <= hw; u++) for (let v = 0; v < d; v++) for (let y = L + 1; y <= L + rows; y++) {
    const edge = Math.abs(u) === hw || v === 0 || v === d - 1, post = Math.abs(u) === hw && v % 4 === 0 || v === 0 && Math.abs(u) % 4 === hw % 4 || v === d - 1 && Math.abs(u) === hw;
    const doors = v === 0 && Math.abs(u) <= 1 && y <= L + 3;
    fr.put(u, y, v, !edge || doors ? 0 : post ? POST : y === L + rows ? BEAM : "pine_planks");
  }
  const ridge = gableRoof(fr, hw, 0, d - 1, L + rows + 1, "red_brick", "pine_planks");
  for (let u = -hw + 1; u <= hw - 1; u += 2) for (const v of [d - 3, d - 2]) { fr.put(u, L + 1, v, "hay_bale"); if (u % 4) fr.put(u, L + 2, v, "hay_bale"); }
  fr.put(0, L + rows, 0, BEAM); // the lintel over the doors
  for (const u of [-2, 2]) { fr.put(u, L + 1, -1, "lantern"); }
  return {door: [0, -1], top: ridge};
}

/** Command. A cottage: one room, thatch, a chimney. For the quiet corners. */
export function cottage(fr, o) { return {...timberHouse(fr, {w: 5, d: 5, floors: 1, footing: "plaster", wall: o.wall ?? "plaster_white", roof: "thatch", jetty: false, level: o.level}), resident: {u: 0, v: 2, y: o.level + 1}}; }
