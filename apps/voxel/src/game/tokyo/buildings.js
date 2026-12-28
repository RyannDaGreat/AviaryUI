/**
 * Tokyo: the lots and their buildings. Every city block (layout.js) that is not special is cut in four lots (sometimes with a two-block alley between them); each lot is one
 * hollow building: a solid shell with a window row on every storey (a part of the windows lit), a shop front on the ground storey, a floor slab on every storey with a ladder shaft
 * to the roof, neon signs on the faces that look at a street, a few vending machines on the sidewalk, and a roof with air-conditioning units, a mast and a red light.
 * The four lots that touch the scramble crossing carry a big screen, and one lot holds the konbini. Pure planning (`lotsOf`) is kept apart from drawing (Commands, into a frame).
 */
import {BLOCK_SPANS, STOREY, GROUND_STOREY, MAX_STOREYS, RAIL_V, TOWER_BLOCK, ALLEY_BLOCK, SHRINE_BLOCK, KONBINI_BLOCK, CROSSING_BLOCKS, cellKind} from "./layout.js";
import {T, NEON, WALLS, roll, vending, ladder} from "./palette.js";

/** Local facings of the four sides of a lot, with the step outward: north is -v, east is +u. */
export const SIDES = [{face: 0, du: 0, dv: -1}, {face: 1, du: 1, dv: 0}, {face: 2, du: 0, dv: 1}, {face: 3, du: -1, dv: 0}];
/** Blocks wide of a doorway (and of the konbini's), the share of faces with vending machines, how close to the rail lane's line a face's outside is when it looks onto the lane; the share of the windows that are lit; the share of a shop face that carries a sign blade; spacing of the blades. */
export const KONBINI_DOOR_W = 3;
const DOOR_W = 2, VENDING_SHARE = 0.5, RAIL_NEAR = 6, LIT_SHARE = 0.4, BLADE_SHARE = 0.65, BLADE_SPACING = 4;
/** Where the first sign of a face starts above the ground (so no sign hangs at head height), and the roof's mast height. */
const SIGN_FROM = 6, MAST_H = 5;
/** A lot is cut from its block about its middle by up to this many blocks either way; the share of blocks that have a two-block alley between their lots. */
const CUT_JITTER = 2, ALLEY_SHARE = 0.4, ALLEY_W = 2;
/** The smallest a lot may be across: below 8 blocks the ladder shaft, the door and a window with a pier do not fit one face (tests/tokyo.mjs checks it). */
const MIN_LOT = 8;
/** Distances from the middle of the district inside which a lot is taller, and the storeys it gains. */
const NEAR_CENTRE = 70, NEAR_CENTRE_GAIN = 2, MID_RING = 120, MID_RING_GAIN = 2, CROSSING_GAIN = 2, BASE_STOREYS = 3, STOREY_SPREAD = 4;
/** Styles of a lot, by a roll: glass offices, neon shop towers, flats with balconies. */
const STYLES = [["office", 0.35], ["shops", 0.7], ["flats", 1]];
/** The big screen: width and height, and the storey it stands on (the fourth: above the shop fronts and the signs' lowest blocks). */
const SCREEN_W = 11, SCREEN_H = 8, SCREEN_STOREY = 3;

/**
 * Pure function. The y of the roof slab of a building of `storeys` storeys, above its ground level (the ground storey is taller).
 *
 * @param {number} storeys @returns {number}
 * @example roofHeight(1) // 5
 * @example roofHeight(12) // 38
 */
export const roofHeight = storeys => GROUND_STOREY + 1 + STOREY * (storeys - 1);

/**
 * Pure function. Whether a lot rectangle holds a local cell. @param {{u0: number, v0: number, u1: number, v1: number}} lot @param {number} u @param {number} v
 * @example inLot({u0: 0, v0: 0, u1: 4, v1: 4}, 4, 0) // true
 * @example inLot({u0: 0, v0: 0, u1: 4, v1: 4}, 5, 0) // false
 */
export const inLot = (lot, u, v) => u >= lot.u0 && u <= lot.u1 && v >= lot.v0 && v <= lot.v1;

/**
 * Pure function. The lots of the city block (i, j): none for the park, the lantern alley and the shrine block's middle (landmarks.js draws those), two big towers for the
 * shrine block, else four lots. Each lot is `{u0, v0, u1, v1, storeys, style, wall, seed, screen, konbini}`; `screen` names the sides of a crossing-corner lot that carry a big
 * screen, and `konbini` marks the shop lot.
 *
 * @param {number} i - block index along u (0..5) @param {number} j - along v @param {number} seed - the plan's seed
 * @returns {object[]}
 *
 * @example lotsOf(...TOWER_BLOCK, 1).length // 0
 * @example lotsOf(...SHRINE_BLOCK, 1).length // 2
 * @example lotsOf(2, 2, 1).length // 4
 * @example lotsOf(3, 3, 1).filter(l => l.konbini).length // 1
 */
