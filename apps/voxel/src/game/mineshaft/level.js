/**
 * The levels of the Mine Shaft Colony: from the lining opening a gallery runs east to a station hall, the man-lift stands at the hall's east end, and from the hall a tunnel
 * runs north and one south to a working face (a vein of ore in the rock). Real rails run from each face to an ore bin in the hall. A pure function of the plan's kit (draw.js).
 */
import {blocks} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {makeFrame} from "../structures/kit.js";
import {drawShaft as drawLiftShaft} from "../elevator/shaft.js";
import {oreBin} from "../rails/haul.js";
import {SHAFT, LEVELS, HALL, GALLERY_HALF, LIFT, VEIN, floorOf, tunnelOf, digPlan} from "./layout.js";
import {B, writer, solid} from "./draw.js";

/** Ores of the veins by level (the first is the main one, the rest stud it), the share of vein cells that are ore, and the share of wall cells near a face that are ore. */
export const ORES = [["coal_ore", "iron_ore"], ["iron_ore", "copper_ore"], ["copper_ore", "iron_ore", "sunstone_ore"]];
const VEIN_SHARE = 0.65, WALL_SHARE = 0.3, WALL_CELLS = 8;
/** Timber frames along a tunnel: spacing, and the offset of the first from the hall wall; lanterns hang from every second one. */
const FRAME_STEP = 4, FRAME_FIRST = 2;
/** Hash salts: veins, hall clutter. */
const SALT = {vein: 9621, wall: 9622};
/** The rail cell (counted from the face) where a spare ore cart stands on the south tunnel's rail. */
const SPARE_CART = 4;

/** Pure function. Whether a block hangs or stands on the rock (a stalactite, a crystal): the carving leaves nothing of it. */
const loose = id => id > 0 && !!blocks[id].attached;

/** Command. The rock shell round a box (offsets [x0, z0, x1, z1], floor y F, air height): any gap in the rock (a cave, water) is closed with stone. */
const rock = (w, x0, z0, x1, z1, F, height) => w.fill(x0, F, z0, x1, F + height + 1, z1, B.stone, id => !solid(id) || loose(id));
const shell = (w, [x0, z0, x1, z1], F, height) => rock(w, x0 - 1, z0 - 1, x1 + 1, z1 + 1, F, height);
/** Command. The air of a box, above its floor. */
const air = (w, [x0, z0, x1, z1], F, height) => w.fill(x0, F + 1, z0, x1, F + height, z1, 0);

/**
 * Pure function. The vein block of a face cell: stone, or an ore (mostly the level's main one).
 *
 * @param {number} seed @param {number} level - 1..3 @param {number} x @param {number} y @param {number} z - the cell
 * @returns {string} block key
 * @example ORES[1].includes(veinBlock(7, 2, 10, 40, 10)) || veinBlock(7, 2, 10, 40, 10) === "stone" // true
 */
export function veinBlock(seed, level, x, y, z) {
  const r = rand01(hash3(seed + SALT.vein, x, y, z));
  if (r >= VEIN_SHARE) return "stone";
  const ores = ORES[level - 1];
  return r < VEIN_SHARE * 0.25 ? ores[1 + Math.floor(r * 40) % (ores.length - 1)] : ores[0];
}

/** Command. A tunnel's timber: a frame every FRAME_STEP blocks from the hall wall (a post on each wall side, a beam over the top, a lantern on every second). `t` is the tunnel in offsets. */
function timber(w, t, F) {
  const length = Math.abs(t.zEnd - t.zWall);
  for (let j = FRAME_FIRST, n = 0; j < length; j += FRAME_STEP, n++) {
    const z = t.zWall + t.dir * j;
    for (const x of [t.x0, t.x1]) w.fill(x, F + 1, z, x, F + LEVELS.tunnel - 1, z, B.oak_log);
    w.fill(t.x0, F + LEVELS.tunnel, z, t.x1, F + LEVELS.tunnel, z, B.oak_planks);
    if (n % 2 === 0) w.set(t.xm, F + LEVELS.tunnel - 1, z, B.hang_lantern);
  }
}

/** Command. The rails of a tunnel from its face to the hall's ore bin (the last rail is a station), the bin beside the last cells, and a spare cart on the south tunnel. World cells; `b` the column builder. */
function rails(b, kit, t, F, spare) {
  const x = kit.cx + t.xm, zFirst = kit.cz + t.zEnd - t.dir, zBin = kit.cz + t.dir * 2, cells = [];
  for (let z = zFirst; ; z -= t.dir) { cells.push([x, z]); if (z === zBin) break; }
  cells.forEach(([cx, z], i) => {
    if (!b.inside(cx, z)) return;
    b.set(cx, F + 1, z, i === cells.length - 1 ? B.track_station_z : spare && i === SPARE_CART ? B.mine_cart : B.mine_rail_z);
    b.set(cx, F, z, B.stone);
  });
  oreBin(b, {path: cells, heights: cells.map(() => F + 1)}, 1);
}

/** Command. The vein at a face and the ore in the walls along its last cells. */
function face(b, kit, w, t, F, level) {
  for (const {target: [x, y, z]} of digPlan(t, F)) w.set(x, y, z, B[veinBlock(kit.seed, level, kit.cx + x, y, kit.cz + z)]);
  for (let k = 0; k < WALL_CELLS; k++) for (const x of [t.x0 - 1, t.x1 + 1]) for (let h = 1; h <= 3; h++) {
    const z = t.zEnd - t.dir * k;
    if (rand01(hash3(kit.seed + SALT.wall, kit.cx + x, F + h, kit.cz + z)) < WALL_SHARE && solid(w.get(x, F + h, z))) w.set(x, F + h, z, B[ORES[level - 1][0]]);
  }
}

