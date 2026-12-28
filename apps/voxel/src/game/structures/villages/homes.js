/**
 * A flexible home for every kind of village: one to five storeys, each storey its own box (it may step in, or hang out over the street on a
 * jetty), a ladder shaft through the floors, four roof shapes (gable along either axis, hip, flat with a parapet), and the additions that
 * make a house look lived in: chimney, balcony, outside stairs, lean-to, a porch on legs. It draws through a frame (kit.makeFrame with the
 * column builder attached by `homeFrame`): local u across, v deep, the door in the v = 0 wall at u = 0, local north (-v) is the front.
 */
import {ID} from "../../blocks.js";
import {makeFrame, stairId, slabId, torchId, ladderId} from "../kit.js";
import {furnishHouse, furnishLiving, furnishUpperRoom} from "../../furniture/interiors.js";
import {paneKeyOf} from "../../shapes/materials.js";
import {postDown} from "./pads.js";
import {hash3, rand01} from "../../noise.js";
import {drawFrontGarden} from "../../garden/front.js";

/** A home with a resident has a house cat with this chance, decided by its position (the seed only tells this roll from other rolls on the same cell). */
const HOME_CAT_CHANCE = 0.3, HOME_CAT_SEED = 293;

/** Height of one storey: a floor row, then three rows of room. */
export const STOREY = 4;
/** Roof overhang past the walls. */
const EAVE = 1;
/** Smallest house that gets real furniture (smaller ones get one crate or bench). */
const FURNISH_MIN_HW = 2, FURNISH_MIN_D = 5;
/** Block key of a flat roof deck when a spec names none, and of its parapet. */
const DEFAULT_DECK = "slate_tile", DEFAULT_RIM = "stone_wall";
/** A stair of the outside flight and the lean-to roof is made of this family when a spec names none. */
const DEFAULT_STAIR_FAMILY = "oak_planks";
/** Spacing of the posts under a house on legs. */
const POST_SPACING = 3;

/**
 * Pure function. The block id of a key; throws on a key that is not a block (a typo in a palette must fail loudly).
 *
 * @example B("stone_brick") === ID.stone_brick // true
 */
export function B(key) {
  const id = ID[key];
  if (id === undefined) throw new Error(`villages: no block "${key}"`);
  return id;
}

/**
 * Query. A frame with the column builder attached as `f.b` (for posts that run down to the ground).
 *
 * @param {object} b - column builder
 * @param {number} ox @param {number} oz - world cell of local (0, 0), the door wall cell
 * @param {number} rot - quarter turns: the front faces world facing rot
 */
export const homeFrame = (b, ox, oz, rot) => ({...makeFrame(b, ox, oz, rot), b});

/**
 * Pure function of the parent frame. A frame whose local (0, 0) is (du, dv) of the parent: a storey or an annex drawn as a classic box.
 *
 * @param {object} f - parent frame (set, get, fill, mb, spawn, wx, wz)
 * @param {number} du @param {number} dv - offset in the parent's local cells
 */
export const offsetFrame = (f, du, dv) => ({
  ...f,
  set: (u, y, v, id) => f.set(u + du, y, v + dv, id),
  get: (u, y, v) => f.get(u + du, y, v + dv),
  fill: (u0, y0, v0, u1, y1, v1, id, only) => f.fill(u0 + du, y0, v0 + dv, u1 + du, y1, v1 + dv, id, only),
  mb: (key, u, y, v, facing, o) => f.mb(key, u + du, y, v + dv, facing, o),
  spawn: (kind, u, y, v, extra) => f.spawn(kind, u + du, y, v + dv, extra),
  prop: (name, u, y, v, extra) => f.prop(name, u + du, y, v + dv, extra),
  wx: (u, v) => f.wx(u + du, v + dv), wz: (u, v) => f.wz(u + du, v + dv),
});

/**
 * Command. A post from local (u, v) at height y down to the ground below, through the frame's builder.
 *
 * @param {object} f - frame made by homeFrame
 * @param {number} u @param {number} v @param {number} y @param {number} id
 */
export const postAt = (f, u, v, y, id) => postDown(f.b, f.wx(u, v), f.wz(u, v), y, id);

