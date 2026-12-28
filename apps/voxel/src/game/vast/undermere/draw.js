/**
 * Undermere at full scale: drawing one column (or one deep slab) of a site. The cavern is carved cell by cell from the plan's pure profile
 * functions; houses, wells, lamps, halls, the island, the story parts and the way in are parts with rectangles, each drawn only where it meets
 * the writer.
 */
import {ID, blocks} from "../../blocks.js";
import {makeNoise} from "../../noise.js";
import {makeFrame, turnFacing} from "../../structures/kit.js";
import {furnKey} from "../../furniture/blockdefs.js";
import {d8, boxesTouch} from "../kit.js";
import {
  FLOOR, ISLAND, LAKE, QUAY, TERRACES, CAVERN, FOUNDATION, SPINDLE, SPINDLE_LAMP_STEP, CAUSEWAY_HALF, HOUSE_HALF, HOUSE_DEPTH,
  BALCONY_HALF, BALCONY_DEPTH, BALCONY_RISE, NEWEL_AT, BALCONY_FRONT, TERRACE_RISE, WOBBLE, HEAP, HEART_DOWN, SEAL_V,
  groundTop, avenueTop, bedTop, roofY, avenueAt, terraceStart, layoutOf, crystalAt, glowAt, roll,
} from "./plan.js";
import {drawHall} from "./halls.js";
import {drawIsland} from "./island.js";
import {drawHeap, drawPier, drawBoat, drawGate, drawTally, drawCourt, drawMemorial, drawPlot} from "./quarters.js";
import {drawTower} from "./tower.js";

/**
 * Query. Whether a block id is a cell the rock shell may replace: air, or a liquid (a cave of the deep layers over the city can hold water, and the shell must close it too,
 * or the water stands against the roof and the crystal under it hangs from water).
 *
 * @param {number} id - block id
 * @returns {boolean}
 */
const isOpenCell = id => id === 0 || !!blocks[id].liquid;

/** Wall and roof noise scales (blocks). */
const WALL_SCALE = 40, ROOF_SCALE = 30;
/** Blocks of rock the Spindle reaches into the roof. */
const SPINDLE_ROOT = 4;
/** Rock over the cavern roof: any cave of the deep layers that runs over the city is closed off this far up, so no crystal hangs under a hole. */
const ROOF_SHELL = 6;
/** Rock round the cavern wall: the same, this far out from the wall. */
const WALL_SHELL = 6;
/** House: wall height over the floor, the doorway (two wide, three tall: rule 4), and how much each point of damage takes away. */
const HOUSE_WALL = 5, DOOR_TALL = 3, ROOF_LOSS = 0.15, WALL_LOSS = 0.12, RUBBLE_SHARE = 0.06;
/** Hearth Quarter homes: the share with a child's toy left on the floor, and the share whose chair was pushed back from the table. */
const TOY_SHARE = 0.3, PUSHED_SHARE = 0.5;
/** The long stair: cells round the newel, one block down per step, a lamp in the newel every LAMP_EVERY blocks; walls seal the shaft. */
const STAIR_RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]], LAMP_EVERY = 6;
/** Gatehouse: half size, wall height, roof over the floor; its path runs out from the door to GATE_FRONT blocks from the newel (Places stands you there). */
const GATE_HALF = 3, GATE_WALL = 4;
export const GATE_FRONT = 7;
/** The lowest row a surface footing fills (y 0 is bedrock): caves under the gatehouse are plugged so it never stands over a hole. */
const FOOTING_FLOOR = 1;
/** Wickfolk stair on the wall: its run along the wall (local v), the steps the rock fall took (first, last), and where it starts (local u). */
const WALL_STAIR_V = [8, 9], GAP = [9, 17], WALL_STAIR_U = -7;
/** How far under the rim path a fallen step's footing may reach for stone. */
const RUBBLE_FOOT = 4;
/** Tunnel from the balcony to the newel: half width, height; the seal's niche is SEAL_HALF wide either side, SEAL_RUN long on the city side. */
const TUNNEL_HALF = 1, TUNNEL_TALL = 4, SEAL_HALF = 3, SEAL_RUN = 3;
/** Wild glowcaps on the terraces, the quay and the rim path: the share of ground cells with one (since the people left, the Fen's caps have spread down the city; their glow is the light you first see it by). */
const WILD_CAP_SHARE = 1 / 60;
/** The Haulers' gantry at the quay: tower height and how far its arm reaches over the water. */
const GANTRY_TALL = 14, GANTRY_ARM = 10, GANTRY_SPREAD = 6;

