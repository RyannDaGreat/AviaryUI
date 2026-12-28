/**
 * What stands in the harbour: stair streets and avenues, rows of townhouses with lit windows, evergreen parks, a stone quay with piers
 * and a ferry terminal, two ferries, and a tall observation tower with a disc on top. Palette: slate, teal and white plaster, grey stone,
 * evergreen, with warm window light as the one accent.
 */
import {ID} from "../blocks.js";
import {GEN_MIN_H as H, SEA} from "../constants.js"; // designed for the 2.1 world height (128)
import {hash3, rng, rand01} from "../noise.js";
import {drawFlagpole, pickFlag} from "../flags/blocks.js";
import {makeFrame, stairId, ladderId} from "../structures/kit.js";
import {drawTownhouse} from "../structures/townparts.js";
import {furnId} from "../furniture/place.js";
import {SHOP_KEYS} from "../trades.js";
import {yawToward, scatter, stampCells, buildPine, drawSignPost, FACE_STEP} from "./common.js";
import {toWorld, toLocal} from "./sites.js";
import {rotForBack, drawCabin, pad} from "./lmbuild.js";
import {QUAY_Y, SHORE_U, ROW0, ROWS, BLOCK_DEPTH, LOT_WIDTH, LOT_PERIOD, COLUMNS, CITY_HALF_W, cityAt, rowY, rowStart} from "./harbour.js";
import {PLANNERS, VIEWS} from "./plan.js";

/** Palettes of the houses. */
const WALLS = ["plaster_white", "plaster_gray", "plaster_blue", "plaster_teal", "plaster_green"];
const BASES = ["stone_brick", "chalk_brick", "rubble_brick"];
const ROOFS = ["slate_tile", "shingle_blue", "shingle_green", "slate_tile"];
const BEAMS = ["pine_log", "oak_log"];
/** Door kinds of the harbour townhouses: painted panel doors at home, glass and oak at the shop. */
const HARBOUR_DOOR = "door_panel_pine", HARBOUR_SHOP_DOOR = "door_glass_wood";
/** Share of lots that are parks, and of window panes that are lit. */
const PARK_SHARE = 0.17, LIT_SHARE = 0.8;
/** House: half width, depth, and the gap from the front of the lot. */
const HOUSE_HW = 4, HOUSE_DEPTH = 10, HOUSE_SETBACK = 1;
/** Pier half widths, lengths from the quay, and their w positions. The middle pier carries the ferry terminal. */
const PIERS = [{w: -90, half: 3, len: 56}, {w: -45, half: 3, len: 64}, {w: 0, half: 6, len: 80}, {w: 45, half: 3, len: 64}, {w: 90, half: 3, len: 56}];
/** Ferry routes: from the end of a pier out to sea: [pier w, offset, out to u]. Rate in blocks per second. */
const FERRY_ROUTES = [{w: 0, side: 12, out: -195}, {w: 45, side: 10, out: -190}];
const FERRY_RATE = 2.2;
/** Observation tower: the lot (row, column), shaft half width, height of the shaft and of the disc above the lot ground, the disc radius. */
const TOWER = {row: 5, col: 5, hw: 3, shaft: 50, discR: 10, deckR: 12};

/** Pure function. A number 0..1 from the site and a lot. */
const lotRoll = (site, i, j, salt) => rand01(hash3(site.id, i, j, salt));
/** Pure function. A rectangle [x0, z0, x1, z1] that bounds a local rectangle of the site. */
function worldRect(site, u0, w0, u1, w1) {
  const pts = [[u0, w0], [u0, w1], [u1, w0], [u1, w1]].map(([u, w]) => toWorld(site, u, w));
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}
/** Pure function. World facing index (0 n, 1 e, 2 s, 3 w) of the site's local +u (inland) direction. */
function inlandFacing(site) {
  const [x0, z0] = toWorld(site, 0, 0), [x1, z1] = toWorld(site, 1, 0);
  return FACE_STEP.findIndex(([dx, dz]) => dx === x1 - x0 && dz === z1 - z0);
}
/** Pure function. The frame rotation for a building whose front faces the sea. @example rotForBack(1, 0) // 3 */
const seaFacingRot = site => { const [dx, dz] = FACE_STEP[inlandFacing(site)]; return rotForBack(dx, dz); };

