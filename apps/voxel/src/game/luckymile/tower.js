/**
 * The hotel tower of Grand Tick, its roof bar and the clock tower over the lobby (resort frame, see tick.js).
 *
 * Tower floors: nine storeys of four blocks from y = TOWER.y0 (the plate over the hotel lobby). Each floor has a spine corridor along b (a -1..1) with the lift at its south end
 * (b 77..80) and a fire ladder at its north end, and three rooms on each side. Room numbers are two digits, the floor then the room (1..6): "Room 53" is the third room of
 * floor 5. The sign above each door is two Aisle Sign blocks (digits).
 */
import {blockId, put, box, clear, neon, palm} from "./kit.js";
import {ladderId} from "../structures/kit.js";
import {TOWER, LOW, HIGH} from "./tick.js";

/** The tower footprint (a0, b0, a1, b1: outer walls), the spine corridor (half width), the room slots (first interior b and depth along b) and the room interior along a (outer wall side first). */
export const FOOT = [-15, 54, 15, 80], SPINE = 1;
export const SLOTS = {b0: 55, pitch: 7, depth: 6, count: 3}, ROOM_A = {from: 3, to: 14};
/** Pure function. The number of a room: floor digit then room digit (1..6, west rooms 1..3 from the north, east rooms 4..6). @example roomNumber(5, 3) // "53" */
export const roomNumber = (floor, room) => `${floor}${room}`;
/** Pure function. The y of the floor plate of a tower floor (floor 1..9). @example floorY(0, 1) // 8 @example floorY(10, 3) // 18 */
export const floorY = (L, floor) => L + TOWER.y0 + TOWER.storey * (floor - 1);

/** Pure function. The interior rectangle [a0, b0, a1, b1] of a room slot (0..2) on a side (-1 west, 1 east). @example roomRect(-1, 0) // [-14, 55, -3, 60] */
export function roomRect(side, slot) {
  const b0 = SLOTS.b0 + SLOTS.pitch * slot, [i0, i1] = [ROOM_A.from, ROOM_A.to];
  return side < 0 ? [-i1, b0, -i0, b0 + SLOTS.depth - 1] : [i0, b0, i1, b0 + SLOTS.depth - 1];
}

/** Command. A guest room, furnished: a double bed under the window, nightstands with lamps, a wardrobe, a desk with a chair, an armchair, a rug, a TV and a small bathroom. */
function furnishRoom(f, y, side, slot) {
  const [a0, b0, a1, b1] = roomRect(side, slot), toOuter = side < 0 ? a0 : a1, inward = side < 0 ? 1 : -1, face = side < 0 ? 1 : 3, at = i => toOuter + inward * i, mid = b0 + 2;
  for (const j of [0, 1]) { put(f, at(0), y, mid + j, "bed_double_blue_head", face); put(f, at(1), y, mid + j, "bed_double_blue_foot", face); }
  for (const j of [-1, 2]) { put(f, at(0), y, mid + j, "nightstand_oak", face); put(f, at(0), y + 1, mid + j, "lamp_table_white"); }
  put(f, at(5), y, b0, "wardrobe_oak", face); put(f, at(5), y, b1, "dresser_oak", face);
  put(f, at(8), y, b1, "desk_pc_oak", face === 1 ? 3 : 1); put(f, at(7), y, b1, "chair_office_blue", face);
  put(f, at(8), y, b0, "armchair_teal", face); put(f, at(3), y, mid, "rug_persian"); put(f, at(3), y, mid + 1, "rug_persian");
  put(f, at(9), y, mid, "tv_unit_on", face === 1 ? 3 : 1);
  put(f, at(11), y, b0, "toilet", face === 1 ? 3 : 1); put(f, at(11), y, b0 + 1, "sink_bath", face === 1 ? 3 : 1); put(f, at(11), y, b1, "shower_cabin", face === 1 ? 3 : 1);
}

