/**
 * The rooms of Grand Tick (tick.js has the plan): casino hall, sports book, theatre, buffet, kitchen, back of house and the hotel lobby with its lift.
 * Everything is placed from small tables (positions of the tables, islands and rows) so a test can count them and a reader can change them. Frame: a across, b into the building, y up from L.
 */
import {blockId, put, box, clear, pattern, pillar, chandelier, game, neon, scatter} from "./kit.js";
import {drawShaft} from "../elevator/shaft.js";
import {ROOMS, LIFT, TOWER, LOW, HIGH} from "./tick.js";

/** Slot islands in the hall: each island is two columns of machines back to back (west one faces west, east one east). a of the west column, then the rows of b with machines (the cross aisle is left out). */
export const SLOT_ISLANDS = [-28, -21, 20, 27];
export const SLOT_ROWS = [[24, 35], [38, 51]];
/** Table rows of the pit: game, first a of each table (tables are `width` blocks wide along a), the row b (dealer on b - 1, stools on b + 1). */
export const PIT = [
  {kind: "blackjack", b: 28, width: 2, at: [-13, -8, -3, 2, 7, 12]},
  {kind: "roulette", b: 34, width: 2, at: [-11, -1, 9]},
  {kind: "dice", b: 42, width: 4, at: [-12, 8]},
];
/** The wheel of fortune stands at this (a, b); the bar is a ring of counters over this rectangle [a0, b0, a1, b1]; the cashier windows and prize counter sit on row b = CAGE_B. */
export const WHEEL = [0, 38], BAR = [-6, 46, 6, 50], CAGE_B = 24;
export const CAGES = [-9, -8, -7, -6, -5], PRIZES = [5, 6, 7, 8, 9], CLAWS = [-13, -12, 12, 13];

/** Pure function. The machines of the slot islands as [a, b, facing] with facing 3 (west) or 1 (east), and their stools. @example slotCells().length > 150 // true */
export function slotCells() {
  const out = [];
  for (const a0 of SLOT_ISLANDS) for (const [b0, b1] of SLOT_ROWS) for (let b = b0; b <= b1; b++) {
    out.push({a: a0, b, lf: 3, stool: [a0 - 1, b]}, {a: a0 + 1, b, lf: 1, stool: [a0 + 2, b]});
  }
  return out;
}

/** Pure function. The carpet block of a hall cell: red with persian rugs in the pit, purple with blue stripes among the slots, so each zone reads at a glance. @example carpetKey(0, 30) // "carpet_red" */
export function carpetKey(a, b) {
  if (Math.abs(a) <= 15) return (Math.abs(a) % 8 < 2 && b % 8 < 2) ? "rug_persian" : "carpet_red";
  return Math.abs(a) % 7 === 3 ? "carpet_blue" : "carpet_purple";
}

/** Command. The casino hall: carpet, columns, skylights, chandeliers, slot islands, the table pit with dealers, the wheel, the bar, the cage and the prize counter. */
export function drawHall(f, L) {
  const [a0, b0, a1, b1] = ROOMS.hall;
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) f.set(a, L + 1, b, blockId(carpetKey(a, b)));
  for (const a of [-30, -15, 0, 15, 30]) for (const b of [23, 37, 52]) if (Math.abs(a) < 30 || b !== 37) pillar(f, a, b, L + 1, L + HIGH - 1);
  for (let a = -24; a <= 24; a += 6) for (let b = 28; b <= 48; b += 10) { box(f, a - 1, L + HIGH, b - 1, a + 1, L + HIGH, b + 1, "glass_tower"); chandelier(f, a, L + HIGH, b, 3 + scatter(a, b, 5, 2)); }
  for (const {a, b, lf, stool} of slotCells()) { game(f, a, L + 1, b, "slots", lf); put(f, stool[0], L + 1, stool[1], "stool_bar_black"); }
  for (const t of PIT) for (const a of t.at) {
    for (let w = 0; w < t.width; w++) game(f, a + w, L + 1, t.b, t.kind, 2);
    for (let w = 0; w < t.width; w += t.width > 2 ? 2 : 1) put(f, a + w, L + 1, t.b + 1, "stool_bar_black");
    f.spawn("gnome", a + t.width / 2, L + 1, t.b - 1, {role: "croupier"});
  }
  game(f, WHEEL[0], L + 1, WHEEL[1], "wheel", 2); put(f, WHEEL[0] - 1, L + 1, WHEEL[1] + 2, "stool_bar_black"); put(f, WHEEL[0] + 1, L + 1, WHEEL[1] + 2, "stool_bar_black");
  drawBar(f, L);
  for (const a of CAGES) game(f, a, L + 1, CAGE_B, "cage", 2);
  for (const a of PRIZES) game(f, a, L + 1, CAGE_B, "prizes", 2);
  for (const a of CLAWS) game(f, a, L + 1, CAGE_B, "claw", 2);
  f.spawn("gnome", -7, L + 1, CAGE_B - 1, {role: "cashier"}); f.spawn("gnome", 7, L + 1, CAGE_B - 1, {role: "prize clerk"});
  f.spawn("gnome", 0, L + 1, 44, {role: "security"}); f.spawn("gnome", -17, L + 1, 30, {role: "tourist"}); f.spawn("gnome", 14, L + 1, 36, {role: "high roller"}); f.spawn("gnome", -3, L + 1, 30, {role: "card sharp"});
  neon(f, 0, L + 13, 23.5, 2, 16, 2.4, ["PLAY MONEY ONLY", "HOUSE EDGE ON EVERY SIGN", "TAKE A BREAK ANY TIME"], "green");
  neon(f, 0, L + 13, 51.4, 0, 16, 2.4, ["LAS VEGAS", "CHIPS FOR COINS AT THE CAGE", "THIS IS A GAME FOR FUN"], "gold");
  for (const [a, b] of [[-26, 30], [26, 30], [-26, 46], [26, 46]]) neon(f, a, L + 6, b, a < 0 ? 1 : 3, 4, 1.2, ["WIN", "SPIN", "PLAY"], "pink");
}