export function lotsOf(i, j, seed) {
  const same = ([a, b]) => a === i && b === j;
  if (same(TOWER_BLOCK) || same(ALLEY_BLOCK)) return [];
  const [bu0, bu1] = BLOCK_SPANS[i], [bv0, bv1] = BLOCK_SPANS[j];
  const crossing = CROSSING_BLOCKS.some(same);
  const rects = [];
  if (same(SHRINE_BLOCK)) {
    const tower = 9; // two towers with the shrine's alley between them
    rects.push([bu0, bv0, bu0 + tower - 1, bv1], [bu1 - tower + 1, bv0, bu1, bv1]);
  } else {
    const gap = roll(seed, i, j, 3) < ALLEY_SHARE ? ALLEY_W : 0;
    const cut = (b0, b1, r) => Math.min(Math.max(b0 + Math.floor((b1 - b0 + 1) / 2) + Math.floor(r * (2 * CUT_JITTER + 1)) - CUT_JITTER, b0 + MIN_LOT), b1 - MIN_LOT + 1 - gap);
    const cu = cut(bu0, bu1, roll(seed, i, j, 1)), cv = cut(bv0, bv1, roll(seed, i, j, 2));
    for (const [a0, a1] of [[bu0, cu - 1], [cu + gap, bu1]]) for (const [b0, b1] of [[bv0, cv - 1], [cv + gap, bv1]]) rects.push([a0, b0, a1, b1]);
  }
  return rects.map(([u0, v0, u1, v1], k) => {
    const cx = (u0 + u1) / 2, cz = (v0 + v1) / 2, dist = Math.hypot(cx, cz), s = roll(seed, i, j, 10 + k);
    const near = dist < NEAR_CENTRE ? NEAR_CENTRE_GAIN : 0, mid = dist < MID_RING ? MID_RING_GAIN : 0;
    const storeys = Math.min(MAX_STOREYS, BASE_STOREYS + Math.floor(s * STOREY_SPREAD) + near + mid + (crossing ? CROSSING_GAIN : 0));
    const style = STYLES.find(([, upTo]) => roll(seed, i, j, 20 + k) < upTo)[0];
    const lot = {u0, v0, u1, v1, storeys, style, wall: WALLS[Math.floor(roll(seed, i, j, 30 + k) * WALLS.length)], seed: seed + 97 * i + 31 * j + k, screen: [], konbini: false};
    if (style === "office") lot.wall = [T.grey, T.white, T.black][Math.floor(roll(seed, i, j, 40 + k) * 3)];
    if (crossing && dist === Math.min(...rects.map(([a, b, c, d]) => Math.hypot((a + c) / 2, (b + d) / 2)))) { // the lot nearest the middle of the crossing
      lot.storeys = MAX_STOREYS; lot.style = "shops"; lot.screen = [Math.sign(-cz) > 0 ? 2 : 0, Math.sign(-cx) > 0 ? 1 : 3]; // its faces toward the crossing: south or north, east or west
    }
    if (same(KONBINI_BLOCK) && u0 === Math.min(...rects.map(r => r[0])) && v1 === Math.max(...rects.map(r => r[3]))) { lot.konbini = true; lot.storeys = 4; lot.style = "flats"; lot.wall = T.plaster; }
    return lot;
  });
}

/**
 * Pure function. The cells of one side of a lot, in order along the face: the wall cell `(u, v)` and the cell just outside it `(ou, ov)`.
 *
 * @param {object} lot @param {{face: number, du: number, dv: number}} side
 * @returns {{t: number, u: number, v: number, ou: number, ov: number}[]}
 * @example faceCells({u0: 0, v0: 0, u1: 3, v1: 5}, SIDES[2]).map(c => [c.u, c.v, c.ov]).join(";") // "0,5,6;1,5,6;2,5,6;3,5,6"
 */
export function faceCells(lot, side) {
  const along = side.du === 0, len = along ? lot.u1 - lot.u0 + 1 : lot.v1 - lot.v0 + 1;
  return Array.from({length: len}, (_, t) => {
    const u = along ? lot.u0 + t : side.du > 0 ? lot.u1 : lot.u0, v = along ? (side.dv > 0 ? lot.v1 : lot.v0) : lot.v0 + t;
    return {t, u, v, ou: u + side.du, ov: v + side.dv};
  });
}

