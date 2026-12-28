/**
 * Drawing of the mall under the field stair (plan.js has the layout and the reasons). `drawMall(site, w)` writes every block of the site that
 * falls in the writer w (vast/kit.js columnWriter: one surface column or one deep slab); the writer drops the rest, so every column runs the
 * same code. Big parts are filled as boxes (clipped by the writer), so a column costs a few thousand cheap box tests.
 */
import {ID} from "../../blocks.js";
import {furnKey} from "../../furniture/blockdefs.js";
import {d8} from "../../vast/kit.js";
import {hash3} from "../../noise.js";
import {M, STAIR, VEST, FLAT_HALF, floors, stairRun, shopKind} from "./plan.js";

const LETTER = ["n", "e", "s", "w"];
/** Facings in world terms: the local v axis runs north (-z). */
const N = 0, E = 1, S = 2, W = 3;
/** Shop fronts: the opening's offset and width in a lot, its height, and the row of the sign band over it. */
const FRONT = {at: 2, w: 6, h: 3, band: 4};
/** Lights inside a shop every this many blocks; share of shop lights that are dead. */
const SHOP_LIGHT = 4, DEAD_SHARE = 0.2;
/** The fountain: rim radius (octagon) and water radius, and the jet's height. */
const FOUNTAIN = {rim: 3, water: 2, jet: 3, u: 47.5, v: 18.5};
/** The escalators: steps (one storey), and their rows (v) and bottom ends (u). */
const ESC = {up: {v: [15, 16], u: 44, dir: -1}, down: {v: [21, 22], u: 51, dir: 1}};
const BANDS = ["mall_band_teal", "mall_band_coral", "mall_band_gold"];

let B = null;
/** Query (memoized). Block ids by key, looked up on first use (after every block is registered); throws on a missing key. */
const id = key => { B ??= new Map(); if (!B.has(key)) { if (ID[key] === undefined) throw new Error(`mall: unknown block "${key}"`); B.set(key, ID[key]); } return B.get(key); };
/** Query. Id of a four-facing block for a world facing. */
const faced = (key, f) => id(`${key}_${LETTER[f]}`);
/** Query. Id of a furniture piece facing f (single-facing pieces have one id). */
const furn = (key, f) => id(ID[`${key}@1`] === undefined ? key : furnKey(key, f));

/**
 * Command. Draws every block of a site in the writer.
 *
 * @param {object} site - plan.js siteAt(...)
 * @param {object} w - vast/kit.js columnWriter
 */
export function drawMall(site, w) {
  const {yL, yU, yR} = floors(site.yU);
  /** local writers: u east, v north */
  const P = {
    set: (u, y, v, b) => w.set(site.x0 + u, y, site.zS - v, b),
    fill: (u0, y0, v0, u1, y1, v1, b) => w.fill(site.x0 + u0, y0, site.zS - v0, site.x0 + u1, y1, site.zS - v1, b),
    hits: (u0, v0, u1, v1) => w.hits([site.x0 + Math.min(u0, u1), site.zS - Math.max(v0, v1), site.x0 + Math.max(u0, u1), site.zS - Math.min(v0, v1)]),
  };
  const h = (a, b, k) => hash3(site.seed, a, b, k);
  if (P.hits(-1, -1, M.W, M.D)) {
    shell(P, yL, yU, yR);
    for (const [floor, y] of [[0, yL], [1, yU]]) concourse(P, floor, y, h);
    foodCourt(P, yL, yR);
    anchor(P, yL, yU);
    atrium(P, yL, yU, yR);
    service(P, yL);
    for (const [floor, y] of [[0, yL], [1, yU]]) for (const row of ["s", "n"]) for (let i = 0; i < (M.SHOPS[1] - M.SHOPS[0] + 1) / M.SHOP_W; i++) shop(P, site, floor, y, row, i, h);
    overgrowth(P, yL, h);
  }
  vestibule(P, w, site, yU);
  stair(site, w);
}