/** Command. The bar: a rim of counters with stools outside, a back shelf, a bartender, a lit sign. */
function drawBar(f, L) {
  const [a0, b0, a1, b1] = BAR;
  for (let a = a0; a <= a1; a++) for (const b of [b0, b1]) put(f, a, L + 1, b, a % 2 ? "counter_black" : "counter_oak", b === b0 ? 0 : 2);
  for (let b = b0 + 1; b < b1; b++) for (const a of [a0, a1]) put(f, a, L + 1, b, "counter_black", a === a0 ? 3 : 1);
  for (let a = a0 + 1; a < a1; a += 2) { put(f, a, L + 1, b0 - 1, "stool_bar_steel"); put(f, a, L + 1, b1 + 1, "stool_bar_steel"); }
  for (let b = b0 + 1; b < b1; b += 2) { put(f, a0 - 1, L + 1, b, "stool_bar_steel"); put(f, a1 + 1, L + 1, b, "stool_bar_steel"); }
  for (let a = a0 + 1; a < a1; a++) f.set(a, L + 1, b0 + 1, blockId("bookshelf"));
  f.set(0, L + 1, 48, blockId("lumen")); f.spawn("gnome", 2, L + 1, 48, {role: "bartender"});
  neon(f, 0, L + 5, b0, 0, 8, 1.5, ["THE TICKING BAR", "FRUIT PUNCH"], "pink");
}

/** Command. The doorways between rooms: wide arches cut through the walls (a wall along a at b, or along b at a). */
export function drawDoorways(f, L) {
  const arch = (a0, b0, a1, b1, top = 4) => clear(f, a0, L + 1, b0, a1, L + top, b1);
  arch(-9, 22, 9, 22, 6); // lobby to hall (tick.js drawArch adds the lintel)
  arch(-16, 9, -16, 11); arch(16, 9, 16, 11); // lobby to theatre and buffet
  arch(-31, 30, -31, 32); // hall to sports book
  arch(31, 28, 31, 30); // hall to kitchen
  arch(38, 22, 40, 22); // buffet to kitchen
  arch(-4, 53, 4, 53, 5); // hall to hotel lobby
  arch(-24, 53, -22, 53); arch(38, 53, 40, 53); // hall to back of house
  arch(16, 70, 16, 72); arch(-16, 70, -16, 72); // hotel lobby to staff
}

/** Command. The sports book: a wall of screens, rows of seats, tables, betting windows. */
export function drawSports(f, L) {
  const [a0, b0, a1, b1] = ROOMS.sports;
  pattern(f, [a0, b0, a1, b1], L + 1, ["carpet_blue", "carpet_blue", "carpet_gray"]);
  for (let b = 25; b <= 49; b += 3) { game(f, a0, L + 3, b, "board", 1); game(f, a0, L + 4, b, "board", 1); }
  for (let b = 25; b <= 49; b += 3) for (const a of [-44, -41]) put(f, a, L + 1, b, "armchair_gray", 3);
  for (let b = 26; b <= 50; b += 6) put(f, -39, L + 1, b, "table_side_black");
  for (const b of [40, 42, 44]) game(f, -34, L + 1, b, "cage", 3);
  f.spawn("gnome", -35, L + 1, 42, {role: "bookmaker"});
  neon(f, -46.4, L + 6, 38, 1, 12, 1.4, ["TODAY'S RACES", "GNOME DERBY 3:15", "PLAY MONEY ONLY"], "cyan");
}