/** Query (memoized per seed). The noise fields of the city. */
const noiseFor = (() => { const memo = new Map(); return seed => { if (!memo.has(seed)) memo.set(seed, {wall: makeNoise(seed, "vast_um_wall"), roof: makeNoise(seed, "vast_um_roof")}); return memo.get(seed); }; })();
/** Query (memoized per site object). The site's layout (plan.js). */
const layouts = new WeakMap();
export const layoutFor = site => { if (!layouts.has(site)) layouts.set(site, layoutOf(site)); return layouts.get(site); };

/** Query. The wobbly wall radius (octagon) at a cell. */
export const wallAt = (site, x, z) => CAVERN + WOBBLE.wall * noiseFor(site.seed).wall.n2(x / WALL_SCALE, z / WALL_SCALE);
/** Query. How much higher the roof is over the Fallen Quarter's heap (the scar the fall left), 0 elsewhere. */
export const scarAt = (site, x, z) => { const L = layoutFor(site), t = Math.hypot(x - L.heap.x, z - L.heap.z) / L.heap.r; return t < 1 ? Math.round(HEAP.scar * (1 - t * t)) : 0; };
/** Query. The highest open cell of the roof at a cell. */
export const roofAt = (site, x, z) => roofY(d8(x - site.x, z - site.z)) + Math.round(WOBBLE.roof * noiseFor(site.seed).roof.n2(x / ROOF_SCALE, z / ROOF_SCALE)) + scarAt(site, x, z);

/**
 * Query. What the ground of a cell is: its top y and the paving block, or the lake (top = bed), the island, the Spindle.
 *
 * @param {object} site @param {number} x @param {number} z
 * @returns {{kind: string, top: number, pave: number, d: number, avenue: number}} kind: "spindle", "island", "lake", "deck" (causeway), "street" (avenue), "terrace", "quay", "rim"
 */
export function cellGround(site, x, z) {
  const dx = x - site.x, dz = z - site.z, d = d8(dx, dz);
  if (d <= SPINDLE) return {kind: "spindle", top: FLOOR, pave: ID.pillar, d, avenue: -1};
  if (d <= ISLAND) return {kind: "island", top: FLOOR, pave: ID.polished, d, avenue: -1};
  const c = Math.cos(site.theta0), s = Math.sin(site.theta0), along = Math.abs(dx * c + dz * s), across = Math.abs(-dx * s + dz * c);
  if (d < LAKE) {
    if (across <= CAUSEWAY_HALF && along >= ISLAND - 1 && along <= LAKE + 1) return {kind: "deck", top: FLOOR, pave: ID.polished, d, avenue: -1};
    return {kind: "lake", top: bedTop(d), pave: glowAt(site.seed, x, z) ? ID.moonlamp : ID.gravel, d, avenue: -1};
  }
  const avenue = avenueAt(dx, dz, site.theta0);
  if (avenue >= 0) return {kind: "street", top: avenueTop(d), pave: ID.polished, d, avenue};
  if (d < QUAY) return {kind: "quay", top: FLOOR, pave: ID.polished, d, avenue: -1};
  return {kind: d < terraceStart(TERRACES + 1) ? "terrace" : "rim", top: groundTop(d), pave: ID.slate_tile, d, avenue: -1};
}

/**
 * Command. Draws every part of a site that falls in the writer.
 *
 * @param {object} site - plan.js pickSite
 * @param {object} w - kit.js columnWriter
 */
