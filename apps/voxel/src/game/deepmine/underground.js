/**
 * The workings of the Deep Mine under the ground: every level's hall, drift, passing loop, siding, stope and connector, the slope, the ventilation shaft, drawn in one pass per
 * column (all the rock linings first, then all the air, then the rails and the dressing), so no tunnel's lining closes another one's air. A pure function of the plan's kit.
 *
 * The lining is two blocks of the theme's rock round every box of air (a gap in the natural rock, a cave or a lake, is closed by it). Timber frames stand in the lining, ore studs it.
 */
import {blocks} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {B, writer, solid} from "../mineshaft/draw.js";
import {oreBin, BIN} from "../rails/haul.js";
import {
  HALL_AIR, DRIFT_AIR, floorOf, LINE_Z, HALL, LOOP, SIDING, STOPE, SLOPE, VENT, connected, driftEnd, slopeLine, run, BIN_X,
} from "./layout.js";
import {themeOf} from "./themes.js";
import {paintStope} from "./stopes.js";

/** Blocks of lining round the air of a box. */
const LINING = 2;
/** Air height of a stope room. The room keeps two blocks of lining over its air, and the room of the level below two more: a lake or a pit of one block (at the floor) cannot break through. */
const ROOM_AIR = 4;
/** Cells of the main drift's lining and the crosscuts that get timber frames, and the spacing of the frames. */
const FRAME_STEP = 4;
/** Hash salts: ore studs and the face's vein. */
const SALT = {stud: 9711, vein: 9714};
/** Share of the wall cells that glow on levels whose rock glows (themes.js `glow`), and the share of the ore studs that are the level's second ore. */
const GLOW_SHARE = 0.06, SECOND_ORE = 0.3;
/** Blocks deep the siding's vein is (it ends next to the stope room, which the full vein would cut into). */
const SIDING_VEIN = 2;
/** The vein at a face: blocks deep, half the width across, rows high. */
const VEIN = {depth: 3, half: 2, high: 4};
/** The part of a vein that is always ore: half the width across (2 * half + 1 blocks) and rows high, in the first block behind the buffer. */
const SURE = {half: 1, high: 2};
/** The ventilation shaft's casing: half width (the shaft is square), its lining block. */
const VENT_HALF = 1;

/** Pure function. Whether a block is an ore (the lining pass never replaces one: a vein in the rock stays). */
export const isOre = id => id > 0 && blocks[id].key.endsWith("_ore");

/**
 * Pure function. A box of air: x and z ranges (offsets, inclusive), the floor y (the floor block's y; the air starts above it), the air height, and the theme (level number, 0 for
 * the slope), with the margin of lining on each side when it is not the default.
 *
 * @example box(-3, -4, -12, 4, 40, 5, 1).h // 5
 */
export const box = (x0, z0, x1, z1, y0, h, level, m = {}) => ({x0, z0, x1, z1, y0, h, level, m: {w: LINING, e: LINING, n: LINING, s: LINING, u: LINING, ...m}});

/**
 * Pure function. Every box of air of the site: the halls, drifts, loops, crosscuts, stopes, connectors, the slope's cells, the ventilation shaft.
 *
 * @param {number} S - ground level @param {number} N - levels
 * @returns {object[]} boxes (see `box`)
 * @example boxes(60, 4).filter(b => b.level === 1).length // 8
 */
export function boxes(S, N) {
  const out = [], {xa, xb, depth} = LOOP, vent = VENT, fv = floorOf(S, N);
  for (let i = 1; i <= N; i++) {
    const F = floorOf(S, i);
    out.push(box(HALL.x0, -HALL.half, HALL.x1, HALL.half, F, HALL_AIR, i, {e: 0})); // the cage's shaft takes the east side
    out.push(box(driftEnd(i) - 1, -1, HALL.x0 - 1, 1, F, DRIFT_AIR, i)); // the main drift, one cell past its last rail for the buffer
    out.push(box(xb - 1, -1, xa + 1, depth + 1, F, DRIFT_AIR, i)); // the loop's chamber
    out.push(box(SIDING.x - 1, -SIDING.length - 1, SIDING.x + 1, -2, F, DRIFT_AIR, i)); // the siding's spur
    out.push(box(STOPE.x - 1, -STOPE.crosscut, STOPE.x + 1, -2, F, DRIFT_AIR, i)); // the crosscut to the stope
    const r = STOPE.room;
    out.push(box(r.x0, r.z0, r.x1, r.z1, F, ROOM_AIR, i)); // the stope
    out.push(box(vent.x - VENT_HALF, vent.z + 1, vent.x + VENT_HALF, -HALL.half, F, DRIFT_AIR, i)); // the ventilation crosscut from the hall's north wall
    if (connected(i)) { const x = SLOPE.tee[i - 1]; out.push(box(x - 1, 2, x + 1, SLOPE.z - 2, F, DRIFT_AIR, i)); }
  }
  out.push(box(vent.x - VENT_HALF, vent.z - VENT_HALF, vent.x + VENT_HALF, vent.z + VENT_HALF, fv, S - fv + 1, N, {u: 0})); // the ventilation shaft, from the lowest floor to the surface
  const slope = slopeLine(S), {z} = SLOPE;
  slope.path.forEach(([x, zz], i) => { // the tunnel is the cells of the slope's row east of the portal: the lining is open at the portal's end and closed at the foot's
    if (zz !== z || x <= SLOPE.portal) return;
    out.push(box(x, z - 1, x, z + 1, slope.heights[i] - 1, DRIFT_AIR + 1, 0, {w: 0, e: i === 0 ? LINING : 0, u: 1}));
  });
  return out;
}