/**
 * Pure function. The sides of a lot that look out at a street or an alley (the cell outside the middle of the face is not in another lot of the block).
 *
 * @param {object} lot @param {object[]} lots - the lots of the block @returns {object[]} the entries of SIDES
 * @example openSides({u0: 0, v0: 0, u1: 3, v1: 3}, []).length // 4
 */
export const openSides = (lot, lots) => SIDES.filter(side => { const c = faceCells(lot, side), m = c[c.length >> 1]; return !lots.some(o => o !== lot && inLot(o, m.ou, m.ov)); });

/** Command. A vertical neon blade (a column of one glowing colour, a dark joint every third block) on the outside of a face. @param {object} f @param {number} u @param {number} v @param {number} y0 @param {number} y1 @param {number} colour */
function blade(f, u, v, y0, y1, colour) { for (let y = y0; y <= y1; y++) f.set(u, y, v, (y - y0) % 3 === 2 ? T.black : colour); }

/**
 * Command. The big screen of a crossing-corner lot on one face: a panel of glowing colour blocks in broad diagonal stripes with a bright frame, standing just off the wall.
 *
 * @param {object} f - frame @param {number} L @param {object} lot @param {object} side - the face it is on (SIDES entry) @param {number} seed
 */
function drawScreen(f, L, lot, side, seed) {
  const cells = faceCells(lot, side), from = Math.max(1, (cells.length - SCREEN_W) >> 1), y0 = L + GROUND_STOREY + 1 + STOREY * SCREEN_STOREY;
  const base = Math.floor(roll(seed, lot.u0, lot.v0, 50) * NEON.length);
  for (let x = 0; x < SCREEN_W && from + x < cells.length - 1; x++) for (let y = 0; y < SCREEN_H; y++) {
    const c = cells[from + x], frame = x === 0 || y === 0 || x === SCREEN_W - 1 || y === SCREEN_H - 1;
    f.set(c.ou, y0 + y, c.ov, frame ? T.lumen : NEON[(base + Math.floor((x + y) / 3)) % NEON.length]);
  }
}

/** Pure function. The t of the first cell of the doorway of a face. @example doorOf(Array(13).fill(0)) // 5 */
export const doorOf = cells => (cells.length >> 1) - 1;

/**
 * Command. The shop front of one open face of a lot at ground level: glass (half lit), a doorway, a coloured marquee over it, and red lanterns by the door. The cell list is the face's.
 *
 * @param {object} f @param {number} L @param {object[]} cells - faceCells @param {object} lot
 */
function drawShopFront(f, L, cells, lot) {
  const door = doorOf(cells), marquee = NEON[Math.floor(roll(lot.seed, cells[0].u, cells[0].v, 60) * NEON.length)];
  for (const c of cells) {
    if (c.t === 0 || c.t === cells.length - 1) continue; // the corner posts stay wall
    const isDoor = c.t >= door && c.t < door + DOOR_W;
    for (let y = L + 1; y <= L + GROUND_STOREY - 1; y++) f.set(c.u, y, c.v, isDoor ? 0 : roll(lot.seed, c.u, c.v, y) < 0.6 ? T.lit : T.pane);
    f.set(c.u, L + GROUND_STOREY, c.v, marquee); // the marquee band
    if (c.t === door - 1 || c.t === door + DOOR_W) f.set(c.ou, L + 3, c.ov, T.lantern);
  }
}

/** Pure function. Whether a face looks onto the rail lane (the viaduct hangs over it, so its signs stay off). */
const onRailLane = (cells, side) => side.du === 0 && cells.every(c => Math.abs(c.ov - RAIL_V) <= RAIL_NEAR);

/**
 * Pure function. The cells (just outside a face, on the sidewalk) where a lot's vending machines stand, each with the facing of the face it is on: a group of three left of the
 * doorway on about half of the open faces, and three right of the konbini's door. The crowd (folk.js) keeps off these cells.
 *
 * @param {object} lot @param {object[]} lots - the lots of its block
 * @returns {{u: number, v: number, face: number}[]}
 * @example vendingSpots({u0: 0, v0: 0, u1: 12, v1: 12, seed: 1, konbini: true}, []).length // 3
 */
export function vendingSpots(lot, lots) {
  const out = [];
  for (const side of openSides(lot, lots)) {
    const cells = faceCells(lot, side), door = doorOf(cells);
    const offsets = lot.konbini ? (side.face === 3 ? [1, 2, 3].map(k => door + KONBINI_DOOR_W + k) : []) : roll(lot.seed, side.face, cells[0].u, 74) < VENDING_SHARE && !onRailLane(cells, side) ? [door - 4, door - 3, door - 2] : [];
    for (const o of offsets) { const c = cells[o]; if (c && cellKind(c.ou, c.ov) === "walk") out.push({u: c.ou, v: c.ov, face: side.face}); }
  }
  return out;
}

