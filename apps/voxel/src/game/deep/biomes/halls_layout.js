/**
 * The plan of the Buried Halls' city (halls.js), in the city's own frame (halls_kit.js): one pure function from a column (u, v) to what stands there. The city
 * is a place, not a scatter: an approach canyon, a forecourt with two colossi, the great gate, an avenue lined with lamps and streets of houses, a plaza with a
 * fire, the Great Hall with its colonnade, the Throne Hall behind it (the boss), the Forge Hall (a lava trough and a bridge) and the Vault (a keyed door and
 * four trap rooms). u runs across (the avenue is |u| <= 5), v along it: the gate is at v = -68..-65, the plaza at v = -10..21, the halls from v = 22.
 *
 * A COLUMN (the record `o`, all heights in blocks over the floor, q): solid for q < rise and for q in [air, top); air elsewhere up to the cavern roof. So
 *   open ground: top 0 | a wall or a mass: top n, air 0 | a room: air h, top h + 1 (a roof of one cell) | a floor that rises in a room: rise n | a pit: dig n.
 * `top` 255 (FULL) is solid up to the roof. Materials gm (ground), wm (walls), rm (the top surface) are M.*; a special S.* paints the cells sq .. sq + sn - 1; a prop P.*
 * stands at q = ph; a spawn SP.* at feet q = ph.
 */
import {M, S, P, SP, inBox} from "./halls_kit.js";
import {hash3, rand01} from "../../noise.js";

/** `top` of a column that is solid up to the cavern roof (the ring wall). */
export const FULL = 255;
/** The extent of the city (u0, u1, v0, v1) and of the forecourt and the approach, the thickness of the ring wall round them. */
export const CITY = [-50, 50, -64, 70], FORECOURT = [-30, 30, -100, -69], APPROACH = [-5, 5, -124, -101], RING = 4;
/** The great gate's passage (|u| <= GATE_HALF over v GATE_V), and the peak of its arch over the floor. */
const GATE_HALF = 5, GATE_V = [-68, -65], ARCH_BASE = 10, ARCH_RADIUS = 6;
/** The two colossi: centre |u|, depth (v from the front face), height of the head, of the shoulders, of the arms, of the crotch gap. */
const COLOSSUS_U = 18, COLOSSUS_FRONT = -83, COLOSSUS_DEPTH = 7, HEAD = 31, SHOULDER = 25, ARM = 22, CROTCH = 12, BELT = 14;

/** Pure function. A fresh column record (open ground). */
export const newColumn = () => ({on: 0, top: 0, air: 0, rise: 0, dig: 0, lid: 0, lava: 0, gm: M.PAVE, wm: M.STONE, rm: M.STONE, sb: 0, fac: 0, sq: 0, sn: 0, prop: 0, ph: 0, sp: 0});

const reset = o => Object.assign(o, newColumn());
const wall = (o, top, wm, rm = wm) => { o.top = top; o.air = 0; o.wm = wm; o.rm = rm; return true; };
const room = (o, air, wm, rm, gm) => { o.air = air; o.top = air + 1; o.wm = wm; o.rm = rm; o.gm = gm; return true; };
const special = (o, sb, sq, sn = 1, fac = 0) => { o.sb = sb; o.sq = sq; o.sn = sn; o.fac = fac; };
const prop = (o, p, ph = 0) => { o.prop = p; o.ph = ph; };
const post = (o, light) => { wall(o, 4, M.STONE); prop(o, light, 4); };

/**
 * Pure function of the city's hash. The trap lane of the vault's plate room: for each of its rows, the u of the left cell of the two-wide safe lane. It wanders at most one cell a row.
 *
 * @param {number} h - the city's hash @param {number} rows
 * @returns {number[]}
 * @example lanesOf(7, 8).length // 8
 * @example lanesOf(7, 8).every((u, i, a) => i === 0 || Math.abs(u - a[i - 1]) <= 1) // true
 * @example lanesOf(7, 8).every(u => u >= 31 && u <= 40) // true
 */
export function lanesOf(h, rows) {
  const out = [];
  let u = 35;
  for (let i = 0; i < rows; i++) { u = Math.min(40, Math.max(31, u + Math.floor(rand01(hash3(h, i, 0, 77)) * 3) - 1)); out.push(u); }
  return out;
}