/** Pure function. The rock and floor blocks (keys) of a box: its level's theme, or plain stone for the slope. */
const lining = bx => bx.level ? themeOf(bx.level) : {rock: "stone", floor: "gravel"};

/** Command. The lining of a box: its air, two blocks thick on every side, filled with the theme's rock (ores in it stay). */
function shell(w, bx) {
  const {rock} = lining(bx), id = B[rock];
  w.fill(bx.x0 - bx.m.w, bx.y0 - 1, bx.z0 - bx.m.n, bx.x1 + bx.m.e, bx.y0 + bx.h + bx.m.u, bx.z1 + bx.m.s, id, old => !isOre(old) && old !== id);
}

/** Command. The air of a box over its floor. */
function air(w, bx) {
  w.fill(bx.x0, bx.y0 + 1, bx.z0, bx.x1, bx.y0 + bx.h, bx.z1, 0);
  w.fill(bx.x0, bx.y0, bx.z0, bx.x1, bx.y0, bx.z1, B[lining(bx).floor]);
}

/**
 * Command. Timber along a straight stretch of a tunnel: every FRAME_STEP cells a post in the lining on each side and a beam over the top, with a lantern on the beam's middle every
 * `lampEvery` blocks. `axis` is the way the tunnel runs; `lo`..`hi` the cells along it, `across` the middle cell across it, `half` the half width of the air.
 */
function timber(w, theme, axis, lo, hi, across, half, F, h) {
  const start = lo + (((FRAME_STEP - lo) % FRAME_STEP) + FRAME_STEP) % FRAME_STEP;
  for (let a = start; a <= hi; a += FRAME_STEP) {
    for (const side of [-half - 1, half + 1]) { const [x, z] = axis === "x" ? [a, across + side] : [across + side, a]; w.fill(x, F + 1, z, x, F + h - 1, z, B[theme.post], solid); w.set(x, F + h, z, solid(w.get(x, F + h, z)) ? B[theme.beam] : w.get(x, F + h, z)); }
    const [x0, z0, x1, z1] = axis === "x" ? [a, across - half - 1, a, across + half + 1] : [across - half - 1, a, across + half + 1, a];
    w.fill(x0, F + h + 1, z0, x1, F + h + 1, z1, B[theme.beam], solid);
    if (a % theme.lampEvery === 0) { const [x, z] = axis === "x" ? [a, across] : [across, a]; w.set(x, F + h, z, B.hang_lantern); }
  }
}

/** Command. Ore (and the theme's glow block) in the lining along the walls of a stretch of tunnel: the rock cells of the ring round the air rectangle [x0, z0, x1, z1] become ore by chance. */
function studs(w, kit, theme, F, [x0, z0, x1, z1], h) {
  const glow = theme.glow ? GLOW_SHARE : 0;
  for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) continue;
    for (let y = F + 1; y <= F + h - 1; y++) {
      const r = rand01(hash3(kit.seed + SALT.stud, kit.cx + x, y, kit.cz + z));
      if (r >= theme.wallShare + glow || !solid(w.get(x, y, z))) continue;
      w.set(x, y, z, B[r < glow ? theme.glow : theme.ores[(r - glow) / theme.wallShare < SECOND_ORE ? 1 : 0]]);
    }
  }
}