/** Command. A street lamp: a fence post with a lantern. */
function lamp(b, x, y, z) { if (!b.inside(x, z)) return; b.fill(x, y + 1, z, x, y + 4, z, ID.fence); b.set(x, y + 5, z, ID.lantern); }

/** Command. The ground of the city in this column: quay, paved avenues, stair streets with their steps. */
function drawGround(b, site) {
  const up = inlandFacing(site);
  for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) {
    const [u, w] = toLocal(site, x, z), aw = Math.abs(w);
    if (aw > CITY_HALF_W + 2) continue;
    const c = cityAt(u);
    if (c.kind === "sea") {
      if (u === SHORE_U - 1) b.fill(x, c.y, z, x, SEA, z, ID.stone_brick);
      continue;
    }
    if (c.kind === "crest") continue;
    const wi = Math.floor((w + CITY_HALF_W) / LOT_PERIOD), sw = w + CITY_HALF_W - wi * LOT_PERIOD, avenue = sw >= LOT_WIDTH;
    if (c.kind === "quay") { b.set(x, c.y, z, ID.stone_brick); continue; }
    if (c.kind === "stairs") { b.fill(x, c.y + 1, z, x, c.y + 6, z, 0, id => id !== 0); b.set(x, c.y, z, stairId("stone_brick", up)); continue; }
    if (avenue) b.set(x, c.y, z, ID.stone_brick);
    if (avenue && sw === LOT_WIDTH + 1 && (u - rowStart(c.row)) % 8 === 4) lamp(b, x, c.y, z);
  }
}

/** Command. A park lot: lawn, a gravel path, benches, lamps and a grove of tall evergreens. */
function drawParkLot(b, site, i, j, L) {
  const u0 = rowStart(i), w0 = -CITY_HALF_W + j * LOT_PERIOD, r = rng(hash3(site.id, i, j, 7003));
  for (let du = 0; du < BLOCK_DEPTH; du++) for (let dw = 0; dw < LOT_WIDTH; dw++) {
    const [x, z] = toWorld(site, u0 + du, w0 + dw);
    if (!b.inside(x, z)) continue;
    b.fill(x, L + 1, z, x, L + 25, z, 0, id => id !== 0);
    b.set(x, L, z, dw === LOT_WIDTH >> 1 || du === BLOCK_DEPTH >> 1 ? ID.gravel : ID.grass);
    if (b.get(x, L + 1, z) === 0 && r() < 0.18) b.set(x, L + 1, z, r() < 0.5 ? ID.fern : ID.tallgrass);
  }
  const trees = 10 + Math.floor(r() * 5);
  for (let k = 0; k < trees; k++) {
    const du = 2 + Math.floor(r() * (BLOCK_DEPTH - 4)), dw = 1 + Math.floor(r() * (LOT_WIDTH - 2)), height = 13 + Math.floor(r() * 12), seed = Math.floor(r() * 4294967296);
    if (du === BLOCK_DEPTH >> 1 || dw === LOT_WIDTH >> 1) continue;
    const [x, z] = toWorld(site, u0 + du, w0 + dw);
    stampCells(b, buildPine(height, rng(seed)), x, L + 1, z);
  }
  for (const [du, dw] of [[BLOCK_DEPTH >> 1, 3], [BLOCK_DEPTH >> 1, LOT_WIDTH - 4]]) { const [x, z] = toWorld(site, u0 + du, w0 + dw); lamp(b, x, L, z); }
}

