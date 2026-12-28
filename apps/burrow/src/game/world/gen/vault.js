/**
 * Warden vaults (the dungeons): a grid of brick rooms joined by a random spanning tree of doorways (plus a few loops), vertical links with
 * platform ladders, one entrance tunnel to the cave network, and rooms with roles: altar, treasure behind spikes, dart-trap corridor,
 * flame-trap floor, cobwebs, library, banner hall. The biggest vault also holds the Sovereign hall: three rooms merged around the `sovereign_altar`.
 */
import {T, W as WALL} from "../../data/tiles.js";
import {paint, putObject} from "./rooms.js";
import {placeChest} from "./grid.js";
import {carveTunnel, nearestCavePoints} from "./tunnels.js";

const WALL_T = 2, ROOM_W = 20, ROOM_H = 10;  // wall thickness, interior size of a room cell
const PITCH_X = ROOM_W + WALL_T, PITCH_Y = ROOM_H + WALL_T;
const DOOR_H = 4, HOLE_W = 4, HOLE_X = 1, LADDER_STEPS = [7, 4, 1];  // doorway height; vertical link width and offset in the room (a lane no furniture uses, so holes never undercut an object); platform rows inside the lower room (from its top)
const LOOP_CHANCE = 0.18;  // chance an extra doorway joins two rooms already connected
const ENTRANCE_R = 2.2;
const SPIKE_STRIPS = [[5, 8], [12, 15]], TRAP_PLATES = [6, 13], FLAME_SPAN = [5, 14], COBWEBS = 12, ALTAR_CHEST_X = [6, 15];
const ROLE_SHARE = {treasure: 0.24, trap: 0.2, flame: 0.12, web: 0.14, library: 0.1};  // share of free rooms per role; the rest are banner halls
const SOVEREIGN_ROOMS = 3, SOVEREIGN_ALTAR_W = 4, SOVEREIGN_ALTAR_H = 3, SOVEREIGN_SPAWN_ABOVE = 5;
const COLORS = [{tile: T.vault_blue, wall: WALL.vault_blue_wall}, {tile: T.vault_green, wall: WALL.vault_green_wall}, {tile: T.vault_rose, wall: WALL.vault_rose_wall}];

/** Pure function. Outer size of a vault of cols x rows rooms. @example vaultSize(4, 3) // {w: 90, h: 38} */
export const vaultSize = (cols, rows) => ({w: cols * PITCH_X + WALL_T, h: rows * PITCH_Y + WALL_T});

/** Command. Randomised depth-first spanning tree over a cols x rows grid, plus loop edges. Returns edges as [a, b] room indexes (a < b). */
function connectRooms(rnd, cols, rows) {
  const seen = new Uint8Array(cols * rows), edges = [], stack = [rnd.int(0, cols * rows - 1)];
  seen[stack[0]] = 1;
  const neighbours = i => { const r = Math.floor(i / cols), c = i % cols; return [c > 0 && i - 1, c < cols - 1 && i + 1, r > 0 && i - cols, r < rows - 1 && i + cols].filter(v => v !== false); };
  while (stack.length) {
    const cur = stack[stack.length - 1], free = neighbours(cur).filter(n => !seen[n]);
    if (!free.length) { stack.pop(); continue; }
    const next = free[rnd.int(0, free.length - 1)];
    seen[next] = 1; edges.push([Math.min(cur, next), Math.max(cur, next)]); stack.push(next);
  }
  const have = new Set(edges.map(e => e[0] * cols * rows + e[1]));
  for (let i = 0; i < cols * rows; i++) for (const n of neighbours(i)) {
    if (n > i && !have.has(i * cols * rows + n) && rnd.chance(LOOP_CHANCE)) edges.push([i, n]);
  }
  return edges;
}

/** Command. Fill the vault with brick and wall, carve every room interior. Returns the room table (interior corners) indexed r * cols + c. */
function carveRooms(ctx, vault, color, cols, rows) {
  paint(ctx, vault.x, vault.y, vault.w, vault.h, color.tile, color.wall);
  const rooms = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = vault.x + WALL_T + c * PITCH_X, y = vault.y + WALL_T + r * PITCH_Y;
    paint(ctx, x, y, ROOM_W, ROOM_H, 0, color.wall);
    rooms.push({x, y, floor: y + ROOM_H - 1, r, c});
  }
  return rooms;
}

/** Command. Open a doorway (same row) or a ladder hole (same column) between two rooms. */
function openLink(ctx, a, b, color) {
  if (a.r === b.r) {  // doorway through the shared wall at floor level
    paint(ctx, a.x + ROOM_W, a.floor - DOOR_H + 1, WALL_T, DOOR_H, 0, color.wall);
    return;
  }
  const hx = a.x + HOLE_X;  // a above b
  paint(ctx, hx, a.y + ROOM_H, HOLE_W, WALL_T, 0, color.wall);
  for (const dy of LADDER_STEPS) paint(ctx, hx, b.y + dy, HOLE_W, 1, T.stone_platform);
}

/** Command. Hang a ceiling object with its top-left at (x, y) when the cell above is solid and the cells are free (the entrance tunnel may have cut the ceiling there). */
function hang(ctx, x, y, key, state = 0) {
  if (ctx.world.canPlaceObject(x, y, key)) putObject(ctx, x, y, key, state);
}

/** Command. Two crystal torches on the back wall of a room. */
function lightRoom(ctx, room) {
  putObject(ctx, room.x + 2, room.y + 3, "crystal_torch");
  putObject(ctx, room.x + ROOM_W - 3, room.y + 3, "crystal_torch");
}