/** Command. One hotel floor: plate, walls, glass outside wall, corridor, partitions, doors, numbers, rooms. `floor` is 1..9. */
function drawFloor(f, L, floor) {
  const y = floorY(L, floor), [a0, b0, a1, b1] = FOOT, wall = blockId("plaster_white"), glass = blockId("glass_tower");
  box(f, a0, y, b0, a1, y, b1, "plaster_white");
  for (let dy = 1; dy <= 3; dy++) {
    for (const [pa0, pb0, pa1, pb1] of [[a0, b0, a0, b1], [a1, b0, a1, b1], [a0, b0, a1, b0], [a0, b1, a1, b1]]) f.fill(pa0, y + dy, pb0, pa1, y + dy, pb1, glass);
  }
  for (let b = b0; b <= b1; b += 4) { f.fill(a0, y + 1, b, a0, y + 3, b, wall); f.fill(a1, y + 1, b, a1, y + 3, b, wall); }
  for (let a = a0; a <= a1; a += 5) { f.fill(a, y + 1, b0, a, y + 3, b0, wall); }
  clear(f, a0 + 1, y + 1, b0 + 1, a1 - 1, y + 3, b1 - 1);
  const wallLine = (a, c0, c1) => f.fill(a, y + 1, c0, a, y + 3, c1, wall);
  wallLine(-SPINE - 1, b0 + 1, SLOTS.b0 + SLOTS.pitch * SLOTS.count); wallLine(SPINE + 1, b0 + 1, SLOTS.b0 + SLOTS.pitch * SLOTS.count);
  for (const side of [-1, 1]) for (let s = 0; s < SLOTS.count; s++) {
    const [ra0, rb0, ra1, rb1] = roomRect(side, s), doorB = rb0 + 1, wallA = side * (SPINE + 1), towardCorridor = side < 0 ? 1 : 3;
    box(f, ra0 - 0, y + 1, rb1 + 1, ra1, y + 3, rb1 + 1, "plaster_white"); // the partition between slots (and the last wall at b = 75)
    clear(f, wallA, y + 1, doorB, wallA, y + 3, doorB + 1);
    f.mb("door_panel_oak", wallA, y + 1, doorB, towardCorridor);
    put(f, wallA, y + 3, doorB, `aisle_sign_${floor}`, towardCorridor); put(f, wallA, y + 3, doorB + 1, `aisle_sign_${(side < 0 ? 0 : 3) + s + 1}`, towardCorridor);
    furnishRoom(f, y + 1, side, s);
    f.set(ra0 + (ra1 - ra0) / 2 | 0, y + 3, rb0 + 2, blockId("lumen"));
  }
  const ladder = ladderId(f.face(2)); // the fire ladder at the north end of the corridor, on the outer wall: it climbs from this floor to the next
  f.fill(0, y + 1, b0 + 1, 0, y + TOWER.storey, b0 + 1, ladder);
  if (floor > 1) f.set(0, y, b0 + 1, 0); // the hole in this floor's plate where the ladder from the floor below arrives
  f.set(0, y + 2, SLOTS.b0 + SLOTS.pitch * SLOTS.count + 1, blockId("lumen"));
  for (let b = b0 + 4; b <= 74; b += 8) f.set(0, y + 3, b, blockId("lumen"));
}

/** Command. All nine floors of the tower that touch this column (one part per floor, so a column draws only the floors it reaches). */
export function drawTowerFloor(f, L, floor) { drawFloor(f, L, floor); }

/** Command. The roof of the tower: parapet, a bar with stools, sofas, palms, a tall neon sign. The roof is the plate at y = floorY(10). */
export function drawRoof(f, L) {
  const y = floorY(L, TOWER.floors + 1), [a0, b0, a1, b1] = FOOT;
  box(f, a0, y, b0, a1, y, b1, "polished"); f.set(0, y, b0 + 1, 0);
  for (const [pa0, pb0, pa1, pb1] of [[a0, b0, a0, b1], [a1, b0, a1, b1], [a0, b0, a1, b0], [a0, b1, a1, b1]]) f.fill(pa0, y + 1, pb0, pa1, y + 1, pb1, blockId("glass_tower"));
  clear(f, a0 + 1, y + 1, b0 + 1, a1 - 1, y + 4, b1 - 1);
  for (let a = -6; a <= 6; a++) put(f, a, y + 1, 62, a % 2 ? "counter_black" : "counter_oak", 2);
  for (let a = -5; a <= 5; a += 2) put(f, a, y + 1, 63, "stool_bar_steel");
  for (const a of [-12, 12]) for (const b of [58, 66, 72]) put(f, a, y + 1, b, "sofa_red", a < 0 ? 1 : 3);
  for (const [a, b] of [[-13, 56], [13, 56], [-13, 73], [13, 73], [0, 58]]) palm(f, a, y + 1, b, 3);
  f.spawn("gnome", 0, y + 1, 61, {role: "bartender"});
  f.fill(0, y + 1, 56, 0, y + 6, 56, blockId("fence"));
  neon(f, 0, y + 9, 56, 2, 12, 3, ["SKY BAR", "THE GRAND TICK", "SEE THE WHOLE STRIP"], "cyan");
  for (let a = -10; a <= 10; a += 5) f.set(a, y + 2, 76, blockId("lumen"));
}