/** Command. The mall's box of rock-dark concrete, its floors, the open storeys and the roof lights. */
function shell(P, yL, yU, yR) {
  P.fill(0, yL - 1, 0, M.W - 1, yR + 1, M.D - 1, id("concrete_dark"));
  P.fill(1, yL, 1, M.W - 2, yL, M.D - 2, id("mall_terrazzo"));
  P.fill(1, yL + 1, 1, M.W - 2, yL + M.AIR, M.NORTH[1] - 1, 0); // the lower storey (walls go back in below; v NORTH[1] stays as the shops' back wall)
  P.fill(1, yU, 1, M.W - 2, yU, M.NORTH[1] - 1, id("mall_terrazzo")); // the upper floor
  P.fill(1, yU + 1, 1, M.W - 2, yU + M.AIR, M.NORTH[1] - 1, 0);
}

/** Command. A concourse: open between the shop rows, ceiling light panels in banks (dead until the mall wakes), planters and benches. */
function concourse(P, floor, y, h) {
  const [v0, v1] = M.CONCOURSE, top = y + M.STOREY;
  for (const v of [M.SOUTH[1], M.NORTH[0]]) P.fill(M.SHOPS[0], y + 1, v, M.SHOPS[1], top - 1, v, id("concrete_panel")); // shop fronts, cut open per shop below
  for (let u = M.SHOPS[0] + 2; u <= M.SHOPS[1]; u += 4) for (const v of [16, 21]) if (u < M.ATRIUM.u[0] || u > M.ATRIUM.u[1]) P.set(u, top, v, id("lim_fluoro_dead"));
  for (const u of [22, 30, 66, 72]) {
    P.fill(u, y + 1, 18, u + 1, y + 1, 19, id("mall_planter"));
    P.set(u, y + 2, 18, furn(["plant_palm", "plant_ficus", "plant_bamboo"][h(u, floor, 3) % 3], S)); P.set(u + 1, y + 2, 19, furn("plant_bush", S));
    P.set(u - 1, y + 1, 18, furn("bench_oak", E)); P.set(u + 2, y + 1, 19, furn("bench_oak", W));
  }
  if (floor === 1) { // the balcony edges: over the food court and round the atrium
    P.fill(M.SHOPS[0], y + 1, v0, M.SHOPS[0], y + 1, v1, id("lim_rail_z"));
    P.set(48, y + 1, v0 + 1, faced("mall_directory", S)); P.set(48, y + 2, v0 + 1, faced("mall_directory", S));
  }
}

/** Command. The food court: two storeys high, counters with lit signs along the west wall, tables in rows, lights on the roof. */
function foodCourt(P, yL, yR) {
  const [u0, u1] = M.FOOD, [, vN] = M.NORTH;
  P.fill(u0, yL + 1, 1, u1, yR - 1, vN, 0);
  P.fill(u0, yL + 1, 1, u0, yR - 1, vN, id("concrete_panel"));
  for (let v = 3; v <= vN - 3; v += 6) {
    P.fill(u0 + 1, yL + 1, v, u0 + 1, yL + 1, v + 3, furn("counter_white", E));
    P.set(u0 + 1, yL + 2, v + 1, furn("coffee_machine", E));
    P.fill(u0, yL + 4, v, u0, yL + 5, v + 3, id(BANDS[(v / 6 | 0) % BANDS.length]));
  }
  for (let v = 4; v <= vN - 3; v += 4) for (let u = u0 + 5; u <= u1 - 2; u += 4) {
    P.set(u, yL + 1, v, furn("table_dining_white", N));
    P.set(u - 1, yL + 1, v, furn("chair_white", E)); P.set(u + 1, yL + 1, v, furn("chair_white", W));
  }
  for (let u = u0 + 3; u <= u1 - 1; u += 4) for (let v = 4; v <= 34; v += 6) P.set(u, yR, v, id("lim_fluoro_dead"));
}