/** Pure function of the city's hash. What a column needs of the city as a whole: its hash and its lane. @example cityOf(5).lane.length // 8 */
export const cityOf = h => ({h, lane: lanesOf(h, 8)});

/** Pure function. The height of the gate's arch over the floor at u (blocks). @example archAt(0) // 16 @example archAt(5) // 13 */
export const archAt = u => Math.round(ARCH_BASE + Math.sqrt(ARCH_RADIUS * ARCH_RADIUS - u * u));

/** Command (writes o). One colossus of the forecourt, at (du, dv) from its middle and front face: a legged giant seen from the gate, a gold belt, ember eyes and a fire on its head. */
function colossus(du, dv, o) {
  const a = Math.abs(du);
  wall(o, a <= 3 ? HEAD : a <= 6 ? SHOULDER : ARM, M.BASALT);
  if (a < 2) o.air = CROTCH;
  if (a <= 6) special(o, S.GOLD, BELT, 2);
  if (dv === 0 && a === 2) special(o, S.EMBER, HEAD - 4);
  if (du === 0 && dv === 3) prop(o, P.FIRE, HEAD);
}

/** Command (writes o). A column of the great gate's ring wall: the passage with its arch, a lamp set in the wall beside it. */
function gate(u, v, o) {
  const a = Math.abs(u);
  o.gm = M.AVENUE;
  if (a <= GATE_HALF) o.air = archAt(u);
  else if (a === GATE_HALF + 1) special(o, S.PILLAR_LAMP, 4);
}

/** Command (writes o). A column of the forecourt (the paved square in front of the gate): the avenue, the lamp posts, the two colossi. */
function forecourt(u, v, o) {
  o.gm = Math.abs(u) <= GATE_HALF ? M.AVENUE : M.FORECOURT;
  const a = Math.abs(u);
  if (inBox(a, v, COLOSSUS_U - 9, COLOSSUS_U + 9, COLOSSUS_FRONT, COLOSSUS_FRONT + COLOSSUS_DEPTH)) colossus(a - COLOSSUS_U, v - COLOSSUS_FRONT, o);
  else if (a === 8 && v >= -97 && v <= -73 && (v + 97) % 6 === 0) post(o, P.LANTERN);
}

/** Command (writes o). A column of the approach: a paved canyon with a lamp post now and then (someone keeps the way lit). */
function approach(u, v, o) {
  if (Math.abs(u) === 4 && (v + 124) % 8 === 4) post(o, P.LANTERN);
}

/** The house rows of the lots: [first v, last v, door] (door +1 faces +v, 0 alternates by plot). Three rows each side of the avenue. */
const ROWS = [[-63, -50, 1], [-43, -31, 0], [-25, -12, 1]];
/** The plots of a row: nearest the avenue first, from |u| = PLOT_FIRST, each PLOT_WIDTH wide, every PLOT_STEP. */
const PLOT_FIRST = 8, PLOT_WIDTH = 9, PLOT_STEP = 10, PLOTS = 4;

/**
 * Pure function of the city's hash. What stands on a plot: "house", "court", "stall" or "ruin".
 *
 * @param {number} h @param {number} side - 0 or 1 @param {number} row @param {number} i - plot index from the avenue
 * @returns {string}
 * @example ["house", "court", "stall", "ruin"].includes(plotKind(3, 0, 1, 2)) // true
 */
export function plotKind(h, side, row, i) {
  const r = rand01(hash3(h, side * PLOTS + i, row, 17));
  return r < 0.58 ? "house" : r < 0.7 ? "court" : r < 0.82 ? "stall" : "ruin";
}