/**
 * Command. One building: the hollow shell, the facade with its windows, the shop fronts, the floors with the ladder shaft, the neon, the balconies of flats and the roof.
 *
 * @param {object} f - frame @param {number} L - plateau level @param {object} lot - from lotsOf @param {object[]} lots - the lots of its block (for its open sides)
 */
export function drawLot(f, L, lot, lots) {
  const {u0, v0, u1, v1, storeys, seed} = lot, roofY = L + roofHeight(storeys), sides = openSides(lot, lots);
  f.fill(u0, L, v0, u1, roofY, v1, lot.wall);
  f.fill(u0 + 1, L + 1, v0 + 1, u1 - 1, roofY - 1, v1 - 1, 0);
  f.fill(u0 + 1, L, v0 + 1, u1 - 1, L, v1 - 1, T.polished);
  const slab = k => L + GROUND_STOREY + 1 + STOREY * k; // the ceiling of storey k (0 is the ground storey)
  for (let k = 0; k < storeys - 1; k++) f.fill(u0 + 1, slab(k), v0 + 1, u1 - 1, slab(k), v1 - 1, T.grey);
  const shaftU = u0 + 1, shaftV = v0 + 1; // the ladder shaft: a hole in every slab and the roof, a ladder on the north wall, up past the parapet
  f.fill(shaftU, L + 1, shaftV, shaftU, roofY + 1, shaftV, ladder(f.face(2)));
  for (const side of SIDES) {
    const cells = faceCells(lot, side), open = sides.includes(side);
    for (const c of cells) {
      if (c.t === 0 || c.t === cells.length - 1) continue;
      if (!open) continue; // a face against the next lot has no windows
      const pier = c.t % 4 === 0;
      for (let k = 1; k < storeys; k++) for (const dy of [1, 2]) {
        if (pier) continue;
        const lit = roll(seed, c.u * 7 + c.v, k, dy >> 1) < LIT_SHARE;
        f.set(c.u, slab(k - 1) + dy, c.v, lit ? T.lit : T.glass);
      }
      if (lot.style === "flats") for (let k = 1; k < storeys; k++) if (c.t % 2 === 1 && k > 1) { f.set(c.ou, slab(k - 1), c.ov, T.grey); f.set(c.ou, slab(k - 1) + 1, c.ov, T.fence); }
    }
    if (!open) continue;
    drawShopFront(f, L, cells, lot);
    if (!onRailLane(cells, side)) for (let t = 2; t < cells.length - 2; t += BLADE_SPACING) {
      const c = cells[t], r = roll(seed, c.u, c.v, 70);
      if (r > (lot.style === "shops" ? BLADE_SHARE : lot.style === "flats" ? 0.2 : 0.1)) continue;
      const y0 = L + SIGN_FROM + Math.floor(roll(seed, c.u, c.v, 71) * 4), y1 = Math.min(roofY - 2, y0 + 4 + Math.floor(roll(seed, c.u, c.v, 72) * 8));
      if (y1 > y0) blade(f, c.ou, c.ov, y0, y1, NEON[Math.floor(roll(seed, c.u, c.v, 73) * NEON.length)]);
    }
  }
  for (const s of vendingSpots(lot, lots)) { f.set(s.u, L + 1, s.v, vending("lo", f.face(s.face))); f.set(s.u, L + 2, s.v, vending("hi", f.face(s.face))); }
  for (const s of lot.screen) drawScreen(f, L, lot, SIDES[s], seed);
  // the roof: a parapet, air-conditioning units, a water tank and a mast with a red light on the tall ones
  f.fill(u0, roofY + 1, v0, u1, roofY + 1, v0, lot.wall); f.fill(u0, roofY + 1, v1, u1, roofY + 1, v1, lot.wall);
  f.fill(u0, roofY + 1, v0, u0, roofY + 1, v1, lot.wall); f.fill(u1, roofY + 1, v0, u1, roofY + 1, v1, lot.wall);
  for (let n = 0; n < 3; n++) { const u = u0 + 2 + Math.floor(roll(seed, n, 80) * (u1 - u0 - 4)), v = v0 + 2 + Math.floor(roll(seed, n, 81) * (v1 - v0 - 4)); if (u !== shaftU || v !== shaftV) f.set(u, roofY + 1, v, n === 0 ? T.steel : T.grating); }
  if (storeys >= 6) { const mu = (u0 + u1) >> 1, mv = (v0 + v1) >> 1; f.fill(mu, roofY + 1, mv, mu, roofY + MAST_H, mv, T.fence); f.set(mu, roofY + MAST_H + 1, mv, T.sirenRed); }
}