/** Command. The theatre: a raised stage with red curtains and lights on the west wall, rows of cushion seats with an aisle. */
export function drawTheatre(f, L) {
  pattern(f, [-47, 1, -17, 21], L + 1, ["carpet_red", "carpet_red", "carpet_purple"]);
  box(f, -47, L + 1, 2, -43, L + 1, 20, "oak_planks");
  for (let b = 3; b <= 19; b += 2) f.set(-46, L + 2, b, blockId("curtain_red")), f.set(-46, L + 3, b, blockId("curtain_red")), f.set(-46, L + 4, b, blockId("curtain_red"));
  for (const b of [4, 10, 16]) for (const a of [-45, -42]) f.set(a, L + LOW - 1, b, blockId("lumen"));
  for (let a = -39; a <= -19; a += 2) for (let b = 3; b <= 19; b++) if (b < 10 || b > 12) put(f, a, L + 1, b, "chair_cushion_red", 3);
  for (const b of [3, 19]) put(f, -42, L + 2, b, "speaker_box", 1);
  f.spawn("gnome", -45, L + 2, 11, {role: "singer"}); f.spawn("gnome", -44, L + 2, 6, {role: "showgnome"}); f.spawn("gnome", -44, L + 2, 16, {role: "showgnome"});
  neon(f, -46.4, L + 6, 11, 1, 14, 1.8, ["THE GRAND TICK THEATRE", "TONIGHT: THE SHOW", "SHOWGNOMES AND SONG"], "pink");
}

/** Command. The buffet: counters of dishes with a chef, round tables and chairs, a coffee station. */
export function drawBuffet(f, L) {
  pattern(f, [17, 1, 47, 21], L + 1, ["carpet_white", "carpet_yellow"], true, 3);
  for (let a = 21; a <= 43; a++) put(f, a, L + 1, 4, a % 4 === 0 ? "counter_drawers_oak" : "counter_oak", 2);
  for (let a = 22; a <= 42; a += 4) { f.set(a, L + 2, 4, blockId("watermelon")); put(f, a + 1, L + 2, 4, "microwave", 2); put(f, a + 2, L + 2, 4, "coffee_machine", 2); }
  for (let a = 22; a <= 42; a += 10) f.spawn("gnome", a, L + 1, 2, {role: "chef"});
  for (let a = 21; a <= 45; a += 6) for (let b = 9; b <= 18; b += 4) { put(f, a, L + 1, b, "table_round_white"); for (const [da, db] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) put(f, a + da, L + 1, b + db, "chair_dining_rattan", db ? (db > 0 ? 0 : 2) : (da > 0 ? 3 : 1)); }
  neon(f, 32, L + 5, 1.6, 2, 12, 1.4, ["THE ALL DAY BUFFET", "SOUP  SALAD  PIE"], "green");
}

/** Command. The kitchen: counters, stoves, fridges, sinks, a range hood and the cooks. */
export function drawKitchen(f, L) {
  pattern(f, [32, 23, 47, 52], L, ["tile_white", "tile_checker"], false);
  for (let b = 25; b <= 49; b += 6) { for (let a = 35; a <= 44; a++) put(f, a, L + 1, b, a % 3 ? "counter_white" : "stove", 0); f.spawn("gnome", 40, L + 1, b + 1, {role: "cook"}); }
  for (let b = 24; b <= 50; b += 2) { put(f, 47, L + 1, b, b % 4 ? "fridge" : "sink_kitchen_white", 3); put(f, 32, L + 1, b, "cabinet_wall_white", 1); }
  put(f, 40, L + 1, 22 + 1, "kitchen_island");
}

