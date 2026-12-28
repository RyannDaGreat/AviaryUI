/**
 * Grand Tick Hotel and Casino (name invented, not approved by the owner): the first resort of Lucky Mile, with the whole inside. Resort frame (a, b, y): a across the front wall
 * (-48..48), b into the building (the front wall is b = 0, the back wall b = 80), y relative to the ground level L (the ground floor is y = 0).
 *
 *   front, seen from above (a across, b down; every cell between two walls is a room):
 *     west front: theatre  | lobby (two storeys, glass roof, clock tower on top) | east front: buffet restaurant          b 1..21
 *     west rear: sports book | casino hall (two storeys, skylights, chandeliers)  | east rear: kitchen                    b 23..52
 *     west back: security, laundry, staff | hotel lobby (desks, the guest lift)   | east back: stores, canteen, dock      b 54..79
 *   above the hotel lobby stands the hotel tower (tower.js): nine floors of rooms, a roof bar. Behind the building (b 81..119): the pool deck (deck.js).
 *   Wings and the back strip are one storey (ceiling plate at y = 8); the lobby and the hall are two (plate at y = 16).
 *
 * Walls are single cells between rooms, so a room's interior is the rectangle between its walls. Every function draws only what lies in its own part of the plan.
 */
import {blockId, put, box, clear, pattern, pillar, chandelier, neon, scatter} from "./kit.js";
import {escalatorId} from "../structures/citybuildings.js";

/** Half width of the building (outer walls at a = -HW and HW), depth (the back wall at b = DEPTH), and the heights of the one and two storey roof plates. */
export const HW = 48, DEPTH = 80, LOW = 8, HIGH = 16;
/** Rooms: interior rectangles [a0, b0, a1, b1] and the y of the plate over them. Each room is one wall cell from its neighbours. */
export const ROOMS = {
  lobby: [-15, 1, 15, 21, HIGH], theatre: [-47, 1, -17, 21, LOW], buffet: [17, 1, 47, 21, LOW],
  hall: [-30, 23, 30, 52, HIGH], sports: [-47, 23, -32, 52, LOW], kitchen: [32, 23, 47, 52, LOW],
  hotel: [-15, 54, 15, 79, LOW], boh_w: [-47, 54, -17, 79, LOW], boh_e: [17, 54, 47, 79, LOW],
};
/** The doorway between the lobby and the hall (a, y range), the entrance doors on the front wall, and the doors between rooms ([room, room, a or b, wall line, axis]). */
export const ARCH = {a0: -9, a1: 9, top: 6};
/** The hotel lift: u of the middle of the cab, v of its back row, the landings (y) it serves above the ground (the first tower floor is at y = LOW) and the step between them. */
export const LIFT = {cu: 0, vBack: 79, step: 4};
/** Hotel floors: the first one's floor y, storey height, count; and the roof. */
export const TOWER = {y0: LOW, storey: 4, floors: 9};
export const roofY = TOWER.y0 + TOWER.storey * TOWER.floors;

/** Pure function. The world rectangle [x0, z0, x1, z1] of a local rectangle in a frame (so a part draws only into the columns it touches). */
export const rectOf = (frame, a0, b0, a1, b1) => frame.worldRect(a0, b0, a1, b1);

/** The materials of the resort: walls, trim, floor, ceiling. */
const M = {wall: "sandstone_brick", trim: "gold_block", floor: "marble_dark", ceil: "plaster_white", pier: "pillar_sandstone_brick"};