/** Command. The department store at the east end: dark halls of racks and still figures behind a grille that is down, with one gap. */
function anchor(P, yL, yU) {
  const [u0, u1] = M.ANCHOR, [v0, v1] = M.CONCOURSE;
  for (const y of [yL, yU]) {
    P.fill(u0, y + 1, 1, u0, y + M.AIR, M.NORTH[1], id("concrete_panel"));
    P.fill(u0, y + 1, v0, u0, y + 3, v1, id("lim_grille_z")); P.fill(u0, y + 1, 18, u0, y + 2, 18, 0);
    P.fill(u0, y + 4, v0, u0, y + 5, v1, id("mall_band_gold"));
    for (let v = 3; v <= M.NORTH[1] - 2; v += 4) for (let u = u0 + 3; u <= u1 - 2; u += 3) P.set(u, y + 1, v, furn(y === yL ? "rack_bay_stock" : "sofa_gray", N));
    for (const [u, v] of [[u0 + 4, 16], [u0 + 4, 21], [u0 + 9, 18]]) { P.set(u, y + 1, v, id("lim_figure_lo")); P.set(u, y + 2, v, id("lim_figure_hi")); P.set(u, y + 1, v + 1, 0); }
  }
}

/** Command. The atrium: the upper floor opened over the lower concourse, rails round the hole, the false skylight, the fountain and the escalators. */
function atrium(P, yL, yU, yR) {
  const {u: [u0, u1], v: [v0, v1]} = M.ATRIUM;
  P.fill(u0, yU, v0, u1, yU + M.AIR, v1, 0);
  P.fill(u0, yR, v0, u1, yR, v1, id("mall_sky"));
  for (let u = u0; u <= u1; u++) { P.set(u, yU + 1, v0 - 1, id("lim_rail_x")); P.set(u, yU + 1, v1 + 1, id("lim_rail_x")); }
  const escTop = (u, v) => Object.values(ESC).some(e => e.v.includes(v) && u === e.u + e.dir * M.STOREY); // the cell where an escalator steps off onto the upper floor
  for (let v = v0; v <= v1; v++) for (const u of [u0 - 1, u1 + 1]) if (!escTop(u, v)) P.set(u, yU + 1, v, id("lim_rail_z"));
  const f = FOUNTAIN;
  for (let v = Math.floor(f.v - f.rim); v <= Math.ceil(f.v + f.rim); v++) for (let u = Math.floor(f.u - f.rim); u <= Math.ceil(f.u + f.rim); u++) {
    const d = d8(u + 0.5 - f.u, v + 0.5 - f.v);
    if (d <= f.water) P.set(u, yL + 1, v, id("water_8")); else if (d <= f.rim) P.set(u, yL + 1, v, id("mall_terrazzo"));
  }
  P.fill(47, yL + 1, 18, 48, yL + 1, 19, id("mall_steel")); P.fill(47, yL + 2, 18, 48, yL + 1 + f.jet, 19, id("water_8"));
  for (const [kind, e] of Object.entries(ESC)) for (let k = 0; k < M.STOREY; k++) {
    const u = e.u + e.dir * k, y = yL + 1 + k, face = e.dir < 0 ? W : E;
    for (const v of e.v) { P.set(u, y, v, id(`esc${kind}_stair_${LETTER[face]}`)); if (k > 0) P.fill(u, yL + 1, v, u, y - 1, v, id("mall_steel")); }
    P.set(u, y + 1, e.v[0] - 1, id("lim_rail_x")); P.set(u, y + 1, e.v[1] + 1, id("lim_rail_x"));
  }
}