/** Command (writes o). One column of a plot. (cu, cv) is the cell inside the plot (0..8 across, 0..depth-1 along), `door` +1 or -1 the side of v its door is on, `hh` the plot's hash. */
function plot(kind, cu, cv, depth, door, hh, o) {
  const bits = hh & 63;
  const edgeU = cu === 0 || cu === PLOT_WIDTH - 1, edgeV = cv === 0 || cv === depth - 1, rim = edgeU || edgeV;
  const front = door > 0 ? depth - 1 : 0, back = depth - 1 - front, atDoor = cv === front && Math.abs(cu - 4) <= (kind === "court" ? 1 : 0);
  o.gm = kind === "house" ? M.PLANK : M.PAVE;
  const ix = cu + cv * 3 + bits;
  if (kind === "house") {
    room(o, 5, M.CHALK, M.ROOF, M.PLANK);
    if (rim) { wall(o, 6, M.CHALK, M.ROOF); o.gm = M.PAVE; if (atDoor) o.air = 3; return; }
    const lit = bits & 1, mid = Math.floor(depth / 2);
    if (cu === 4 && cv === mid) prop(o, lit ? P.TABLE_LIT : P.TABLE);
    else if (cu === 1 && cv === (back ? back - 1 : 1)) prop(o, P.BARREL);
    else if (cu === 4 && cv === (back ? back - 1 : 1)) prop(o, bits & 2 ? P.SHELF : P.CRATE);
    else if (cu === 7 && cv === (back ? back - 1 : 1)) { if ((bits & 6) === 6) prop(o, P.CHEST); else if ((bits & 24) === 24) o.sp = SP.MIMIC; else if ((bits & 24) === 8) o.sp = SP.GHOST; }
    return;
  }
  if (kind === "court") {
    if (rim && !atDoor) wall(o, 2, M.CHALK);
    else if (cu === 4 && cv === Math.floor(depth / 2)) prop(o, P.STATUE);
    else if ((cu === 2 || cu === 6) && (cv === 2 || cv === depth - 3)) prop(o, P.BARREL);
    return;
  }
  if (kind === "stall") {
    if (cv === back || edgeU) wall(o, 4, M.CHALK);
    else if (cv === (back ? back - 3 : 3) && cu >= 2 && cu <= 6) { wall(o, 2, M.PLANK); if (cu === 2 || cu === 6) prop(o, P.LANTERN, 2); else if (ix % 2) prop(o, P.CRATE, 2); }
    else if (cv === (back ? back - 1 : 1) && ix % 3 === 0) prop(o, ix % 2 ? P.BARREL : P.CRATE);
    return;
  }
  const hRoll = rand01(hash3(hh, cu, cv, 29));
  if (rim) { if (hRoll < 0.65) wall(o, 1 + Math.floor(hRoll / 0.65 * 4), M.CHALK); else if (hRoll < 0.78) prop(o, P.RUBBLE); return; }
  if (hRoll < 0.18) prop(o, P.RUBBLE); else if (hRoll < 0.22) prop(o, P.BONES); else if (hRoll < 0.235) prop(o, P.WEB);
  else if (cu === 4 && cv === 4 && bits & 4) prop(o, P.OLD_CHEST);
}

/** Command (writes o). The lots: the rows of plots on both sides of the avenue. Returns whether the column is in a plot. */
function lots(u, v, L, o) {
  const a = Math.abs(u);
  if (a < PLOT_FIRST || a >= PLOT_FIRST + PLOT_STEP * PLOTS) return false;
  const i = Math.floor((a - PLOT_FIRST) / PLOT_STEP), cu = a - PLOT_FIRST - i * PLOT_STEP;
  if (cu >= PLOT_WIDTH) return false;
  for (let r = 0; r < ROWS.length; r++) {
    const [v0, v1, d] = ROWS[r];
    if (v < v0 || v > v1) continue;
    const side = u > 0 ? 1 : 0, door = d || ((i + side) & 1 ? 1 : -1), hh = hash3(L.h, side * PLOTS + i, r, 41);
    plot(plotKind(L.h, side, r, i), u > 0 ? cu : PLOT_WIDTH - 1 - cu, v - v0, v1 - v0 + 1, door, hh, o);
    return true;
  }
  return false;
}

/** The v of the lamp posts in the cross streets (the streets run at v -47..-45 and -29..-27). */
const STREET_LAMPS = [-46, -27];