/** Pure function. The tunnel of a level in offsets, with its box [x0, z0, x1, z1] (hall wall to last air cell). @example tunnelBox(20, -1).box // [15, -24, 19, -5] */
export const tunnelBox = (len, dir) => { const t = tunnelOf(0, 0, len, dir); return {...t, box: [t.x0, Math.min(t.zWall, t.zEnd), t.x1, Math.max(t.zWall, t.zEnd)]}; };

/** Command. The gallery from the shaft's lining and the station hall of a level: rock shell, air, floor, the opening in the lining, timber, clutter. */
export function drawHall(b, kit, level) {
  const F = floorOf(kit.S, level), w = writer(b, kit.cx, kit.cz), gallery = [9, -GALLERY_HALF, HALL.x0 - 1, GALLERY_HALF], hall = [HALL.x0, -HALL.half, HALL.x1, HALL.half];
  shell(w, gallery, F, LEVELS.tunnel); shell(w, hall, F, LEVELS.hall);
  air(w, gallery, F, LEVELS.tunnel); air(w, hall, F, LEVELS.hall);
  w.fill(SHAFT.lining, F + 1, -GALLERY_HALF, SHAFT.lining, F + LEVELS.tunnel, GALLERY_HALF, 0); // the opening in the shaft's lining (the shell closed it)
  w.fill(9, F, -GALLERY_HALF, 10, F, GALLERY_HALF, B.stone); // the floors are rock where the shell found a gap
  w.fill(HALL.x0, F, -HALL.half, HALL.x1, F, HALL.half, B.stone);
  hallTimber(w, F);
}

/** Command. One tunnel of a level (k 0 north, 1 south): rock shell (from the hall wall to one block past the face, and the sides), air, floor, timber, rails and ore bin, the face's vein, and at the bottom the treasure. */
export function drawTunnel(b, kit, level, k) {
  const F = floorOf(kit.S, level), w = writer(b, kit.cx, kit.cz), t = tunnelBox(kit.lens[level - 1][k], k ? 1 : -1), [x0, z0, x1, z1] = t.box;
  const far = [x0 - 1, Math.min(z0, t.zEnd + t.dir) , x1 + 1, Math.max(z1, t.zEnd + t.dir)]; // one block past the face; the mouth side is the hall's wall
  rock(w, far[0], far[1], far[2], far[3], F, LEVELS.tunnel);
  air(w, t.box, F, LEVELS.tunnel);
  w.fill(x0, F, z0, x1, F, z1, B.stone); timber(w, t, F);
  rails(b, kit, t, F, k === 1 && level < LEVELS.count); face(b, kit, w, t, F, level);
  if (level === LEVELS.count && k === 1) w.set(t.x1, F + 1, t.zEnd, B.vault_chest); // the bottom drift's treasure, at the end of the south tunnel
}

/**
 * Pure function. The drawing parts of one level: the hall with its gallery, and each tunnel, every part with the tightest rectangle that holds what it writes.
 * @param {number} cx @param {number} cz @param {number[][]} lens @param {number} level
 * @example levelParts(0, 0, [[20, 20]], 1).map(p => p.rect.join()).join(" | ") // "8,-5,23,5 | 14,-25,20,-1 | 14,1,20,25"
 */
export function levelParts(cx, cz, lens, level) {
  const hall = [cx + SHAFT.lining, cz - HALL.half - 1, cx + HALL.x1 + 1, cz + HALL.half + 1];
  const tunnel = k => { const {x0, x1, zEnd, dir} = tunnelBox(lens[level - 1][k], k ? 1 : -1); return [cx + x0 - 1, cz + Math.min(dir, zEnd + dir), cx + x1 + 1, cz + Math.max(dir, zEnd + dir)]; }; // from the hall's middle (the ore bin stands in the hall) to one block past the face
  return [{rect: hall, draw: (b, kit) => drawHall(b, kit, level)}, ...[0, 1].map(k => ({rect: tunnel(k), draw: (b, kit) => drawTunnel(b, kit, level, k)}))];
}

/** Command. The hall's posts, beams, lanterns and clutter (crates and barrels at the east end, a workbench by the gallery). The middle rows (z -1..1) stay clear: the people walk them. */
function hallTimber(w, F) {
  for (const x of [HALL.x0 + 1, HALL.x1 - 1]) for (const z of [-3, 3]) w.fill(x, F + 1, z, x, F + LEVELS.hall - 1, z, B.oak_log);
  for (const z of [-3, 3]) w.fill(HALL.x0 + 1, F + LEVELS.hall, z, HALL.x1 - 1, F + LEVELS.hall, z, B.oak_planks);
  for (const x of [HALL.x0 + 3, HALL.x1 - 3]) w.set(x, F + LEVELS.hall, 0, B.hang_lantern);
  w.set(HALL.x1, F + 1, -HALL.half, B.crate); w.set(HALL.x1, F + 1, -HALL.half + 1, B.barrel); w.set(HALL.x1, F + 1, HALL.half, B.crate); w.set(HALL.x1 - 1, F + 1, HALL.half, B.barrel);
  w.set(HALL.x0, F + 1, HALL.half, B.workbench);
}

/** Command. The man-lift: the elevator of elevator/shaft.js at the hall's east end, from the lowest hall up to the surface (the landing doors face west into the halls). */
export function drawLift(b, kit) {
  const f = makeFrame(b, kit.cx + LIFT.x, kit.cz, LIFT.rot);
  drawLiftShaft(f, {cu: LIFT.cu, vBack: LIFT.vBack, L: floorOf(kit.S, LEVELS.count), step: LEVELS.step, count: LEVELS.count, pier: B.stone_brick, style: "service"});
}