/** Command. The service corridor behind the north shops: bare concrete, pipes, tubes, a loading dock whose door opens onto rock, and a seam of yellow wallpaper. */
function service(P, yL) {
  const [v0, v1] = M.SERVICE;
  P.fill(1, yL, v0, M.W - 2, yL, v1, id("concrete"));
  P.fill(1, yL + 1, v0, M.W - 2, yL + 4, v1, 0);
  P.fill(1, yL + 5, v0, M.W - 2, yL + 5, v1, id("concrete"));
  for (let u = 3; u < M.W - 2; u += 6) P.set(u, yL + 5, 39, id(u % 4 ? "lim_fluoro" : "lim_fluoro_dim"));
  P.fill(1, yL + 4, v1, M.W - 2, yL + 4, v1, id("lim_pipe_x"));
  P.fill(M.W - 9, yL + 1, v0 - 3, M.W - 2, yL + 4, v1, 0); P.fill(M.W - 9, yL, v0 - 3, M.W - 2, yL, v1, id("concrete"));
  for (const u of [M.W - 7, M.W - 5]) P.set(u, yL + 1, v0 - 1, furn("pallet_loaded", N));
  P.fill(M.W - 2, yL + 1, v0 - 2, M.W - 2, yL + 3, v0, id("lim_grille_z"));
  P.fill(29, yL + 1, M.D - 1, 31, yL + 3, M.D - 1, id("lim_wallpaper")); P.fill(30, yL + 1, M.D - 1, 30, yL + 2, M.D - 1, id("lim_seam"));
  P.set(30, yL + 4, M.D - 1, id("lim_wallpaper_damp"));
}

/**
 * Command. One shop lot: side walls, a front with an opening, a sign band and a grille (open, half down or down), lights, and its kind's
 * insides. The lower north shops have a door into the service corridor.
 */
function shop(P, site, floor, y, row, i, h) {
  const u0 = M.SHOPS[0] + i * M.SHOP_W, u1 = u0 + M.SHOP_W - 1, [r0, r1] = row === "s" ? M.SOUTH : [M.NORTH[0], M.NORTH[1] - 1];
  const front = row === "s" ? M.SOUTH[1] : M.NORTH[0], back = row === "s" ? r0 : r1, inward = row === "s" ? S : N, out = row === "s" ? N : S;
  if (!P.hits(u0, r0, u1, r1)) return;
  const top = y + M.STOREY, wall = id("concrete_panel");
  P.fill(u0, y + 1, r0, u0, top - 1, r1, wall); P.fill(u1, y + 1, r0, u1, top - 1, r1, wall);
  if (floor === 1 && row === "s" && u1 >= M.ENTRY[0] && u0 <= M.ENTRY[1]) { // the two lots the entrance passage runs through: solid, with the passage cut through them
    P.fill(u0, y + 1, r0, u1, top - 1, front, wall);
    P.fill(Math.max(u0, M.ENTRY[0]), y + 1, r0, Math.min(u1, M.ENTRY[1]), y + 4, front, 0);
    P.set(Math.max(u0, M.ENTRY[0]) + 1, y + 4, (r0 + front) >> 1, id("lim_fluoro"));
    return;
  }
  const kind = shopKind(site.seed, floor, row, i), a = u0 + FRONT.at, b = a + FRONT.w - 1;
  P.fill(a, y + 1, front, b, y + FRONT.h, front, 0);
  P.fill(a, y + FRONT.band, front, b, y + FRONT.band + 1, front, id(BANDS[h(i, floor, row === "n" ? 5 : 6) % BANDS.length]));
  const grille = kind === "forest" ? 1 : h(i, floor, row === "n" ? 7 : 8) % 3; // 0 open, 1 half down, 2 down with a gap
  if (grille === 1) P.fill(a, y + FRONT.h, front, b, y + FRONT.h, front, id("lim_grille_x"));
  if (grille === 2) { P.fill(a, y + 1, front, b, y + FRONT.h, front, id("lim_grille_x")); P.fill(a + 2, y + 1, front, a + 2, y + 2, front, 0); }
  for (let v = r0 + 2; v < r1; v += SHOP_LIGHT) for (let u = u0 + 2; u < u1; u += SHOP_LIGHT) P.set(u, top, v, id(kind === "forest" ? "lim_void" : h(u, v, floor) % 100 < DEAD_SHARE * 100 ? "lim_fluoro_dead" : "lim_fluoro"));
  insides(P, kind, {u0, u1, r0, r1, y, top, front, back, inward, out, floor, row, i, h});
  if (floor === 0 && row === "n" && kind !== "forest") P.fill(u0 + 5, y + 1, M.NORTH[1], u0 + 5, y + 2, M.NORTH[1], 0);
}