export function drawUndermere(site, w) {
  carve(site, w);
  const L = layoutFor(site), rect = [w.x0, w.z0, w.x1, w.z1];
  for (const h of L.houses) if (boxesTouch(h.rect, rect)) (h.plot ? drawPlot : drawHouse)(w, h);
  if (boxesTouch(L.heap.rect, rect)) drawHeap(site, w, L.heap, cellGround);
  for (const well of L.wells) if (boxesTouch(well.rect, rect)) drawWell(w, well);
  for (const lamp of L.lamps) if (w.inside(lamp.x, lamp.z)) drawLamp(w, lamp);
  for (const h of L.halls) if (boxesTouch(h.rect, rect)) drawHall(w, h);
  for (const p of L.piers) if (boxesTouch(p.rect, rect)) drawPier(w, p);
  for (const b of L.boats) drawBoat(w, b);
  if (boxesTouch(L.gate.rect, rect)) drawGate(w, L.gate);
  if (boxesTouch(L.tally.rect, rect)) drawTally(w, L.tally);
  if (boxesTouch(L.court.rect, rect)) drawCourt(w, L.court);
  if (boxesTouch(L.memorial.rect, rect)) drawMemorial(w, L.memorial);
  if (boxesTouch(L.tower.rect, rect)) drawTower(site, w, L.tower);
  if (boxesTouch(L.moot.rect, rect)) drawIsland(site, w);
  if (boxesTouch(L.gantry.rect, rect)) drawGantry(w, L.gantry);
  if (boxesTouch(L.balcony.rect, rect)) drawWayIn(site, w, L.balcony);
  for (const t of L.letters) if (w.inside(t.x, t.z)) w.set(t.x, t.y, t.z, t.stand ? ID.um_letter_stand : ID.um_letter);
}

/** Command. Carves the cavern, lays the ground, the lake, the causeways, the Spindle, the terrace faces and parapets, and the ceiling crystals. */
function carve(site, w) {
  const base = FLOOR - FOUNDATION;
  for (let z = w.z0; z <= w.z1; z++) for (let x = w.x0; x <= w.x1; x++) {
    const dx = x - site.x, dz = z - site.z, d = d8(dx, dz), wall = wallAt(site, x, z);
    if (d > wall) { // the cavern wall: any cave of the deep layers that comes near is closed off, so the cavern is one room with a rock edge
      if (d <= wall + WALL_SHELL) w.fill(x, base, z, x, roofAt(site, x, z) + ROOF_SHELL, z, ID.deepstone, isOpenCell);
      continue;
    }
    const g = cellGround(site, x, z), roof = roofAt(site, x, z);
    if (g.kind === "spindle") { drawSpindleCell(w, x, z, dx, dz, g.d, roof); continue; }
    w.run(x, base, g.top - 1, z, ID.deepstone);
    w.set(x, g.top, z, g.pave);
    w.run(x, g.top + 1, roof, z, 0);
    if (g.kind === "lake") w.run(x, g.top + 1, FLOOR - 1, z, ID.water_8);
    if ((g.kind === "terrace" || g.kind === "rim" || g.kind === "quay") && roll(site.seed, x, 4, z, 13) < WILD_CAP_SHARE) w.set(x, g.top + 1, z, ID.glowcap); // the Fen's caps spread over the empty city
    if (g.kind === "terrace" || g.kind === "rim") terraceEdge(w, x, z, g);
    w.fill(x, roof + 1, z, x, roof + ROOF_SHELL, z, ID.deepstone, isOpenCell);
    if (scarAt(site, x, z) > 0) { w.set(x, roof, z, ID.rubble); continue; } // the scar of the fall: raw broken rock, no crystals
    const crystal = crystalAt(site, x, z, () => roof);
    if (crystal) w.set(x, roof, z, crystal.dim ? ID.um_crystal_dim : ID.um_crystal_dark);
  }
}

/** Command. A cell of the Spindle: carved column from under the Heart into the roof, with dark crystal slots on its faces over the Moot Hall. */
function drawSpindleCell(w, x, z, dx, dz, d, roof) {
  w.run(x, FLOOR - HEART_DOWN - FOUNDATION, roof + SPINDLE_ROOT, z, ID.pillar);
  const face = d > SPINDLE - 1 && (Math.abs(dx) < 1 || Math.abs(dz) < 1 || Math.abs(Math.abs(dx) - Math.abs(dz)) < 1);
  if (face) for (let y = FLOOR + SPINDLE_LAMP_STEP; y < roof; y += SPINDLE_LAMP_STEP) w.set(x, y, z, ID.um_crystal_dark);
}

/** Command. The face of a terrace wall (deep brick under the inner edge of a terrace) and a low parapet on top of it. */
function terraceEdge(w, x, z, g) {
  const k = Math.min(TERRACES, 1 + Math.floor((g.d - QUAY) / (terraceStart(2) - terraceStart(1))));
  if (g.kind !== "terrace" || g.d - terraceStart(k) >= 1) return;
  w.run(x, g.top - TERRACE_RISE + 1, g.top - 1, z, ID.deep_brick);
  w.set(x, g.top + 1, z, ID.wall_deep_brick);
}