/** Command. The shell of every room: walls, floor, ceiling plate, inside cleared. Drawn in two passes (all walls, then all insides) so neighbouring rooms keep their shared walls. */
export function drawShell(f, L, [a0, b0, a1, b1]) {
  const rooms = Object.values(ROOMS).filter(([r0, s0, r1, s1]) => r0 - 1 <= a1 && r1 + 1 >= a0 && s0 - 1 <= b1 && s1 + 1 >= b0);
  for (const [r0, s0, r1, s1, top] of rooms) {
    box(f, r0 - 1, L, s0 - 1, r1 + 1, L, s1 + 1, M.floor);
    for (let y = L + 1; y < L + top; y++) box(f, r0 - 1, y, s0 - 1, r1 + 1, y, s1 + 1, M.wall);
    box(f, r0 - 1, L + top, s0 - 1, r1 + 1, L + top, s1 + 1, M.ceil);
  }
  for (const [r0, s0, r1, s1, top] of rooms) clear(f, r0, L + 1, s0, r1, L + top - 1, s1);
}

/** Command. The front of the building: gold trim, windows, the entrance doors and the marquee over them. */
export function drawFacade(f, L, resort) {
  for (const [a0, a1, top] of [[-HW, -16, LOW], [16, HW, LOW], [-16, 16, HIGH]]) {
    box(f, a0, L + top - 1, 0, a1, L + top - 1, 0, M.trim);
    for (let a = a0 + 2; a <= a1 - 2; a++) if (scatter(a, 0, 7, 9) < 7 && (top === LOW ? a % 6 !== 0 : Math.abs(a) > 11)) box(f, a, L + 3, 0, a, L + top - 3, 0, "glass_tower");
    for (let a = a0; a <= a1; a += 6) if (a !== 0) box(f, a, L + 1, 0, a, L + top - 1, 0, M.pier);
  }
  box(f, -15, L + 2, 0, 15, L + 13, 0, "glass_tower"); // the glass front of the lobby
  for (const a of [-15, -9, -3, 3, 9, 15]) box(f, a, L + 1, 0, a, L + HIGH - 1, 0, M.pier);
  clear(f, -1, L + 1, -1, 1, L + 3, 1);
  f.mb("door_revolving", -1, L + 1, -1, 0, {corner: true}); // a revolving door in the middle of the lobby front (3 x 3 x 3, across the wall line)
  for (const a of [-8, 5]) { clear(f, a, L + 1, 0, a + 3, L + 3, 0); f.mb("door_auto_wide", a, L + 1, 0, 0, {corner: true}); } // and a wide sliding door each side
  f.fill(-15, L + 4, -2, 15, L + 4, -1, blockId(M.trim)); // the canopy over the doors
  for (let a = -14; a <= 14; a += 2) f.set(a, L + 3, -2, blockId("lumen"));
  neon(f, 0, L + 11, -0.6, 0, 22, 3.2, [resort.name.toUpperCase(), "LAS VEGAS", "ALL THE FUN IS PLAY MONEY"], "gold");
  neon(f, -32, L + 6, -0.6, 0, 20, 2, ["SHOWTIME EVERY NIGHT", "THE GRAND TICK THEATRE"], "pink");
  neon(f, 32, L + 6, -0.6, 0, 20, 2, ["BUFFET OPEN ALL DAY", "EAT UNTIL THE CLOCK STRIKES"], "green");
}