/** Command. The insides of a shop by kind (L: the lot's numbers, see shop). */
function insides(P, kind, L) {
  const {u0, u1, r0, r1, y, top, inward, out, h} = L, deep = (a, b) => (L.row === "s" ? [a, b] : [b, a]);
  const rows = (fn, step = 3) => { for (let v = r0 + 2; v <= r1 - 2; v += step) for (let u = u0 + 2; u <= u1 - 2; u += 2) fn(u, v); };
  switch (kind) {
    case "clothes": rows((u, v) => P.set(u, y + 1, v, furn("coat_rack", out))); for (const u of [u0 + 3, u0 + 6]) { const v = L.front + (L.row === "s" ? -1 : 1); P.set(u, y + 1, v, id("lim_figure_lo")); P.set(u, y + 2, v, id("lim_figure_hi")); } break;
    case "shoes": for (let u = u0 + 1; u < u1; u++) { P.set(u, y + 1, L.back, furn("shoe_rack", out)); P.set(u, y + 2, L.back, furn("shoe_rack", out)); } P.set(u0 + 4, y + 1, (r0 + r1) >> 1, furn("bench_cushion", out)); break;
    case "toys": rows((u, v) => P.set(u, y + 1, v, furn(["toy_bear", "toy_blocks", "kids_chair"][(u + v) % 3], out)), 4); P.set(u0 + 4, y + 1, (r0 + r1) >> 1, furn("kids_table", out)); break;
    case "electronics": for (let u = u0 + 1; u < u1; u++) { P.set(u, y + 1, L.back, furn("tv_unit_on", out)); P.set(u, y + 2, L.back, furn("tv_unit_on", out)); } rows((u, v) => P.set(u, y + 1, v, furn("desk_pc_white", out)), 4); break;
    case "showroom": P.set(u0 + 3, y + 1, (r0 + r1) >> 1, furn("sofa_red", out)); P.set(u0 + 4, y + 1, (r0 + r1) >> 1, furn("sofa_red", out)); P.set(u0 + 6, y + 1, (r0 + r1) >> 1, furn("lamp_floor_brass", out)); P.set(u0 + 4, y + 1, ((r0 + r1) >> 1) + (L.row === "s" ? 1 : -1), furn("rug_persian", out)); break;
    case "music": rows((u, v) => P.set(u, y + 1, v, id("music_box")), 3); for (let u = u0 + 1; u < u1; u++) P.set(u, y + 1, L.back, furn("speaker_box", out)); break;
    case "cafe": for (let u = u0 + 1; u < u1; u++) P.set(u, y + 1, L.back + (L.row === "s" ? 1 : -1), furn("counter_oak", out)); P.set(u0 + 2, y + 2, L.back + (L.row === "s" ? 1 : -1), furn("coffee_machine", out)); rows((u, v) => P.set(u, y + 1, v, furn("table_side_round", out)), 4); break;
    case "flooded": P.fill(u0 + 1, y + 1, Math.min(r0, r1), u1 - 1, y + 1, Math.max(r0, r1), id("water_2")); break;
    case "arcade": for (let u = u0 + 1; u < u1; u += 2) for (const v of deep(r0 + 1, r1 - 3)) { P.set(u, y + 1, v, furn("speaker_box", out)); P.set(u, y + 2, v, furn("tv_unit_on", out)); } P.fill(u0 + 1, top, Math.min(r0, r1), u1 - 1, top, Math.max(r0, r1), id("concrete_dark")); break;
    case "forest": {
      const lo = Math.min(r0, r1), hi = Math.max(r0, r1);
      P.fill(u0 + 1, y, lo, u1 - 1, y, hi, id("grass")); P.fill(u0 + 1, top, lo, u1 - 1, top, hi, id("lim_void"));
      P.fill(u0 + 1, y + 1, hi, u1 - 1, top - 1, hi, id("lim_void")); P.fill(u0 + 1, y + 1, lo, u0 + 1, top - 1, hi, id("lim_void")); P.fill(u1 - 1, y + 1, lo, u1 - 1, top - 1, hi, id("lim_void"));
      for (const [du, dv] of [[3, 3], [6, 7], [3, 9]]) { const u = u0 + du, v = L.row === "s" ? r1 - dv : r0 + dv; P.fill(u, y + 1, v, u, y + 4, v, id("oak_log")); P.fill(u - 1, y + 4, v - 1, u + 1, y + 6, v + 1, id("oak_leaves")); P.set(u, y + 4, v, id("oak_log")); }
      for (let k = 0; k < 6; k++) P.set(u0 + 2 + (h(k, L.i, 41) % 6), y + 1, lo + 1 + (h(k, L.i, 43) % (hi - lo - 1)), id(k % 2 ? "tallgrass" : "fern"));
      break;
    }
    case "yellow": {
      const lo = Math.min(r0, r1), hi = Math.max(r0, r1);
      P.fill(u0 + 1, y, lo, u1 - 1, y, hi, id("lim_carpet")); P.fill(u0 + 1, y + 4, lo, u1 - 1, y + M.AIR, hi, id("lim_wallpaper"));
      P.fill(u0 + 1, y + 4, lo, u1 - 1, y + 4, hi, id("lim_ceiling")); P.set(u0 + 4, y + 4, (lo + hi) >> 1, id("lim_fluoro")); P.set(u0 + 5, y + 4, (lo + hi) >> 1, id("lim_fluoro"));
      for (const u of [u0 + 1, u1 - 1]) P.fill(u, y + 1, lo, u, y + 3, hi, id("lim_wallpaper"));
      P.fill(u0 + 1, y + 1, L.back, u1 - 1, y + 3, L.back, id("lim_wallpaper")); P.fill(u0 + 4, y + 1, L.back, u0 + 4, y + 2, L.back, id("lim_seam"));
      P.set(u0 + 3, y + 1, (lo + hi) >> 1, id("lim_puddle"));
      break;
    }
    default: P.set(u0 + 4, y + 1, (r0 + r1) >> 1, furn("chair_office_black", inward)); P.set(u0 + 6, y + 1, r0 + 2, id("lim_puddle")); break; // empty
  }
}