/** Command. The hotel lobby: reception desks, a clerk, sofas and plants, the guest lift. Its landing opens onto the front of the lift at b = vBack - 3. */
export function drawHotelLobby(f, L) {
  pattern(f, [-15, 54, 15, 79], L, ["marble", "marble_dark"], true, 2);
  for (const a of [-12, -11, -10, -9, -8, -7, -6, -5, -4, 4, 5, 6, 7, 8, 9, 10, 11, 12]) put(f, a, L + 1, 59, "counter_oak", 0);
  for (const a of [-8, 8]) { f.spawn("gnome", a, L + 1, 60, {role: "desk clerk"}); put(f, a, L + 2, 59, "coffee_machine", 0); }
  for (const a of [-12, 12]) for (const b of [64, 70]) { put(f, a, L + 1, b, "sofa_cream", a < 0 ? 1 : 3); put(f, a + (a < 0 ? 2 : -2), L + 1, b, "table_coffee_glass"); }
  for (const [a, b] of [[-14, 55], [14, 55], [-14, 77], [14, 77]]) { put(f, a, L + 1, b, "planter_box"); f.set(a, L + 2, b, blockId("palm_leaves")); }
  for (let a = -13; a <= 13; a += 6) chandelier(f, a, L + LOW, 66, 2);
  neon(f, 0, L + 6, 54.4, 2, 12, 1.4, ["HOTEL RECEPTION", "ROOMS 11 TO 95", "LIFT TO ALL FLOORS"], "gold");
  drawLift(f, L);
}

/** Command. The guest lift: the shaft through the hotel (landings every storey from the lobby floor to the roof) with the unused landing at y = 4 walled over. */
export function drawLift(f, L) {
  const count = (TOWER.y0 + TOWER.storey * TOWER.floors) / LIFT.step, pier = blockId("pillar_sandstone_brick");
  drawShaft(f, {cu: LIFT.cu, vBack: LIFT.vBack, L, step: LIFT.step, count, pier});
  const vFront = LIFT.vBack - 2, y = L + LIFT.step; // the landing at y = 4 lies inside the ground floor ceiling: no door there
  f.fill(LIFT.cu - 1, y + 1, vFront, LIFT.cu + 1, y + 2, vFront, pier);
  f.set(LIFT.cu, y + 3, vFront, pier); f.set(LIFT.cu + 2, y + 1, vFront - 1, 0);
}

/** Command. Staff rooms: security (a screen wall and desks), laundry (rows of washing machines), the staff room, stores and the loading dock. */
export function drawBackOfHouse(f, L) {
  // partitions
  box(f, -47, L + 1, 65, -33, L + LOW - 1, 65, "plaster_gray"); box(f, -32, L + 1, 54, -32, L + LOW - 1, 79, "plaster_gray");
  box(f, 32, L + 1, 54, 32, L + LOW - 1, 79, "plaster_gray");
  clear(f, -32, L + 1, 58, -32, L + 3, 59); clear(f, -32, L + 1, 70, -32, L + 3, 71); clear(f, 32, L + 1, 60, 32, L + 3, 62);
  f.mb("door_iron", -32, L + 1, 58, 1, {corner: true});
  pattern(f, [-47, 54, -17, 79], L, ["concrete", "concrete_dark"], true, 4);
  for (let a = -45; a <= -35; a += 2) { put(f, a, L + 1, 55, "desk_pc_white", 2); put(f, a, L + 1, 57, "chair_office_black", 0); }
  for (let a = -46; a <= -34; a += 2) put(f, a, L + 3, 54, "tv_wall", 2);
  f.spawn("gnome", -40, L + 1, 60, {role: "security"}); f.spawn("gnome", -36, L + 1, 60, {role: "security"});
  for (let a = -46; a <= -34; a += 3) for (const b of [67, 70, 73]) put(f, a, L + 1, b, "washing_machine", 2);
  for (let a = -46; a <= -34; a += 4) put(f, a, L + 1, 78, "laundry_basket");
  f.spawn("gnome", -40, L + 1, 76, {role: "laundry"});
  for (const [a, b] of [[-28, 56], [-24, 56], [-20, 56], [-28, 62], [-24, 62]]) { put(f, a, L + 1, b, "table_dining_white"); put(f, a, L + 1, b + 1, "chair_office_teal", 0); }
  put(f, -17, L + 1, 78, "fridge", 3); put(f, -17, L + 1, 76, "coffee_machine", 3); put(f, -17, L + 1, 74, "microwave", 3);
  f.spawn("gnome", -26, L + 1, 60, {role: "staff"});
  for (let b = 55; b <= 77; b += 4) for (let a = 18; a <= 30; a += 4) put(f, a, L + 1, b, b % 8 === 3 ? "rack_bay_boxes" : "rack_bay_stock", 0);
  for (let a = 34; a <= 46; a += 3) put(f, a, L + 1, 78, "pallet_loaded");
  clear(f, 38, L + 1, 80, 41, L + 3, 80); f.mb("door_auto_wide", 38, L + 1, 80, 2, {corner: true});
  f.spawn("gnome", 40, L + 1, 76, {role: "dock hand"});
}