/** The clock tower: footprint (a, b), height of the walls and the belfry, the pyramid roof's layers. */
export const CLOCK = {a: 6, b0: 4, b1: 16, wall: 24, belfry: 5, roof: 7};
/** Pure function. The cells [da, db] (from the centre, -5..5) of a round clock face of radius 5: "ring", "mark", "face", or null outside. @example clockCell(0, 5) // "mark" @example clockCell(5, 5) // null */
export function clockCell(da, db) {
  const d = Math.hypot(da, db);
  if (d > 5.5) return null;
  if (d >= 4.5) return (da === 0 || db === 0 || Math.abs(da) === Math.abs(db) && d > 4.9) ? "mark" : "ring";
  return "face";
}
/** Pure function. The hands as cells [da, db] on a clock face showing ten past ten: the minute hand points at 2 (up and right), the hour hand at 10 (up and left). @example handCells().length // 8 */
export function handCells() {
  return [[0, 0], [1, -1], [2, -2], [3, -3], [-1, -1], [-2, -2], [-3, -2], [0, 1]];
}

/** Command. The clock tower on the lobby roof: sandstone walls, four clock faces, an open belfry, a tiled pyramid roof and a gold spire. */
export function drawClockTower(f, L) {
  const base = L + HIGH, {a, b0, b1, wall, belfry, roof} = CLOCK, top = base + wall, cb = (b0 + b1) / 2;
  box(f, -a, base, b0, a, base, b1, "polished");
  for (let y = base + 1; y <= top; y++) box(f, -a, y, b0, a, y, b1, "sandstone_brick");
  clear(f, -a + 1, base + 1, b0 + 1, a - 1, top, b1 - 1);
  for (const y of [base + 6, base + 14]) box(f, -a, y, b0, a, y, b1, "gold_block");
  const cy = base + 15;
  for (const [fa, fb, lf] of [[0, b0, 0], [0, b1, 2], [-a, cb, 3], [a, cb, 1]]) for (let da = -5; da <= 5; da++) for (let dy = -5; dy <= 5; dy++) {
    const kind = clockCell(da, dy); if (!kind) continue;
    const across = lf % 2 ? 0 : da, along = lf % 2 ? da : 0;
    f.set(fa + across, cy + dy, fb + along, blockId(kind === "ring" ? "gold_block" : kind === "mark" ? "plaster_black" : "plaster_white"));
  }
  for (const [fa, fb, lf] of [[0, b0, 0], [0, b1, 2], [-a, cb, 3], [a, cb, 1]]) for (const [da, dy] of handCells()) {
    const across = lf % 2 ? 0 : (lf === 0 ? da : -da), along = lf % 2 ? (lf === 1 ? -da : da) : 0;
    f.set(fa + across, cy - dy, fb + along, blockId("plaster_black"));
  }
  for (let y = top + 1; y <= top + belfry; y++) for (const [pa, pb] of [[-a, b0], [a, b0], [-a, b1], [a, b1]]) f.set(pa, y, pb, blockId("pillar_sandstone_brick"));
  box(f, -a, top + 1, b0, a, top + 1, b1, "polished"); clear(f, -a + 1, top + 1, b0 + 1, a - 1, top + 1, b1 - 1);
  f.set(0, top + 2, cb, blockId("lantern_brass")); f.set(0, top + 3, cb, blockId("lumen"));
  for (let i = 0; i < roof; i++) box(f, -a + i, top + belfry + 1 + i, b0 + i, a - i, top + belfry + 1 + i, b1 - i, "tile_terracotta");
  f.fill(0, top + belfry + roof + 1, cb, 0, top + belfry + roof + 5, cb, blockId("gold_block"));
  for (const a2 of [-a, a]) f.fill(a2, top + 1, cb - 1, a2, top + belfry, cb + 1, 0); // open arches of the belfry
  for (const b2 of [b0, b1]) f.fill(-1, top + 1, b2, 1, top + belfry, b2, 0);
}