/** Command. Two townhouses side by side, facing the sea, and a pine in the back yard. */
function drawHouseLot(b, site, i, j, L) {
  const u0 = rowStart(i), w0 = -CITY_HALF_W + j * LOT_PERIOD, r = rng(hash3(site.id, i, j, 7005)), rot = seaFacingRot(site);
  for (let k = 0; k < 2; k++) {
    const wc = w0 + 5 + k * 10, [x, z] = toWorld(site, u0 + HOUSE_SETBACK, wc), f = makeFrame(b, x, z, rot);
    const floors = 2 + Math.floor(r() * 3), wall = WALLS[Math.floor(r() * WALLS.length)], roof = floors >= 4 ? null : ROOFS[Math.floor(r() * ROOFS.length)];
    const spec = {L, hw: HOUSE_HW, d: HOUSE_DEPTH, floors, wall, base: BASES[Math.floor(r() * BASES.length)], beam: BEAMS[Math.floor(r() * 2)], roof,
      shop: i === 0 && k === 0 ? SHOP_KEYS[Math.floor(r() * SHOP_KEYS.length)] : null, door: HARBOUR_DOOR, shopDoor: HARBOUR_SHOP_DOOR, balcony: r() < 0.5, chimney: r() < 0.4, pane: r() < LIT_SHARE ? "window_lit" : "glass_blue"};
    f.fill(-HOUSE_HW - 1, L + 1, -3, HOUSE_HW + 1, L + 4 * floors + 6, HOUSE_DEPTH + 1, 0, id => id !== 0);
    drawTownhouse(f, spec);
  }
  const [px, pz] = toWorld(site, u0 + HOUSE_SETBACK + HOUSE_DEPTH + 4, w0 + 4 + Math.floor(r() * 12));
  stampCells(b, buildPine(6 + Math.floor(r() * 5), r), px, L + 1, pz);
}

/** A flagpole stands at the end of every pier, on its left edge: cells (the flag top included), and the salt of its flag pick. */
const PIER_POLE = 6, FLAG_SALT = 4411;

/** Command. One pier on piles with lamps and bollards, a flag and a fisher at the end, and the ferry that sails from it (its record sits in the column of the pier end). */
function drawPier(b, site, spec) {
  const {w, half, len} = spec, deck = QUAY_Y;
  for (let k = 0; k <= len; k++) {
    const u = SHORE_U - 1 - k;
    for (let dw = -half; dw <= half; dw++) {
      const [x, z] = toWorld(site, u, w + dw);
      if (!b.inside(x, z)) continue;
      b.set(x, deck, z, ID.pine_planks);
      if (k % 4 === 0 && Math.abs(dw) === half) b.fill(x, QUAY_Y - 8, z, x, deck - 1, z, ID.oak_log, id => id === 0 || id === ID.water_8 || id < 0 || id === ID.sand);
      if (k % 8 === 4 && Math.abs(dw) === half) lamp(b, x, deck, z);
      if (k % 8 === 0 && Math.abs(dw) === half && half < 6) b.set(x, deck + 1, z, ID.oak_log);
    }
  }
  const [px, pz] = toWorld(site, SHORE_U - len, w + half);
  if (b.inside(px, pz)) drawFlagpole((x, y, z, id) => b.set(x, y, z, id), ID, px, deck + 1, pz, PIER_POLE, pickFlag(hash3(FLAG_SALT, px, deck, pz)));
  const [fx, fz] = toWorld(site, SHORE_U - len, w);
  if (!b.inside(fx, fz)) return;
  b.spawn("gnome", fx + 0.5, deck + 1, fz + 0.5);
  const [tx, tz] = toWorld(site, SHORE_U - len, w + 1);
  if (half >= 1 && b.inside(tx, tz)) b.set(tx, deck + 1, tz, furnId("fish_tank", 0)); // the fisher's catch goes in the tank beside him (occupations/)
  const run = FERRY_ROUTES.find(r => r.w === w);
  if (run) {
    const a = toWorld(site, SHORE_U - len - 14, w + run.side), c = toWorld(site, run.out, w + run.side);
    b.prop("ferry", a[0] + 0.5, SEA + 1, a[1] + 0.5, {route: [a, c], rate: FERRY_RATE});
  }
}