/** Command. The vein at a face: rock and ore behind a buffer beam, `depth` (VEIN.depth) blocks deep, 2 * VEIN.half + 1 across, VEIN.high rows. `dir` is the direction the rail points (0 north, 2 south, 3 west). */
function vein(w, kit, theme, [x, z], dir, F, depth = VEIN.depth) {
  const [fx, fz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][dir], [sx, sz] = [-fz, fx];
  for (let d = 1; d <= depth; d++) for (let s = -VEIN.half; s <= VEIN.half; s++) for (let y = F + 1; y <= F + VEIN.high; y++) {
    const px = x + fx * d + sx * s, pz = z + fz * d + sz * s, r = rand01(hash3(kit.seed + SALT.vein, kit.cx + px, y, kit.cz + pz));
    const sure = d === 1 && Math.abs(s) <= SURE.half && y <= F + SURE.high; // the block row right behind the buffer is always the main ore, so a rail's end always has a face to work (the rail survey counts the ore near an end)
    w.set(px, y, pz, sure ? B[theme.ores[0]] : r < theme.veinShare ? B[theme.ores[r / theme.veinShare < SECOND_ORE ? 1 : 0]] : B[theme.rock]);
  }
}

/** Command. The rails of a line from index `from` (the skipped cells belong to a tee of another line). */
function layRails(w, line) {
  line.path.forEach(([x, z], i) => { if (!line.skip.includes(i)) w.set(x, line.heights[i], z, B[line.keys[i]]); });
}

/** Command. One level's dressing: timber, ore in the walls, the hall's clutter, the pillar of the loop, the siding's parked carts, buffers and veins at the ends, the stope. */
function dress(w, kit, i) {
  const theme = themeOf(i), F = floorOf(kit.S, i), face = kit.faces[i - 1], r = STOPE.room, end = driftEnd(i);
  timber(w, theme, "x", end, HALL.x0 - 2, LINE_Z, 1, F, DRIFT_AIR);
  timber(w, theme, "z", -STOPE.crosscut, -2, STOPE.x, 1, F, DRIFT_AIR);
  timber(w, theme, "z", -SIDING.length, -2, SIDING.x, 1, F, DRIFT_AIR);
  studs(w, kit, theme, F, [end - 1, -1, HALL.x0 - 1, 1], DRIFT_AIR);
  studs(w, kit, theme, F, [STOPE.x - 1, -STOPE.crosscut, STOPE.x + 1, -2], DRIFT_AIR);
  studs(w, kit, theme, F, [r.x0, r.z0, r.x1, r.z1], ROOM_AIR);
  for (const x of [HALL.x0 + 1, HALL.x1 - 1]) for (const z of [-HALL.half + 1, HALL.half - 1]) w.fill(x, F + 1, z, x, F + HALL_AIR, z, B[theme.post]); // the hall's four posts
  for (const x of [HALL.x0 + 2, HALL.x1 - 3]) w.set(x, F + HALL_AIR, 0, B.hang_lantern);
  w.fill(LOOP.xb + 2, F + 1, 1, LOOP.xa - 2, F + DRIFT_AIR, 2, B[theme.rock]); // the pillar the loop runs round
  hallClutter(w, theme, F);
  for (const line of kit.rails) if (line.level === i) layRails(w, line);
  w.set(driftEnd(i) - 1, F + 1, LINE_Z, B.oak_log); vein(w, kit, theme, [driftEnd(i) - 1, LINE_Z], 3, F); // the main drift's end: a buffer and a vein
  w.set(SIDING.x, F + 1, -SIDING.length - 1, B.oak_log); vein(w, kit, theme, [SIDING.x, -SIDING.length - 1], 0, F, SIDING_VEIN);
  w.set(STOPE.x, F + 1, -face - 1, B.oak_log); vein(w, kit, theme, [STOPE.x, -face - 1], 0, F);
  w.set(SIDING.x, F + 1, -SIDING.length + 1, B.mine_cart); // a cart parked on the siding
  w.set(BIN_X + 1, F + 1, 2, B.crate); w.set(BIN_X, F + 1, 2, B.barrel);
  paintStope(w, kit, i, F);
  if (!connected(i)) hallBin(w, kit, F); // the carts of the levels below the slope's two tip in the hall
  ventDoor(w, F); ventLanding(w, F);
}

/** Command. The landing of a level in the ventilation shaft: a plank floor over the whole shaft but the ladder's cell, so nobody walks off the crosscut into the drop. */
function ventLanding(w, F) {
  w.fill(VENT.x - VENT_HALF, F, VENT.z - VENT_HALF, VENT.x + VENT_HALF, F, VENT.z + VENT_HALF, B.oak_planks);
  w.set(VENT.x, F, VENT.z - VENT_HALF, 0);
}

/** Command. The ore bin of a hall: a plank trough beside the track's last cells before BIN_X (haul.js `oreBin`; the rail there is the end of the cart route). */
function hallBin(w, kit, F) {
  const cells = run(BIN_X - BIN.length, BIN_X, LINE_Z);
  oreBin(w.b, {path: cells.map(([x, z]) => [kit.cx + x, kit.cz + z]), heights: cells.map(() => F + 1)}, 1);
}