/** Command (writes o). The plaza's fire and the posts of the avenue and the streets. Returns whether it wrote the column. */
function square(u, v, o) {
  const a = Math.abs(u), dv = v - 5;
  if (inBox(u, dv, -2, 2, -2, 2)) { wall(o, Math.abs(u) <= 1 && Math.abs(dv) <= 1 ? 2 : 1, M.CHALK); o.gm = M.POLISH; if (!u && !dv) prop(o, P.FIRE, 2); else if (a === 2 && Math.abs(dv) === 2) prop(o, P.LANTERN, 1); return true; }
  if (a === 6 && v >= -62 && v <= 18 && (v + 64) % 8 === 0) { post(o, P.LANTERN); return true; }
  if ((a === 14 || a === 34) && STREET_LAMPS.includes(v)) { post(o, P.LANTERN); return true; } // also stops the lens middle (v = -27) seeing down a street: the Places spot then faces up the avenue
  return false;
}

/** Command (writes o). The Great Hall: a portico of pillars under a gold-trimmed beam, then the nave (a red carpet, three pairs of pillars, hanging lamps, braziers). */
function greatHall(u, v, o) {
  if (!inBox(u, v, -20, 20, 22, 49)) return false;
  const a = Math.abs(u);
  o.gm = M.POLISH;
  if (v <= 26) {
    if (v >= 23 && v <= 24 && ((a >= 6 && a <= 7) || (a >= 12 && a <= 13) || (a >= 18 && a <= 19))) return wall(o, 15, M.KEEP, M.ROOF);
    room(o, 14, M.KEEP, M.ROOF, M.POLISH);
    if (v === 22) { o.top = 17; o.wm = M.TRIM; if (a === 20) prop(o, P.FIRE, 17); }
    return true;
  }
  if (a >= 19 || v <= 28 || v >= 48) {
    wall(o, 27, M.KEEP, M.ROOF);
    if (v <= 28 && a <= 3) o.air = 12; else if (v >= 48 && a <= 3) o.air = 13;
    else if (a === 20 && (v === 22 || v === 49)) prop(o, P.FIRE, 27);
    return true;
  }
  room(o, 22, M.KEEP, M.ROOF, M.POLISH);
  const pillar = ((a >= 8 && a <= 9) || (a >= 14 && a <= 15)) && ([32, 33, 37, 38, 42, 43].includes(v));
  if (pillar) o.rise = 22;
  else if (a === 5 && (v === 32 || v === 42)) prop(o, P.HANG, 21);
  else if (a === 11 && (v === 30 || v === 46)) prop(o, P.FIRE);
  else if (a === 17 && (v === 35 || v === 40)) prop(o, P.STATUE);
  else if (a === 5 && (v === 45 || v === 34)) o.sp = SP.ARMOUR;
  else if (u === 16 && v === 46) prop(o, P.CHEST);
  else if (u === -16 && v === 46) o.sp = SP.MIMIC;
  else if (a <= 3) prop(o, P.CARPET);
  return true;
}

/** The dais of the Throne Hall: from v = 58 rises one cell, two from v = 60, three from v = 62. */
const DAIS = [[58, 1], [60, 2], [62, 3]], DAIS_TOP = 3;

/** Pure function. The height of the Throne Hall's dais at v (0 below it). @example daisAt(57) // 0 @example daisAt(61) // 2 @example daisAt(66) // 3 */
export const daisAt = v => DAIS.reduce((h, [from, rise]) => v >= from ? rise : h, 0);

/** Command (writes o). The Throne Hall: a long hall up a stair of three steps to a throne of gold plate. The Hollow King stands on a vault seal before it; four fires ward him. */
function throneHall(u, v, o) {
  if (!inBox(u, v, -13, 13, 50, 69)) return false;
  const a = Math.abs(u);
  o.gm = M.POLISH;
  if (a >= 12 || v >= 68 || v <= 51) {
    wall(o, 21, M.KEEP, M.ROOF);
    if (v <= 51 && a <= 3) o.air = 13;
    return true;
  }
  room(o, 18, M.KEEP, M.ROOF, M.POLISH);
  const dais = daisAt(v);
  o.rise = dais;
  if (dais === DAIS_TOP) o.gm = M.GOLD; else if (dais) o.gm = M.TRIM;
  if (v >= 65 && v <= 66 && a <= 1) { o.rise = DAIS_TOP + 1; o.wm = M.GOLD; }
  else if (v >= 65 && v <= 66 && a === 2) { o.rise = DAIS_TOP + 2; o.wm = M.GOLD; }
  else if (v === 67 && a <= 2) { o.rise = a <= 1 ? 12 : 10; o.wm = M.GOLD; o.gm = M.GOLD; }
  else if (a === 6 && v === 63) prop(o, P.FIRE, DAIS_TOP);
  else if (a === 6 && v === 56) { o.rise = 3; o.wm = M.STONE; prop(o, P.FIRE, 3); }
  else if (u === 0 && v === 63) { special(o, S.SEAL, DAIS_TOP - 1); o.sp = SP.KING; o.ph = DAIS_TOP; }
  else if (u === -9 && v === 66) prop(o, P.KEY, DAIS_TOP);
  return true;
}