/** Command. The ferry terminal: a long grey hall with a slate roof at the end of the middle pier, signs and benches. */
function drawTerminal(b, site) {
  const [x, z] = toWorld(site, SHORE_U - 8, 0), f = makeFrame(b, x, z, seaFacingRot(site)), L = QUAY_Y;
  drawCabin(f, L, {hw: 5, d: 20, wall: "plaster_gray", roof: "slate_tile", beam: "pine_log", wallH: 5, floor: "pine_planks"});
  const [sx, sz] = toWorld(site, SHORE_U - 5, -8);
  drawSignPost(b, sx, L + 1, sz, inlandFacing(site), "FERRY TERMINAL\nBOATS EVERY FEW MINUTES\nUMBRELLAS AT THE DESK", "sign", 7, 2.6);
  f.spawn("gnome", 0, L + 1, 6);
}

/** Command. The observation tower: a round shaft with a ladder, a disc with a lit window ring and a walkway, and an antenna spire. */
function drawTower(b, site) {
  const {row, col, hw, shaft, discR, deckR} = TOWER, L = rowY(row);
  const [x, z] = toWorld(site, rowStart(row) + BLOCK_DEPTH / 2, -CITY_HALF_W + col * LOT_PERIOD + LOT_WIDTH / 2);
  const f = makeFrame(b, x, z, 0), top = Math.min(H - 4, L + shaft + 20);
  pad(b, f, -hw - 6, -hw - 6, hw + 6, hw + 6, L, ID.stone_brick, 6);
  f.fill(-hw, L + 1, -hw, hw, L + shaft, hw, ID.plaster_white);
  f.fill(-hw + 1, L + 1, -hw + 1, hw - 1, L + shaft + 1, hw - 1, 0);
  f.mb("door_glass", 0, L + 1, hw, 2);
  f.fill(0, L + 1, -hw + 1, 0, L + shaft + 1, -hw + 1, ladderId(f.face(2)));
  for (let y = L + 6; y < L + shaft; y += 6) for (const [u, v] of [[hw, 0], [-hw, 0], [0, -hw]]) f.set(u, y, v, ID.window_lit);
  for (let y = L + 1; y < L + shaft; y += 12) for (const [u, v] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) f.set(u, y, v, ID.plaster_gray);
  const disc = (y, r, id, hollow) => { for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz++) for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) { const q = Math.hypot(dx, dz); if (q <= r && (!hollow || q > hollow)) f.set(dx, y, dz, id); } };
  // deck, ring wall with windows, roof
  const D = L + shaft + 2;
  disc(D, deckR, ID.slate_tile); disc(D - 1, discR - 2, ID.plaster_gray);
  f.set(0, D, -hw + 1, 0);
  for (let dz = -discR; dz <= discR; dz++) for (let dx = -discR; dx <= discR; dx++) {
    const q = Math.hypot(dx, dz);
    if (q > discR - 1.5 && q <= discR) { for (let y = D + 1; y <= D + 3; y++) f.set(dx, y, dz, y === D + 2 ? ID.window_lit : ID.plaster_gray); }
    else if (q <= discR - 1.5) f.fill(dx, D + 1, dz, dx, D + 4, dz, 0, id => id !== 0);
    if (q > deckR - 1 && q <= deckR) f.set(dx, D + 1, dz, ID.fence);
  }
  f.set(0, D + 1, discR, 0); f.set(0, D + 2, discR, 0);
  disc(D + 4, discR + 1, ID.slate_tile);
  f.fill(0, D + 1, 0, 0, D + 3, 0, ID.plaster_white);
  f.fill(0, D + 5, 0, 0, top, 0, ID.iron_plate);
  f.set(0, top + 1, 0, ID.lantern);
  drawSignPost(b, f.wx(0, hw + 3), L + 1, f.wz(0, hw + 3), 2, "OBSERVATION DECK\nCLIMB THE LADDER\nFERRIES AND HILLS BELOW", "plaque", 6.5, 2.6);
  f.spawn("gnome", 0, D + 1, 3);
}