/** Command. The far end of the lower concourse, overgrown: grass through the terrazzo, two trees under the ceiling, vines from the slab. */
function overgrowth(P, yL, h) {
  const [v0, v1] = M.CONCOURSE;
  for (let v = v0; v <= v1; v++) for (let u = 60; u <= M.SHOPS[1]; u++) {
    const r = h(u, v, 51) % 100, edge = (u - 60) * 5;
    if (r < edge) P.set(u, yL, v, id("grass"));
    if (r < edge / 3 && P.hits(u, v, u, v)) P.set(u, yL + 1, v, id(r % 2 ? "tallgrass" : "fern"));
    if (r > 96) P.set(u, yL + M.AIR, v, id("hangvine"));
  }
  for (const [u, v] of [[68, 15], [74, 22]]) { P.fill(u, yL + 1, v, u, yL + 5, v, id("oak_log")); P.fill(u - 2, yL + 5, v - 2, u + 2, yL + 6, v + 2, id("oak_leaves")); P.set(u, yL + 5, v, id("oak_log")); }
}

/** Command. The vestibule between the stair and the mall: an old wooden door, a rusty gate with one bar gone, the mall's door with its grille half down. */
function vestibule(P, w, site, yU) {
  const mid = M.W / 2, [vA, vB] = [-VEST.LEN, 0];
  P.fill(mid - VEST.HALF - 1, yU - 1, vA - 1, mid + VEST.HALF + 1, yU + 5, vB, id("concrete_dark"));
  P.fill(mid - VEST.HALF, yU, vA, mid + VEST.HALF, yU, -1, id("concrete"));
  P.fill(mid - VEST.HALF, yU + 1, vA, mid + VEST.HALF, yU + 4, -1, 0);
  P.set(mid, yU + 4, -4, id("lim_fluoro_dim"));
  P.fill(mid - VEST.HALF, yU + 1, -3, mid + VEST.HALF, yU + 4, -3, id("cage_bars")); P.fill(mid, yU + 1, -3, mid, yU + 2, -3, 0);
  P.fill(mid - 1, yU + 1, 0, mid + 1, yU + 3, 0, 0); P.fill(mid - 1, yU + 3, 0, mid + 1, yU + 3, 0, id("lim_grille_x"));
  P.fill(M.DOOR[0], yU + 1, 1, M.DOOR[1], yU + 3, M.SOUTH[1], 0);
  P.fill(mid - VEST.HALF, yU + 1, -6, mid + VEST.HALF, yU + 4, -6, id("concrete_dark")); // the old wooden door in a wall of its own
  w.mb("door_oak", site.x0 + mid, yU + 1, site.zS + 6, S);
}