/** Command. The lobby: marble chequer floor, columns, a chandelier, palms, the clock and the escalators up to the mezzanine. */
export function drawLobby(f, L) {
  pattern(f, [-15, 1, 15, 21], L, ["tile_white", "marble_dark"], true, 2);
  for (const a of [-12, -6, 6, 12]) for (const b of [4, 14]) pillar(f, a, b, L + 1, L + HIGH - 1);
  chandelier(f, 0, L + HIGH, 9, 4); chandelier(f, -9, L + HIGH, 16, 3); chandelier(f, 9, L + HIGH, 16, 3);
  for (const [a, b] of [[-14, 2], [14, 2], [-14, 20], [14, 20], [0, 20]]) { put(f, a, L + 1, b, "planter_box"); f.set(a, L + 2, b, blockId("palm_leaves")); }
  for (const a of [-4, 4]) { put(f, a, L + 1, 2, "plant_palm"); }
  box(f, -3, L + 1, 6, 3, L + 1, 12, "marble"); f.fill(-2, L + 1, 7, 2, L + 1, 11, blockId("water_8")); // the lobby pool with the clock fountain
  f.fill(0, L + 2, 9, 0, L + 5, 9, blockId("fluted_column")); f.set(0, L + 6, 9, blockId("lumen"));
  for (let a = -12; a <= 12; a += 8) put(f, a, L + 1, 20, "sofa_red", 0);
  f.spawn("gnome", -6, L + 1, 3, {role: "greeter"}); f.spawn("gnome", 6, L + 1, 3, {role: "greeter"});
  put(f, 14, L + 1, 10, "table_console", 3); put(f, 14, L + 2, 10, "plant_orchid"); put(f, -14, L + 1, 10, "table_console", 1); put(f, -14, L + 2, 10, "plant_orchid");
  for (const [a, b] of [[-14, 6], [14, 6], [-14, 16], [14, 16]]) put(f, a, L + 3, b, "clock_light", a < 0 ? 1 : 3);
}

/** The escalators of the lobby: two lanes side by side (a), where their first step stands (b) and how many steps (one block of height each) they climb to the mezzanine plate. */
const ESCALATOR = {lanes: [[-6, "up"], [-5, "down"]], b0: 7, steps: LOW - 1};

/** Command. The mezzanine over the back of the lobby (plate at y = LOW, a glass rail) and the pair of escalators that climb to it from the lobby floor. */
export function drawMezzanine(f, L) {
  const brick = blockId("basalt_brick"), {b0, steps} = ESCALATOR, bPlate = b0 + steps;
  box(f, -15, L + LOW, bPlate, 15, L + LOW, 21, "plaster_white");
  for (const [a, kind] of ESCALATOR.lanes) for (let k = 0; k < steps; k++) {
    if (k) f.fill(a, L + 1, b0 + k, a, L + k, b0 + k, brick);
    f.set(a, L + 1 + k, b0 + k, escalatorId(kind, f.face(2)));
  }
  for (const a of [ESCALATOR.lanes[0][0] - 1, ESCALATOR.lanes[1][0] + 1]) for (let k = 0; k < steps; k++) { f.fill(a, L + 1, b0 + k, a, L + 1 + k, b0 + k, brick); f.set(a, L + 2 + k, b0 + k, blockId("fence")); }
  f.fill(-15, L + LOW + 1, bPlate, 15, L + LOW + 2, bPlate, blockId("glass_tower"), id => id === 0);
  clear(f, ESCALATOR.lanes[0][0], L + LOW + 1, bPlate, ESCALATOR.lanes[1][0], L + LOW + 2, bPlate); // the way off the escalator
  for (const a of [-12, -2, 4, 10]) put(f, a, L + LOW + 1, 20, "sofa_red", 0);
  neon(f, 0, L + LOW + 5, 20.4, 0, 10, 2, ["HIGH LIMIT LOUNGE", "NO LIMITS ON FUN", "NO REAL MONEY"], "cyan");
}

/** Pure function. The arch cut in the wall between lobby and hall (b = 22): a rectangle [a0, y0, a1, y1] of cells to clear. @example archCells(0) // {a0: -9, a1: 9, y0: 1, y1: 6} */
export const archCells = L => ({a0: ARCH.a0, a1: ARCH.a1, y0: L + 1, y1: L + ARCH.top});

/** Command. The wide arch between the lobby and the casino hall, with a gold lintel and a neon sign. */
export function drawArch(f, L) {
  const {a0, a1, y0, y1} = archCells(L);
  clear(f, a0, y0, 22, a1, y1, 22);
  box(f, a0 - 1, y1 + 1, 22, a1 + 1, y1 + 1, 22, M.trim);
  neon(f, 0, y1 + 3, 21.4, 2, 12, 2, ["THE CASINO", "PLAY FOR FUN", "CHIPS ONLY"], "pink");
}