/** The Forge Hall's lava trough: the u it covers, the v it runs over, the v of its footbridge. */
const TROUGH_U = [-38, -37], TROUGH_V = [30, 60], BRIDGE_V = [44, 45], TROUGH_DEPTH = 3, TROUGH_LAVA = 2;

/** Command (writes o). The Forge Hall: iron floor, a two-wide trough of lava with a footbridge, forges and anvils along the west wall, and the imps that tend them. */
function forgeHall(u, v, o) {
  if (!inBox(u, v, -48, -25, 24, 66)) return false;
  o.gm = M.IRON;
  if (u <= -47 || u >= -26 || v <= 25 || v >= 65) {
    wall(o, 16, M.BASALT, M.ROOF);
    if (u >= -26 && inBox(u, v, -26, -25, 40, 43)) o.air = 7; else if (v <= 25 && inBox(u, v, -38, -35, 24, 25)) o.air = 7;
    return true;
  }
  room(o, 13, M.BASALT, M.ROOF, M.IRON);
  if (u >= TROUGH_U[0] && u <= TROUGH_U[1] && v >= TROUGH_V[0] && v <= TROUGH_V[1] && !(v >= BRIDGE_V[0] && v <= BRIDGE_V[1])) { o.dig = TROUGH_DEPTH; o.lava = TROUGH_LAVA; return true; }
  const bay = (v - 30) % 6 === 0 && v >= 30 && v <= 60;
  if (u === -45 && bay) prop(o, P.FORGE); else if (u === -43 && bay) prop(o, P.ANVIL);
  else if (u === -28 && (v === 28 || v === 62)) prop(o, P.BARREL);
  else if ((u === -41 || u === -32) && (v === 33 || v === 47 || v === 59)) prop(o, P.HANG, 12);
  else if ((u === -33 && (v === 35 || v === 52)) || (u === -41 && v === 55)) o.sp = SP.IMP;
  else if ((u === -30 || u === -44) && v === 45) o.sp = SP.ARMOUR;
  else if (u === -28 && v === 63) prop(o, P.GILDED);
  return true;
}

/** The Vault's rooms along v (interior u 31..41, the doorways at u 35..37): the plates room, the pit, the blades, the treasure; the walls between them. */
const V_PLATES = [27, 34], V_PIT = [38, 45], V_BLADES = [49, 57], V_TREASURE = [60, 64], V_DIVIDERS = [[35, 36], [47, 48], [58, 59]], VAULT_AIR = 6;