/**
 * Pure function. The storey shapes of a home: one box per storey as {du, v0, hw, d} (centre shift, first row, half width, depth).
 * "plain" repeats the ground box, "stacked" steps upper storeys in from the left or back (the ladder column at the back right stays inside
 * every box), "jetty" lets upper storeys hang one row out over the front.
 *
 * @param {number} hw - ground half width
 * @param {number} d - ground depth
 * @param {number} n - storeys
 * @param {"plain"|"stacked"|"jetty"} mode
 * @param {number} [h] - a hash for the choices of "stacked"
 * @returns {{du: number, v0: number, hw: number, d: number}[]}
 *
 * @example storeyShapes(2, 5, 2, "jetty") // [{du: 0, v0: 0, hw: 2, d: 5}, {du: 0, v0: -1, hw: 2, d: 6}]
 * @example storeyShapes(3, 7, 2, "plain")[1] // {du: 0, v0: 0, hw: 3, d: 7}
 */
export function storeyShapes(hw, d, n, mode, h = 0) {
  const shapes = [{du: 0, v0: 0, hw, d}];
  for (let k = 1; k < n; k++) {
    const prev = shapes[k - 1];
    if (mode === "jetty") shapes.push({du: 0, v0: -1, hw, d: d + 1});
    else if (mode === "stacked") {
      const narrow = ((h >> k) & 1) && prev.hw > 2 ? 1 : 0, back = ((h >> (k + 4)) & 1) && prev.d > 6 ? 1 : 0;
      shapes.push({du: prev.du - narrow, v0: prev.v0 + back, hw: prev.hw - narrow, d: prev.d - back});
    } else shapes.push({...prev});
  }
  return shapes;
}

/**
 * Pure function. Whether the ladder column (local cell [hw - 1, d - 2] of the ground box) lies inside the interior of every storey box.
 *
 * @example ladderFits([{du: 0, v0: 0, hw: 2, d: 5}, {du: 0, v0: 0, hw: 2, d: 5}]) // true
 * @example ladderFits([{du: 0, v0: 0, hw: 2, d: 5}, {du: -1, v0: 0, hw: 1, d: 5}]) // false
 */
export function ladderFits(shapes) {
  const lu = shapes[0].hw - 1, lv = shapes[0].d - 2;
  return shapes.every(s => lu >= s.du - s.hw + 1 && lu <= s.du + s.hw - 1 && lv >= s.v0 + 1 && lv <= s.v0 + s.d - 2);
}

/**
 * Command. Draws a home.
 *
 * @param {object} f - frame made by homeFrame
 * @param {object} s - spec: L floor y; hw, d ground half width and depth; storeys; shapes (storeyShapes, default plain); walls [ground key, upper key]; beam; floor;
 *   pane; party ({l, r}: true = that long wall is shared with the next house of a row: no windows in it, no roof overhang past it); door (door kind key); ceiling (true: a plank ceiling over the top room under a pitched roof, so the hanging lantern has something to hang from); roof {kind: "gable"|"gableX"|"hip"|"flat", family: stair family key, deck, rim: block keys of a flat roof}; variant 0..2; stilts (posts and a
 *   porch under the floor); chimney, balcony, flowers, leanTo: bool; stairs: "front" | "side" | null; spawns: gnomes inside
 */