/**
 * Command. A house of the city: deep brick walls, a stepped slate roof, a doorway toward the lake with the creed over it (flame, and the sky
 * shut), damaged as its district's order says, and the inside its district gives it (plan.js DISTRICTS homes).
 */
function drawHouse(w, h) {
  const f = makeFrame(w, h.x, h.z, h.rot), L = h.L, H = HOUSE_HALF, D = HOUSE_DEPTH, r = (a, b, s) => roll(h.seed, a, b, s, 7);
  const roofless = r(0, 0, 0) < h.damage * ROOF_LOSS;
  const opening = (u, v) => (v === 0 && (u === -1 || u === 0)) || (Math.abs(u) === H && v === D / 2); // the door and the two windows
  for (let v = 0; v <= D; v++) for (let u = -H; u <= H; u++) {
    const edge = Math.abs(u) === H || v === 0 || v === D;
    f.fill(u, L + 1, v, u, L + HOUSE_WALL + 2, v, 0);
    f.set(u, L, v, ID.polished);
    if (edge) {
      let top = r(u, v, 1) < h.damage * WALL_LOSS ? L + 1 + Math.floor(r(u, v, 2) * (HOUSE_WALL - 1)) : L + HOUSE_WALL;
      if (opening(u, v) && (roofless || top < L + HOUSE_WALL)) top = Math.min(top, L + 2); // with no roof or full wall to hold it, the wall over an opening has fallen
      f.fill(u, L + 1, v, u, top, v, ID.deep_brick);
    } else if (h.damage && r(u, v, 3) < h.damage * RUBBLE_SHARE) f.set(u, L + 1, v, ID.rubble);
    if (!roofless) {
      f.set(u, L + HOUSE_WALL + 1, v, ID.slate_tile);
      if (Math.abs(u) < H && v > 0 && v < D) f.set(u, L + HOUSE_WALL + 2, v, ID.slate_tile_slab);
    }
  }
  for (const u of [-1, 0]) f.fill(u, L + 1, 0, u, L + DOOR_TALL, 0, 0);
  if (f.get(-1, L + DOOR_TALL + 1, 0) === ID.deep_brick) { f.set(-1, L + DOOR_TALL + 1, 0, ID.um_word_flame); f.set(0, L + DOOR_TALL + 1, 0, ID.um_word_shut); }
  for (const u of [-H, H]) f.set(u, L + 3, D / 2, h.lived ? ID.window_lit : 0);
  if (h.damage >= 3) return;
  ({supper: supperInside, books: booksInside, haulers: haulersInside})[h.homes]?.(f, h, r);
  if (h.homes !== "supper") { f.set(-H + 1, L + 1, D - 1, ID.cot); f.set(H - 1, L + 1, D - 1, ID.crate); }
}

/** Command. A piece of furniture at local (u, y, v) facing local facing `lf` (0 n, 1 e, 2 s, 3 w). */
function furn(f, key, u, y, v, lf) { f.set(u, y, v, ID[furnKey(key, turnFacing(lf, f.rot))]); }

/**
 * Command. A home of the Hearth Quarter, left at supper: a table of three with bowls on it, chairs (one pushed back), a candle, a bed, an empty
 * coat rack (the coats went up the stair), and sometimes a child's toy on the floor. The lit house keeps its lamp; its middle place holds
 * Sefa's note (plan.js letters).
 */
function supperInside(f, h, r) {
  const L = h.L, top = L + 2;
  for (const u of [-1, 0, 1]) f.set(u, L + 1, 3, ID.table_dining_oak);
  f.set(-1, top, 3, ID.um_supper); f.set(0, top, 3, h.lived ? ID.lantern : ID.candle_holder);
  if (!h.lived) f.set(1, top, 3, ID.um_supper);
  furn(f, "chair_oak", -1, L + 1, 2, 2); furn(f, "chair_oak", 1, L + 1, 4, 0);
  if (r(1, 1, 4) < PUSHED_SHARE) furn(f, "chair_oak", 0, L + 1, 1, 0); else furn(f, "chair_oak", 0, L + 1, 2, 2); // pushed back toward the door: someone got up fast
  f.set(-HOUSE_HALF + 1, L + 1, HOUSE_DEPTH - 1, ID.cot); f.set(HOUSE_HALF - 1, L + 1, HOUSE_DEPTH - 1, ID.coat_rack);
  if (r(2, 2, 5) < TOY_SHARE) f.set(HOUSE_HALF - 1, L + 1, 1, ID.toy_bear);
}