/**
 * Command. The stair from the field down to the vestibule: a three-wide flight of polished steps in a concrete tunnel with a landing every
 * FLIGHT steps and a ceiling light every LIGHT_EVERY steps (dark stretches between), coming up into the field as a plain opening with a
 * concrete kerb and rails on three sides.
 */
function stair(site, w) {
  const run = stairRun(site.yU, site.yg), x = site.hx, z1 = site.zS + VEST.LEN + 1, hf = STAIR.HALF;
  const zOf = k => z1 + run.at(k);
  if (!w.hits([x - hf - 1, site.zS, x + hf + 1, site.hz + FLAT_HALF + 1])) return;
  for (let k = 1; k <= run.steps; k++) {
    const z = zOf(k), y = site.yU + k, landing = k % STAIR.FLIGHT === 0 && k < run.steps;
    const lenAfter = landing ? STAIR.LANDING : 0;
    for (let dz = 0; dz <= lenAfter; dz++) {
      const zz = z + dz, flat = dz > 0;
      w.fill(x - hf - 1, y - 2, zz, x + hf + 1, y + STAIR.HEAD + 1, zz, id("concrete_dark")); // the tunnel's shell
      w.fill(x - hf, y - 1, zz, x + hf, y - 1, zz, id("concrete"));
      w.fill(x - hf, y, zz, x + hf, y, zz, flat ? id("polished") : id(`polished_stair_${LETTER[S]}`));
      w.fill(x - hf, y + 1, zz, x + hf, y + STAIR.HEAD, zz, 0);
      if (!flat && k % STAIR.LIGHT_EVERY === 0) w.set(x, y + STAIR.HEAD + 1, zz, id("lim_fluoro"));
    }
  }
  w.fill(x - hf, site.yU + 1, z1 - 1, x + hf, site.yU + STAIR.HEAD, z1 - 1, 0); // from the last step into the vestibule
  // the field: air over the top steps up to the sky, a kerb and rails round the opening
  const top = zOf(run.steps);
  for (let k = run.steps; k >= 1 && site.yU + k + STAIR.HEAD + 1 > site.yg - 1; k--) { w.fill(x - hf, site.yU + k + 1, zOf(k), x + hf, site.yg + 8, zOf(k), 0); w.fill(x - hf - 1, site.yg + 1, zOf(k), x + hf + 1, site.yg + 8, zOf(k), 0); }
  const open0 = zOf(Math.max(1, run.steps - STAIR.HEAD - 1));
  w.fill(x - hf - 1, site.yg, open0, x + hf + 1, site.yg, open0, id("concrete"));
  for (let z = open0; z <= top; z++) for (const dx of [-hf - 1, hf + 1]) { w.set(x + dx, site.yg, z, id("concrete")); w.set(x + dx, site.yg + 1, z, id("lim_rail_z")); }
  for (let dx = -hf - 1; dx <= hf + 1; dx++) w.set(x + dx, site.yg + 1, open0, id("lim_rail_x"));
  w.fill(x - hf, site.yg, top + 1, x + hf, site.yg, top + 1, id("concrete"));
}