/** Command. The hall's crates, barrels and a bench by the cage, and the ore bin by the track (an ore bin in the hall of every level: the carts of the deeper levels tip there). */
function hallClutter(w, theme, F) {
  w.set(HALL.x0, F + 1, HALL.half, B.crate); w.set(HALL.x0, F + 1, -HALL.half, B.barrel); w.set(HALL.x0 + 1, F + 1, HALL.half, B.barrel);
  w.set(HALL.x1 - 1, F + 1, HALL.half, B.workbench);
}

/** Command. The air door of the ventilation crosscut: a plank wall across it with a one-block gap closed by a door's two blocks. */
function ventDoor(w, F) {
  for (let x = VENT.x - VENT_HALF; x <= VENT.x + VENT_HALF; x++) w.fill(x, F + 1, VENT.doorZ, x, F + DRIFT_AIR, VENT.doorZ, x === VENT.x ? 0 : B.oak_planks);
  w.fill(VENT.x, F + 1, VENT.doorZ, VENT.x, F + 2, VENT.doorZ, 0);
}

/** Command. The ventilation shaft's ladder and landing rows: a ladder up the north wall from the lowest floor to the surface. */
function vent(w, kit, fv) {
  for (let y = fv + 1; y <= kit.S + 1; y++) w.set(VENT.x, y, VENT.z - VENT_HALF, B.ladder_s);
}

/** Command. The slope's timber (a frame every FRAME_STEP cells), its lanterns and rails: the tunnel's floor is the gravel of the lining. */
function slopeDress(w, kit) {
  const line = kit.slope, z = SLOPE.z;
  line.path.forEach(([x, zz], i) => {
    if (zz !== z) return;
    const h = line.heights[i];
    if (x % FRAME_STEP === 0 && x > SLOPE.portal + 1) {
      for (const dz of [-2, 2]) w.fill(x, h, z + dz, x, h + DRIFT_AIR - 1, z + dz, B.oak_log, solid);
      w.fill(x, h + DRIFT_AIR, z - 2, x, h + DRIFT_AIR, z + 2, B.oak_planks, id => solid(id) || id === 0);
      if (x % (FRAME_STEP * 2) === 0) w.set(x, h + DRIFT_AIR - 1, z, B.hang_lantern);
    }
  });
  layRails(w, line);
  const foot = SLOPE.tee[1] + SLOPE.footLength, y = floorOf(kit.S, 2) + 1;
  w.set(foot + 1, y, z, B.oak_log); // the buffer at the foot of the incline, with the coal the carts brought down piled behind it
  w.fill(foot + 1, y + 1, z - 1, foot + 2, y + 2, z + 1, B.coal_ore);
  w.fill(foot + 2, y, z - 1, foot + 2, y, z + 1, B.coal_ore);
  for (const x of [SLOPE.portal + 1]) for (const dz of [-1, 1]) w.fill(x, kit.S, z + dz, x, kit.S + DRIFT_AIR, z + dz, B.oak_log); // the portal's posts
  w.fill(SLOPE.portal + 1, kit.S + DRIFT_AIR + 1, z - 1, SLOPE.portal + 1, kit.S + DRIFT_AIR + 1, z + 1, B.oak_log);
}

/** Command. All the workings of the mine into the column of `b`. `kit` is the plan's (site.js `planDeepMine`: its boxes, rails and slope are made once per plan, not per column). */
export function drawUnderground(b, kit) {
  const w = writer(b, kit.cx, kit.cz), all = kit.boxes;
  for (const bx of all) shell(w, bx);
  for (const bx of all) air(w, bx);
  for (let i = 1; i <= kit.N; i++) dress(w, kit, i);
  vent(w, kit, floorOf(kit.S, kit.N));
  slopeDress(w, kit);
}

/** Pure function. The rectangle [x0, z0, x1, z1] (offsets) that holds everything the underground part writes: the boxes with their lining, and the rail cells of the slope and the yard. */
export function undergroundRect(S, N) {
  const all = boxes(S, N), rails = slopeLine(S).path;
  return [Math.min(...all.map(b => b.x0 - b.m.w), ...rails.map(c => c[0])), Math.min(...all.map(b => b.z0 - b.m.n), ...rails.map(c => c[1])), Math.max(...all.map(b => b.x1 + b.m.e), ...rails.map(c => c[0])), Math.max(...all.map(b => b.z1 + b.m.s), ...rails.map(c => c[1]))];
}