/** Command. Room decor by role. `chest` places a vault chest at the given room offset. */
function furnish(ctx, rnd, room, role, color) {
  const {x, y, floor} = room, chest = dx => placeChest(ctx, x + dx, floor - 1, 2, "chest_vault");
  lightRoom(ctx, room);
  if (role === "altar") {
    putObject(ctx, x + 8, floor - 1, "altar");
    for (const dx of ALTAR_CHEST_X) chest(dx);
    hang(ctx, x + 9, y, "chandelier");
  } else if (role === "treasure") {
    chest(9);
    for (const [a, b] of SPIKE_STRIPS) paint(ctx, x + a, floor, b - a + 1, 1, T.spikes);
  } else if (role === "trap") {
    for (const dx of TRAP_PLATES) putObject(ctx, x + dx, floor, "pressure_plate");
    for (const wx of [x - 1, x + ROOM_W]) if (ctx.tile[(floor - 5) * ctx.W + wx] === color.tile) ctx.tile[(floor - 5) * ctx.W + wx] = T.dart_trap;
  } else if (role === "flame") {
    paint(ctx, x + FLAME_SPAN[0], floor + 1, FLAME_SPAN[1] - FLAME_SPAN[0] + 1, 1, T.flame_trap);
  } else if (role === "web") {
    for (let n = 0; n < COBWEBS; n++) putObject(ctx, x + rnd.int(0, ROOM_W - 1), y + rnd.int(0, 3), "cobweb");
  } else if (role === "library") {
    putObject(ctx, x + 6, floor - 3, "bookcase");
    putObject(ctx, x + 14, floor - 3, "bookcase");
    hang(ctx, x + 9, y, "chandelier");
  } else {
    hang(ctx, x + 6, y, "banner", rnd.int(0, 3));
    hang(ctx, x + 15, y, "banner", rnd.int(0, 3));
  }
}

/** Command. Merge three rooms of the bottom row into the Sovereign hall and set its altar; returns the hall rectangle. */
function buildSovereignHall(ctx, rooms, cols, rows, color) {
  const mid = cols >> 1, first = rooms[(rows - 1) * cols + mid - 1], center = rooms[(rows - 1) * cols + mid], last = rooms[(rows - 1) * cols + mid + 1];
  paint(ctx, first.x + ROOM_W, first.y, WALL_T, ROOM_H, 0, color.wall);
  paint(ctx, center.x + ROOM_W, center.y, WALL_T, ROOM_H, 0, color.wall);
  const cx = center.x + (ROOM_W >> 1), floor = center.floor;
  putObject(ctx, cx - (SOVEREIGN_ALTAR_W >> 1), floor - SOVEREIGN_ALTAR_H + 1, "sovereign_altar");
  for (const room of [first, center, last]) { lightRoom(ctx, room); hang(ctx, room.x + 9, room.y, "chandelier"); }
  for (const bx of [first.x + 6, last.x + ROOM_W - 5]) hang(ctx, bx, first.y, "banner", 3);
  paint(ctx, first.x + 3, floor + 1, 6, 1, T.flame_trap);
  paint(ctx, last.x + ROOM_W - 9, floor + 1, 6, 1, T.flame_trap);
  ctx.meta.bossSites.sovereign_altar = {x: cx, y: floor - SOVEREIGN_SPAWN_ABOVE};
  return {x: first.x, y: first.y, w: last.x + ROOM_W - first.x, h: ROOM_H};
}

/**
 * Command. Build one vault whose outer rectangle top-left is (x, y).
 * @param {{x: number, y: number, cols: number, rows: number, colorIndex: number, big: boolean}} spec
 * @returns {{x: number, y: number, w: number, h: number}} outer rectangle
 */
export function buildVault(ctx, rnd, noise, spec) {
  const {cols, rows, big} = spec, color = COLORS[spec.colorIndex % COLORS.length], size = vaultSize(cols, rows);
  const vault = {x: spec.x, y: spec.y, ...size};
  const rooms = carveRooms(ctx, vault, color, cols, rows);
  for (const [i, j] of connectRooms(rnd, cols, rows)) openLink(ctx, rooms[i], rooms[j], color);

  const entry = rooms[rnd.int(0, cols - 1)], ex = entry.x + (ROOM_W >> 1);  // an entrance from the top row
  const above = nearestCavePoints(ctx, ex, vault.y, {x0: vault.x, y0: vault.y, x1: vault.x + vault.w, y1: vault.y + vault.h}, 12).filter(p => p[1] < vault.y);
  if (above.length) carveTunnel(ctx, noise, ex, vault.y + WALL_T, above[0][0], above[0][1], ENTRANCE_R);

  const mid = cols >> 1, sovereign = big ? new Set([0, 1, 2].map(k => (rows - 1) * cols + mid - 1 + k)) : new Set();
  const free = rooms.filter((_, i) => !sovereign.has(i));
  for (let i = free.length - 1; i > 0; i--) { const j = rnd.int(0, i); [free[i], free[j]] = [free[j], free[i]]; }
  const roleOf = i => {
    if (i === 0) return "altar";
    let edge = 0;
    for (const [role, share] of Object.entries(ROLE_SHARE)) { edge += share * (free.length - 1); if (i <= edge) return role; }
    return "hall";
  };
  free.forEach((room, i) => furnish(ctx, rnd, room, roleOf(i), color));
  if (big) {
    const hall = buildSovereignHall(ctx, rooms, cols, rows, color);
    ctx.meta.structures.push({kind: "sovereign_altar", ...hall});
  }

  return vault;
}