/** Command. A home of the Stacks or the Inkworks: a shelf of books and a desk. */
function booksInside(f, h) { f.set(-HOUSE_HALF + 1, h.L + 1, 2, ID.bookshelf); furn(f, "desk_oak", 1, h.L + 1, 2, 2); }

/** Command. A home of the Harbor: coils of rope and a barrel by the door. */
function haulersInside(f, h) { f.set(-HOUSE_HALF + 1, h.L + 1, 1, ID.barrel); f.set(HOUSE_HALF - 1, h.L + 1, 1, ID.rope); f.set(HOUSE_HALF - 1, h.L + 1, 2, ID.rope); }

/** Command. A wick well: a polished plaza, four brass posts (lamps on top: plan.js lists them) and the cold brass bowl in the middle. */
function drawWell(w, well) {
  const {x, z, L} = well;
  w.fill(x - 2, L + 1, z - 2, x + 2, L + 4, z + 2, 0);
  w.fill(x - 2, L, z - 2, x + 2, L, z + 2, ID.polished);
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) w.fill(x + dx, L + 1, z + dz, x + dx, L + 2, z + dz, ID.brass_plate);
  w.set(x, L + 1, z, ID.um_well_dark);
}

/** Command. A street lamp: a two-block deep brick post (unless something else holds it) and the dark lamp head. */
function drawLamp(w, lamp) {
  if (w.get(lamp.x, lamp.y - 3, lamp.z) !== ID.brass_plate && w.get(lamp.x, lamp.y - 1, lamp.z) !== ID.brass_plate) w.run(lamp.x, lamp.y - 2, lamp.y - 1, lamp.z, ID.wall_deep_brick);
  w.set(lamp.x, lamp.y, lamp.z, ID.um_lamp_dark);
}

/** Command. The Haulers' gantry at the Harbor's quay: two oak towers, a beam, an arm over the water with a chain, and crates. */
function drawGantry(w, g) {
  const f = makeFrame(w, g.x, g.z, g.rot), y0 = FLOOR + 1, top = FLOOR + GANTRY_TALL;
  for (const u of [-GANTRY_SPREAD, GANTRY_SPREAD]) f.fill(u, y0, 0, u, top, 0, ID.oak_log);
  f.fill(-GANTRY_SPREAD, top + 1, 0, GANTRY_SPREAD, top + 1, 0, ID.oak_planks);
  f.fill(0, top + 1, -GANTRY_ARM, 0, top + 1, 0, ID.oak_planks);
  f.fill(0, y0 + 2, -GANTRY_ARM + 1, 0, top, -GANTRY_ARM + 1, ID.chain);
  for (const [u, v] of [[-4, 1], [-3, 1], [-4, 2], [4, 1], [3, 2]]) f.set(u, y0, v, ID.crate);
  f.set(-4, y0 + 1, 1, ID.crate);
}

/**
 * Command. The way in: a gatehouse on the surface, the long spiral stair in a sealed shaft, the seal at its foot (taken apart from below, its
 * bricks stacked on the city side), a tunnel to a balcony high in the cavern wall, the winch with its weight plate, a guard alcove with the
 * weights, and the Wickfolk stair down the wall with the steps the rock fall took.
 * Local frame: origin at the balcony's front middle, v runs out into the wall (the entrance axis is a world axis, so v is exactly radial).
 */