export function drawHome(f, s) {
  const n = s.storeys, shapes = s.shapes ?? storeyShapes(s.hw, s.d, n, "plain"), L = s.L, flat = s.roof.kind === "flat";
  if (n > 1 && !ladderFits(shapes)) throw new Error("villages: the ladder column of a home must fit every storey");
  const lu = shapes[0].hw - 1, lv = shapes[0].d - 2, ys = k => L + STOREY * k;
  const beam = B(s.beam), floor = B(s.floor), pane = B(paneKeyOf(s.pane ?? "glass")), frames = shapes.map(sp => offsetFrame(f, sp.du, sp.v0));
  if (s.stilts) stilts(f, shapes[0], L, beam);
  shapes.forEach((sp, k) => {
    const g = frames[k], {hw, d} = sp, y0 = ys(k), wall = B(s.walls[k === 0 ? 0 : 1] ?? s.walls[0]);
    if (k > 0) { const pf = frames[k - 1], ps = shapes[k - 1]; pf.fill(-ps.hw, y0, 0, ps.hw, y0, ps.d - 1, floor); } // the floor also covers the box below: a ledge becomes a deck
    g.fill(-hw, y0, 0, hw, y0, d - 1, floor);
    for (const [u0, v0, u1, v1] of [[-hw, 0, hw, 0], [-hw, d - 1, hw, d - 1], [-hw, 0, -hw, d - 1], [hw, 0, hw, d - 1]]) {
      g.fill(u0, y0 + 1, v0, u1, y0 + STOREY - 1, v1, wall);
      g.fill(u0, y0, v0, u1, y0, v1, beam); // the floor edge shows as a timber band
    }
    g.fill(-hw + 1, y0 + 1, 1, hw - 1, y0 + STOREY - 1, d - 2, 0);
    for (const [u, v] of [[-hw, 0], [hw, 0], [-hw, d - 1], [hw, d - 1]]) g.fill(u, y0 + 1, v, u, y0 + STOREY - 1, v, beam);
    windows(g, sp, y0 + 2, pane, k === 0, s.party);
    if (s.interior !== false && (n > 1 || hw >= FURNISH_MIN_HW)) g.set(0, y0 + STOREY - 1, Math.floor(d / 2), B("lantern_hanging"));
  });
  const topY = ys(n - 1) + STOREY - 1; // the top wall row
  if (n > 1 || flat) { // a ladder shaft through the floors, up to a flat roof's deck
    for (let k = 1; k < n; k++) f.set(lu, ys(k), lv, 0);
    f.fill(lu, L + 1, lv, lu, topY + (flat ? 2 : 0), lv, ladderId(f.face(0)));
  }
  f.mb(s.door, 0, L + 1, 0, 0);
  if (!s.balcony) { f.set(-1, L + STOREY - 1, -1, torchId(f.face(0))); f.set(1, L + STOREY - 1, -1, torchId(f.face(0))); }
  if (s.flowers) { const u = Math.max(1, shapes[0].hw - 1); for (const x of [-u, u]) f.set(x, L + 1, -1, [ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl][(x + s.variant + 3) % 3]); }
  if (s.interior !== false) furnish(frames, shapes, s);
  drawRoof(frames[n - 1], shapes[n - 1], s, topY, beam);
  if (s.ceiling && !flat) { const top = shapes[n - 1]; frames[n - 1].fill(-top.hw + 1, topY + 1, 1, top.hw - 1, topY + 1, top.d - 2, floor); } // a ceiling under the roof space, which the hanging lantern hangs from
  if (flat) f.set(lu, ys(n), lv, ladderId(f.face(0))); // the ladder climbs through the deck
  if (s.chimney && s.party && (s.party.l || s.party.r)) ridgeChimney(f, shapes[n - 1], s, topY);
  else if (s.chimney) chimney(f, shapes[0], L, topY + (flat ? 2 : shapes[n - 1].hw + 1), s.chimneyBlock ?? "rubble_brick");
  if (s.balcony && n > 1) balcony(f, shapes[1], ys(1), s);
  if (s.stairs && n > 1) outsideStairs(f, shapes[0], L, ys(1), s.stairs, s);
  if (s.leanTo) leanTo(f, shapes[0], L, s);
  for (let i = 0; i < (s.spawns ?? 0); i++) f.spawn("gnome", 0, L + 1, Math.min(shapes[0].d - 2, 2 + i));
  if (s.spawns && rand01(hash3(HOME_CAT_SEED, f.wx(0, 0), L, f.wz(0, 0))) < HOME_CAT_CHANCE) f.spawn("cat", 0, L + 1, Math.min(shapes[0].d - 2, 1)); // a house cat in some homes where a gnome lives (cats/)
  drawFrontGarden(f, s);
}

/** Command. Windows on one storey of a box: both sides of the front (the ground storey keeps the middle for the door), the long sides (not a wall shared with a neighbour, see `party`), the back. */
function windows(g, sp, y, pane, ground, party) {
  const {hw, d} = sp, wx = hw >= 2 ? hw - 1 : 0;
  if (wx) { g.set(-wx, y, 0, pane); g.set(wx, y, 0, pane); }
  if (!ground) g.set(0, y, 0, pane);
  for (const v of d >= 7 ? [2, d - 3] : [Math.floor(d / 2)]) { if (!party?.l) g.set(-hw, y, v, pane); if (!party?.r) g.set(hw, y, v, pane); }
  g.set(0, y, d - 1, pane);
}

/** Least depth of a house that takes its crate: a front wall, a row to step in on, the crate's row, a back wall (the crate of a one-wide house stands in line with the door). */
const HOUSE_INTERIOR_MIN_D = 4;

/** Command. Furniture: real rooms for storeys wide enough (the living room below a ladder shaft, a bedroom above), a bench or crate for the small ones. */
function furnish(frames, shapes, s) {
  shapes.forEach((sp, k) => {
    const g = frames[k], y = s.L + STOREY * k;
    if (sp.hw < FURNISH_MIN_HW || sp.d < FURNISH_MIN_D) { if (sp.d >= HOUSE_INTERIOR_MIN_D) g.set(-(sp.hw - 1), y + 1, sp.d - 2, B(k % 2 ? "workbench" : "crate")); return; } // a shallower house has no room for it: it would stand in the door
    if (k > 0) furnishUpperRoom(g, y, sp.hw, sp.d);
    else if (s.storeys > 1 || s.roof.kind === "flat") furnishLiving(g, s.L, sp.hw, sp.d);
    else furnishHouse(g, {L: s.L, hw: sp.hw, d: sp.d, variant: s.variant});
  });
}