/** Command. Forest on the free hills: tall evergreens, thinning toward the coast. */
function drawHills(b, gen, seed) {
  scatter(b, seed, 8931, 9, (x, z, r) => {
    const roll = r(), pick = r(), treeSeed = Math.floor(r() * 4294967296);
    if (x < b.x0 - 4 || x > b.x1 + 4 || z < b.z0 - 4 || z > b.z1 + 4) return;
    const p = gen.profile(x, z);
    if (!p.lm?.noTrees || p.lm.wild < 0.6 || roll > 0.2) return;
    const y = b.inside(x, z) ? b.groundAt(x, z) : gen.surfaceY(x, z);
    if (y <= SEA + 1) return;
    stampCells(b, buildPine(9 + Math.floor(pick * 12), rng(treeSeed)), x, y + 1, z);
  });
}

/** Query. The harbour plan: {parts}. */
export function planHarbour(gen, site) {
  const parts = [], seed = gen.seed;
  const full = [site.x - site.radius, site.z - site.radius, site.x + site.radius, site.z + site.radius];
  parts.push({rect: full, draw: b => drawHills(b, gen, seed)});
  parts.push({rect: worldRect(site, SHORE_U - 3, -CITY_HALF_W - 3, rowStart(ROWS) + 2, CITY_HALF_W + 3), draw: b => drawGround(b, site)});
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLUMNS; j++) {
    const park = lotRoll(site, i, j, 7001) < PARK_SHARE && !(i === TOWER.row && j === TOWER.col);
    const u0 = rowStart(i), w0 = -CITY_HALF_W + j * LOT_PERIOD, L = rowY(i);
    if (i === TOWER.row && j === TOWER.col) { parts.push({rect: worldRect(site, u0 - 6, w0 - 6, u0 + BLOCK_DEPTH + 6, w0 + LOT_WIDTH + 6), draw: b => drawTower(b, site)}); continue; }
    parts.push({rect: worldRect(site, u0 - 3, w0 - 2, u0 + BLOCK_DEPTH + 2, w0 + LOT_WIDTH + 2), draw: b => park ? drawParkLot(b, site, i, j, L) : drawHouseLot(b, site, i, j, L)});
  }
  for (const spec of PIERS) parts.push({rect: worldRect(site, SHORE_U - spec.len - 2, spec.w - spec.half - 2, SHORE_U + 1, spec.w + spec.half + 2), draw: b => drawPier(b, site, spec)});
  parts.push({rect: worldRect(site, SHORE_U - 32, -9, SHORE_U + 2, 9), draw: b => drawTerminal(b, site)});
  const [px, pz] = toWorld(site, ROW0 + 3, 0);
  parts.push({rect: [px, pz, px, pz], draw: b => b.prop("poi", px + 0.5, QUAY_Y + 1, pz + 0.5, {type: "wonder", name: site.name})});
  return {parts};
}

PLANNERS.harbour = planHarbour;
/** The end of the middle pier, looking inland up the hill at the tower. */
VIEWS.harbour = (gen, site) => {
  const [x, z] = toWorld(site, SHORE_U - 40, 0), [dx, dz] = FACE_STEP[inlandFacing(site)];
  return {x: x + 0.5, y: QUAY_Y + 1, z: z + 0.5, yaw: yawToward(dx, dz), pitch: 0.15, exact: true};
};