/** Command (writes o). The Vault: a keyed door in its front wall, then a room of pressure plates under dart walls (a safe lane), a pit crossed on crumbling tiles, a gallery of swinging blades, and the treasure on an idol plinth between two boulder gates. */
function vault(u, v, L, o) {
  if (!inBox(u, v, 29, 43, 24, 66)) return false;
  o.gm = M.VAULT;
  if (u <= 30 || u >= 42 || v <= 25 || v >= 65) {
    wall(o, 10, M.VAULT, M.ROOF);
    if (v <= 25 && u >= 35 && u <= 37) special(o, S.KEYDOOR, 0, 4);
    else if (v >= V_PLATES[0] && v <= V_PLATES[1] && (u === 30 || u === 42) && v % 2 === 0) special(o, S.DART + (u === 30 ? 1 : 3), 0, 2, u === 30 ? 1 : 3);
    else if ((u === 30 || u === 42) && ((v >= V_PLATES[0] && v <= V_PLATES[1] && v % 2) || v === 40 || v === 44 || v === 50 || v === 54 || v === 57 || v === 60 || v === 64)) special(o, S.LAMP, 3);
    else if (v === 62 && (u === 30 || u === 42)) special(o, S.BOULDER + (u === 30 ? 1 : 3), 1, 2, u === 30 ? 1 : 3);
    return true;
  }
  room(o, VAULT_AIR, M.VAULT, M.ROOF, M.VAULT);
  const door = Math.abs(u - 36) <= 1;
  for (const [d0, d1] of V_DIVIDERS) if (v >= d0 && v <= d1) { o.rise = door ? 0 : VAULT_AIR; if (door) o.air = 4; return true; }
  if (v >= V_PLATES[0] && v <= V_PLATES[1]) { const lane = L.lane[v - V_PLATES[0]]; if (u !== lane && u !== lane + 1) special(o, S.PLATE, -1); return true; }
  if (v >= V_PIT[0] && v <= V_PIT[1]) {
    o.dig = 3; prop(o, P.SPIKES, -3);
    if (door) { o.lid = 1; special(o, S.CRUMBLE, -1); }
    return true;
  }
  if (v >= V_BLADES[0] && v <= V_BLADES[1]) { if ((u === 33 || u === 36 || u === 39) && (v === 51 || v === 55)) special(o, S.BLADE, VAULT_AIR); else if (u === 31 && v === 49) prop(o, P.BONES); return true; }
  if (v >= V_TREASURE[0] && v <= V_TREASURE[1]) {
    if (u === 36 && v === 62) prop(o, P.IDOL);
    else if (u === 32 && v === 64) prop(o, P.GILDED);
    else if (u === 40 && v === 64) prop(o, P.RELIC);
    else if (u === 34 && v === 64) o.sp = SP.MIMIC;
    else if ((u === 31 || u === 41) && v === 60) prop(o, P.SKULL);
  }
  return true;
}

/**
 * Pure function of (u, v) and the city's hash (writes the record `o`, which it returns). The column of the city at (u, v) in the city's frame: `o.on` is 0 for a
 * column the city does not own (natural cave there). Everything is decided here, once per plan column.
 *
 * @param {number} u @param {number} v @param {{h: number, lane: number[]}} L - cityOf(hash) @param {object} o - a record (newColumn()), reset and filled
 * @returns {object} o
 * @example cityColumn(0, -100, cityOf(1), newColumn()).on // 1 (the forecourt)
 * @example cityColumn(0, 0, cityOf(1), newColumn()).gm === M.AVENUE // true (the avenue)
 * @example cityColumn(0, -66, cityOf(1), newColumn()).air // 16 (the gate's arch)
 * @example cityColumn(100, 0, cityOf(1), newColumn()).on // 0
 */
export function cityColumn(u, v, L, o) {
  reset(o);
  const [c0, c1, c2, c3] = CITY, [f0, f1, f2, f3] = FORECOURT, [a0, a1, a2, a3] = APPROACH;
  const inCity = inBox(u, v, c0, c1, c2, c3), inFore = inBox(u, v, f0, f1, f2, f3), inApproach = inBox(u, v, a0, a1, a2, a3);
  if (!inCity && !inFore && !inApproach) {
    if (!(inBox(u, v, c0 - RING, c1 + RING, c2 - RING, c3 + RING) || inBox(u, v, f0 - RING, f1 + RING, f2 - RING, f3 + RING) || inBox(u, v, a0 - RING, a1 + RING, a2, a3 + RING))) return o;
    o.on = 1;
    wall(o, FULL, M.KEEP, M.KEEP);
    if (inBox(u, v, -GATE_HALF - 1, GATE_HALF + 1, GATE_V[0], GATE_V[1])) gate(u, v, o);
    return o;
  }
  o.on = 1;
  if (inApproach) { o.gm = M.PAVE; approach(u, v, o); return o; }
  if (inFore) { forecourt(u, v, o); return o; }
  o.gm = Math.abs(u) <= GATE_HALF && v <= 21 ? M.AVENUE : M.PAVE;
  if (square(u, v, o) || greatHall(u, v, o) || throneHall(u, v, o) || forgeHall(u, v, o) || vault(u, v, L, o) || lots(u, v, L, o)) return o;
  return o;
}