/** Command. A house on legs: posts at the corners and every third cell along the long sides, and a porch row in front of the door. */
function stilts(f, sp, L, beam) {
  const {hw, d} = sp;
  for (const u of [-hw, hw]) {
    for (let v = 0; v < d - 1; v += POST_SPACING) postAt(f, u, v, L - 1, beam);
    postAt(f, u, d - 1, L - 1, beam); postAt(f, u, -1, L - 1, beam);
  }
  f.fill(-hw, L, -1, hw, L, -1, B("oak_planks"));
  for (const u of [-hw, hw]) f.set(u, L + 1, -1, B("fence"));
}

/**
 * Command. The roof of the top box: a gable (ridge along v, or along u for "gableX"), a hip, or a flat deck.
 *
 * @param {object} g - frame of the top storey
 * @param {object} sp - its shape
 * @param {object} s - home spec (roof, walls)
 * @param {number} y0 - y of its top wall row
 * @param {number} beam - block id of the timber
 */
export function drawRoof(g, sp, s, y0, beam) {
  const {hw, d} = sp, {kind, family} = s.roof;
  if (kind === "flat") return flatRoof(g, sp, s, y0 + 1, beam);
  const full = B(family), gableWall = B(s.walls[s.storeys > 1 ? 1 : 0] ?? s.walls[0]);
  const shrinkU = kind !== "gableX", shrinkV = kind !== "gable";
  const [eaveL, eaveR] = roofEaves(s), u0 = -hw - eaveL, u1 = hw + eaveR, v0 = -EAVE, v1 = d - 1 + EAVE;
  for (let k = 0; ; k++) {
    const ua = shrinkU ? u0 + k : u0, ub = shrinkU ? u1 - k : u1, va = shrinkV ? v0 + k : v0, vb = shrinkV ? v1 - k : v1, y = y0 + k;
    if ((shrinkU && ua > ub) || (shrinkV && va > vb)) break;
    for (let v = va; v <= vb; v++) for (let u = ua; u <= ub; u++) {
      const west = shrinkU && u === ua, east = shrinkU && u === ub, north = shrinkV && v === va, south = shrinkV && v === vb;
      if (!(west || east || north || south)) continue;
      const edges = west + east + north + south;
      g.set(u, y, v, edges > 1 ? full : stairId(family, g.face(west ? 1 : east ? 3 : north ? 2 : 0)));
    }
  }
  const fillUnder = (u, v, roofY) => { if (roofY - 1 > y0) g.fill(u, y0 + 1, v, u, roofY - 1, v, gableWall); }; // a wall up to just under the roof (fill reorders corners, so guard)
  if (kind === "gable") for (const v of [0, d - 1]) for (let u = -hw; u <= hw; u++) fillUnder(u, v, y0 + Math.min(u - u0, u1 - u));
  if (kind === "gableX") for (const u of [-hw, hw]) for (let v = 0; v < d; v++) fillUnder(u, v, y0 + EAVE + Math.min(v, d - 1 - v));
}

/**
 * Pure function. The roof overhang past the left and right long walls: EAVE, but none past a wall shared with a neighbour (`party`).
 *
 * @example roofEaves({}) // [1, 1]
 * @example roofEaves({party: {l: true, r: false}}) // [0, 1]
 */
export const roofEaves = s => [s.party?.l ? 0 : EAVE, s.party?.r ? 0 : EAVE];

/** Command. A chimney stack on the ridge of a pitched roof at the back (a terrace house has no free side wall); a flat or hipped roof gets none. */
function ridgeChimney(f, sp, s, topY) {
  if (s.roof.kind !== "gable") return;
  const [eaveL, eaveR] = roofEaves(s), ridge = topY + Math.floor((2 * sp.hw + eaveL + eaveR) / 2), v = Math.max(1, sp.d - 3);
  f.fill(0, ridge + 1, v, 0, ridge + 2, v, B("rubble_brick"));
  f.set(0, ridge + 3, v, B("stone_wall"));
}