function drawWayIn(site, w, b) {
  const f = makeFrame(w, b.x, b.z, b.rot), Y = b.y, newelV = NEWEL_AT - BALCONY_FRONT, S = site.surface;
  // balcony floor, corbel and parapet
  for (let v = 0; v <= BALCONY_DEPTH; v++) for (let u = -BALCONY_HALF; u <= BALCONY_HALF; u++) {
    f.fill(u, Y + 1, v, u, Y + 6, v, 0);
    f.set(u, Y, v, ID.polished);
    f.fill(u, Y - Math.min(3, v + 1), v, u, Y - 1, v, ID.deep_brick);
  }
  for (let u = -BALCONY_HALF; u <= BALCONY_HALF; u++) if (u !== 4) f.set(u, Y + 1, 0, ID.wall_deep_brick);
  for (const u of [-BALCONY_HALF, BALCONY_HALF]) f.set(u, Y + 2, 0, ID.lantern); // Wenna left two lamps burning here for whoever came down after
  // the winch: posts, a beam and an arm over the drop, the slack chain, the winch drum and the plate a weight must stand on
  for (const u of [3, 5]) f.fill(u, Y + 1, 1, u, Y + 4, 1, ID.oak_log);
  f.fill(3, Y + 5, 1, 5, Y + 5, 1, ID.oak_planks);
  f.fill(4, Y + 5, -2, 4, Y + 5, 0, ID.oak_planks);
  f.fill(4, Y + 2, -2, 4, Y + 4, -2, ID.chain);
  f.set(4, Y + 1, 2, ID.um_winch);
  f.set(2, Y, 2, ID.um_weight_plate);
  f.set(6, RIM_TOP + 1, 4, ID.um_winch); // the winch's foot on the rim path below (runtime.js sets riders down beside it)
  // the tunnel to the stair, the seal's niche, and the guard alcove
  for (let v = BALCONY_DEPTH - 4; v < newelV - 1; v++) for (let u = -SEAL_HALF - 1; u <= SEAL_HALF + 1; u++) {
    const niche = v >= SEAL_V - SEAL_RUN && v < SEAL_V, half = niche ? SEAL_HALF : TUNNEL_HALF;
    if (Math.abs(u) > half + 1) continue;
    f.fill(u, Y, v, u, Y + TUNNEL_TALL + 1, v, ID.deep_brick);
    if (Math.abs(u) <= half) { f.fill(u, Y + 1, v, u, Y + TUNNEL_TALL, v, 0); f.set(u, Y, v, ID.polished); }
  }
  drawSeal(f, Y);
  for (let v = 14; v <= 18; v++) for (let u = 2; u <= 6; u++) { f.fill(u, Y, v, u, Y + 5, v, ID.deep_brick); if (u < 6 && v > 14 && v < 18) { f.fill(u, Y + 1, v, u, Y + 4, v, 0); f.set(u, Y, v, ID.polished); } }
  f.fill(2, Y + 1, 16, 2, Y + 3, 16, 0); // the alcove's door off the tunnel
  for (const [u, v] of [[4, 15], [5, 15], [5, 16]]) f.set(u, Y + 1, v, ID.um_weight);
  f.set(5, Y + 1, 17, ID.crate); f.set(3, Y + 1, 17, ID.lantern); // a lit lamp in a dead corridor; the guard's notice beside it (plan.js letters)
  drawLongStair(f, newelV, Y, S);
  drawGatehouse(f, newelV, S);
  drawWallStair(f, Y);
}

/**
 * Command. The seal at the foot of the long stair: a frame of pillar stone round the tunnel with the creed cut over it, and the bricks that
 * stopped it stacked neatly in the niche on the city side, as you would stack them if you took a wall apart from below.
 */
function drawSeal(f, Y) {
  for (let u = -TUNNEL_HALF - 1; u <= TUNNEL_HALF + 1; u++) f.set(u, Y + TUNNEL_TALL + 1, SEAL_V, ID.pillar);
  for (const u of [-TUNNEL_HALF - 1, TUNNEL_HALF + 1]) f.fill(u, Y + 1, SEAL_V, u, Y + TUNNEL_TALL, SEAL_V, ID.pillar);
  f.set(-1, Y + TUNNEL_TALL, SEAL_V, ID.um_word_flame); f.set(1, Y + TUNNEL_TALL, SEAL_V, ID.um_word_shut);
  for (const s of [-1, 1]) for (let v = SEAL_V - SEAL_RUN; v < SEAL_V; v++) {
    f.fill(s * SEAL_HALF, Y + 1, v, s * SEAL_HALF, Y + 2 + (v % 2), v, ID.deep_brick);
    f.set(s * (SEAL_HALF - 1), Y + 1, v, ID.deep_brick_slab);
  }
}