/** Command. A flat roof: a deck over the top room, a parapet round it with a gap above the door, timber at the corners. `y` is the parapet row. */
function flatRoof(g, sp, s, y, beam) {
  const {hw, d} = sp, deck = B(s.roof.deck ?? DEFAULT_DECK), rim = B(s.roof.rim ?? DEFAULT_RIM);
  g.fill(-hw, y, 0, hw, y, d - 1, deck);
  for (const [u0, v0, u1, v1] of [[-hw, 0, hw, 0], [-hw, d - 1, hw, d - 1], [-hw, 0, -hw, d - 1], [hw, 0, hw, d - 1]]) g.fill(u0, y + 1, v0, u1, y + 1, v1, rim);
  for (const [u, v] of [[-hw, 0], [hw, 0], [-hw, d - 1], [hw, d - 1]]) g.set(u, y + 1, v, beam);
  g.set(0, y + 1, 0, 0);
}

/** Command. A chimney of stone up the left wall at the back, past the roof, capped. */
function chimney(f, sp, L, top, block) {
  const u = -sp.hw - 1, v = sp.d - 2;
  f.fill(u, L + 1, v, u, top, v, B(block));
  f.set(u, top + 1, v, B("stone_wall"));
}

/** Command. A balcony over the front door of the first upper storey: a railed ledge with posts to the ground and a door out of the room. */
function balcony(f, sp, y, s) {
  const hw = Math.min(1, sp.hw), v = sp.v0 - 1;
  for (let u = -hw; u <= hw; u++) { f.set(u + sp.du, y, v, slabId(s.stairFamily ?? DEFAULT_STAIR_FAMILY)); f.set(u + sp.du, y + 1, v, B("fence")); }
  f.set(sp.du, y + 1, v, 0);
  for (const u of [-hw, hw]) postAt(f, u + sp.du, v, y - 1, B(s.beam));
  f.set(sp.du, y + 1, sp.v0, 0); f.set(sp.du, y + 2, sp.v0, 0);
  f.mb(s.door, sp.du, y + 1, sp.v0, 0);
}

/**
 * Command. A flight of stairs up the outside to the first upper storey, with a landing and a door: along the front wall (houses at least 7
 * wide) or the right wall (at least 7 deep). Each step stands on a solid column of timber.
 *
 * @param {object} f - frame
 * @param {object} sp - ground shape
 * @param {number} L @param {number} y1 - ground and first upper floor y
 * @param {"front"|"side"} where
 * @param {object} s - spec (door, beam, stairFamily)
 */
function outsideStairs(f, sp, L, y1, where, s) {
  const rise = y1 - L, fam = s.stairFamily ?? DEFAULT_STAIR_FAMILY, {hw, d} = sp, beam = B(s.beam);
  if (where === "front" && 2 * hw + 1 >= rise + 3) {
    for (let i = 1; i <= rise; i++) { f.set(-hw + i - 1, L + i, -1, stairId(fam, f.face(1))); if (i > 1) f.fill(-hw + i - 1, L + 1, -1, -hw + i - 1, L + i - 1, -1, beam); }
    const u = -hw + rise;
    f.fill(u, L + 1, -1, u, y1 - 1, -1, beam); f.set(u, y1, -1, B(fam));
    f.set(u, y1 + 1, 0, 0); f.set(u, y1 + 2, 0, 0); f.mb(s.door, u, y1 + 1, 0, 0);
  } else if (where === "side" && d >= rise + 3) {
    const u = hw + 1;
    for (let i = 1; i <= rise; i++) { f.set(u, L + i, i - 1, stairId(fam, f.face(2))); if (i > 1) f.fill(u, L + 1, i - 1, u, L + i - 1, i - 1, beam); }
    f.fill(u, L + 1, rise, u, y1 - 1, rise, beam); f.set(u, y1, rise, B(fam));
    f.set(hw, y1 + 1, rise, 0); f.set(hw, y1 + 2, rise, 0); f.mb(s.door, hw, y1 + 1, rise, 1);
  }
}

/** Command. A lean-to on the right wall: a gravel floor, two posts, a slab roof against the wall, barrels and a woodpile under it. */
function leanTo(f, sp, L, s) {
  const {hw, d} = sp, u0 = hw + 1, u1 = hw + 3, v0 = 1, v1 = Math.min(d - 2, 5);
  f.fill(u0, L, v0, u1, L, v1, B("gravel"));
  for (const v of [v0, v1]) postAt(f, u1, v, L + 3, B(s.beam));
  f.fill(u0, L + 4, v0, u1, L + 4, v1, B(`${s.roof.family ?? "thatch"}_slab`));
  f.fill(u0, L + 1, v0, u1 - 1, L + 1, v0, B("oak_log_x")); f.fill(u0, L + 2, v0, u1 - 1, L + 2, v0, B("oak_log_x"));
  f.set(u1 - 1, L + 1, v1, B("barrel"));
  if (v1 - v0 >= 3) f.set(u1 - 1, L + 1, v1 - 1, B("crate"));
}