/** Command. The long stair: one step down per cell round the newel, from the gatehouse floor to the tunnel; the shaft is walled in deep brick. */
function drawLongStair(f, nv, Y, S) {
  for (let v = nv - 2; v <= nv + 2; v++) for (let u = -2; u <= 2; u++) {
    const ring = Math.max(Math.abs(u), Math.abs(v - nv));
    if (ring === 2) { if (!(v === nv - 2 && Math.abs(u) <= TUNNEL_HALF)) f.fill(u, Y, v, u, S - 2, v, ID.deep_brick); else f.fill(u, Y + TUNNEL_TALL + 1, v, u, S - 2, v, ID.deep_brick); continue; }
    f.fill(u, Y + 1, v, u, S, v, ring === 0 ? ID.pillar : 0);
    f.set(u, Y, v, ID.polished);
  }
  f.fill(0, Y, nv, 0, S, nv, ID.pillar);
  for (let y = S - LAMP_EVERY / 2; y > Y; y -= LAMP_EVERY) f.set(0, y, nv, ID.lumen);
  for (let i = 1; i < S - Y; i++) { const [du, dv] = STAIR_RING[i % STAIR_RING.length]; f.set(du, S - i, nv + dv, ID.polished); }
}

/** Command. The gatehouse round the newel on the surface: a polished floor with the stair hole, deep brick walls, a slate roof, a door toward the city and a path out from it, all on a footing that fills any cave below. */
function drawGatehouse(f, nv, S) {
  const H = GATE_HALF;
  for (let v = nv - H - 1; v <= nv + H + 1; v++) for (let u = -H - 1; u <= H + 1; u++) {
    const ring = Math.max(Math.abs(u), Math.abs(v - nv));
    f.fill(u, S + 1, v, u, S + GATE_WALL + 3, v, 0);
    if (ring <= H) f.set(u, S, v, ring <= 1 ? (ring === 0 ? ID.pillar : 0) : ID.polished);
    if (ring > 2) f.fill(u, FOOTING_FLOOR, v, u, S - 1, v, ID.deep_brick, id => id === 0); // footing under the floor, never in the stair shaft
    if (ring === H) f.fill(u, S + 1, v, u, S + GATE_WALL, v, ID.deep_brick);
    if (ring <= H + 1) f.set(u, S + GATE_WALL + 1, v, ID.slate_tile);
  }
  for (const u of [-1, 0, 1]) {
    f.fill(u, S + 1, nv - H, u, S + 3, nv - H, 0);
    for (let v = nv - GATE_FRONT; v < nv - H - 1; v++) { f.fill(u, FOOTING_FLOOR, v, u, S - 1, v, ID.deep_brick, id => id === 0); f.set(u, S, v, ID.polished); f.fill(u, S + 1, v, u, S + 3, v, 0); }
  }
  f.set(-1, S + 4, nv - H, ID.um_word_up); f.set(1, S + 4, nv - H, ID.um_word_sky); // over the door, cut by those who came out: up, and the sky (open)
  for (const [u, dv] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) f.set(u, S + 1, nv + dv, ID.lantern);
}

/** Command. The Wickfolk stair down the wall from the balcony to the rim path, with a gap where the rock fall took the steps (rubble below it). */
function drawWallStair(f, Y) {
  const steps = BALCONY_RISE_STEPS;
  for (let i = 0; i <= steps; i++) {
    const u = WALL_STAIR_U - i, y = Y - i;
    for (const v of WALL_STAIR_V) {
      f.fill(u, y + 1, v, u, y + 4, v, 0);
      if (i >= GAP[0] && i <= GAP[1]) continue;
      f.set(u, y, v, ID.polished);
      f.fill(u, y - (Y - RIM_TOP) + i, v, u, y - 1, v, ID.deep_brick, id => id === 0); // a solid stair down to the rim path: nothing hangs in the air
    }
  }
  for (const [du, v] of [[0, 8], [1, 9], [-1, 9], [2, 8]]) {
    const u = WALL_STAIR_U - (GAP[0] + GAP[1]) / 2 + du;
    f.set(u, Y - steps + 1, v, ID.rubble);
    f.fill(u, RIM_TOP - RUBBLE_FOOT, v, u, Y - steps, v, ID.deep_brick, id => id === 0); // where the wall wobbles out, the rubble still lies on stone
  }
  for (let u = WALL_STAIR_U + 1; u < -BALCONY_HALF + 1; u++) for (const v of WALL_STAIR_V) { f.set(u, Y, v, ID.polished); f.fill(u, Y + 1, v, u, Y + 4, v, 0); }
}

/** The rim path's top y, and the steps of the Wickfolk stair from the balcony down to it. */
const RIM_TOP = groundTop(CAVERN), BALCONY_RISE_STEPS = BALCONY_RISE - (RIM_TOP - FLOOR);
