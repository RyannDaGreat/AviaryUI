/**
 * The terminal: a long hall with a taller central concourse, a glass curtain wall on both sides, a covered entrance on the landside, four gates with boarding walkways to the apron, a
 * check-in hall in the west wing, a cafe and a shop in the east wing and a lounge with seats along the airside glass. The inside is furnished with the furniture sets (furniture/place.js,
 * furniture/sets.js). Every function draws into a frame (local u, v, y at pad level `L`), clipped to the column being generated.
 */
import {B} from "./blocks.js";
import {TERMINAL, GATES} from "./layout.js";
import {SIGNS, departuresBoard} from "./lore.js";
import {put} from "../furniture/place.js";
import {signPost, sized} from "./draw.js";

/** Terminal numbers: the pier spacing along the glass walls, the height of the plaster base course, the entrance's half width, the canopy's depth. */
const PIER = 6, BASE = 1, ENTRANCE_HALF = 3, CANOPY = 4;
/** The boarding walkway: half width inside, and height inside. */
const WALK_HALF = 1, WALK_HEIGHT = 3;

/** Command. One long wall of the terminal along u at `v`: a base course, glass between plaster piers, and a band at the top. `open` lists [u0, u1] gaps that stay air (doors). */
function glassWall(f, L, v, open = []) {
  const {u0, u1, wall} = TERMINAL;
  f.fill(u0, L + 1, v, u1, L + BASE, v, B.chalk_brick);
  f.fill(u0, L + BASE + 1, v, u1, L + wall - 1, v, B.glass_blue);
  f.fill(u0, L + wall, v, u1, L + wall, v, B.plaster_white);
  for (let u = u0; u <= u1; u += PIER) f.fill(u, L + 1, v, u, L + wall, v, B.plaster_white);
  for (const [a, b] of open) f.fill(a, L + 1, v, b, L + wall - 1, v, 0);
}

/** Command. The shell: floor, walls, roofs, the raised hall with its clerestory, the entrance with a canopy and the gate openings. */
export function drawShell(f, L) {
  const {u0, u1, v0, v1, wall, hall, hallHalf} = TERMINAL, roof = L + wall + 1, top = roof + hall;
  f.fill(u0, L + 1, v0, u1, top + 1, v1, 0); // clear the volume (the walls are written after)
  f.fill(u0, L, v0, u1, L, v1, B.polished);
  glassWall(f, L, v0, [[-ENTRANCE_HALF, ENTRANCE_HALF]]);
  glassWall(f, L, v1, GATES.u.map(g => [g - WALK_HALF, g + WALK_HALF]));
  for (const u of [u0, u1]) { f.fill(u, L + 1, v0, u, L + wall, v1, B.plaster_white); for (let v = v0 + 3; v < v1 - 1; v += 6) f.fill(u, L + 3, v, u, L + 4, v + 1, B.glass_blue); }
  f.fill(u0, roof, v0, u1, roof, v1, B.slate_tile); // the roof of the wings
  f.fill(-hallHalf, roof, v0, hallHalf, roof, v1, 0); // the hall rises through it
  f.fill(-hallHalf, roof + 1, v0, hallHalf, top - 1, v0, B.glass_blue); f.fill(-hallHalf, roof + 1, v1, hallHalf, top - 1, v1, B.glass_blue); // the clerestory
  for (const u of [-hallHalf, hallHalf]) f.fill(u, roof, v0, u, top, v1, B.plaster_white);
  for (let u = -hallHalf + 4; u < hallHalf; u += 4) { f.fill(u, roof + 1, v0, u, top - 1, v0, B.plaster_white); f.fill(u, roof + 1, v1, u, top - 1, v1, B.plaster_white); }
  f.fill(-hallHalf, top, v0, hallHalf, top, v1, B.slate_tile);
  f.fill(-hallHalf, top + 1, v0, hallHalf, top + 1, v0, B.plaster_white); f.fill(-hallHalf, top + 1, v1, hallHalf, top + 1, v1, B.plaster_white); // a parapet
  f.fill(-ENTRANCE_HALF - 2, L + wall, v0 - CANOPY, ENTRANCE_HALF + 2, L + wall, v0 - 1, B.plaster_white); // the canopy
  for (const u of [-ENTRANCE_HALF - 2, ENTRANCE_HALF + 2]) f.fill(u, L + 1, v0 - CANOPY, u, L + wall - 1, v0 - CANOPY, B.iron_plate);
  for (let u = -ENTRANCE_HALF; u <= ENTRANCE_HALF; u += 2) f.set(u, L + wall - 1, v0 - 2, B.lantern); // lamps under it glow at night
  for (let u = -hallHalf + 2; u <= hallHalf - 2; u += 4) for (const v of [-70, -62]) f.set(u, top - 1, v, B.hang_lantern); // lamps in the hall
  for (let u = u0 + 6; u < u1; u += 12) for (const v of [-74, -66, -58]) if (Math.abs(u) > hallHalf) f.set(u, roof - 1, v, B.hang_lantern);
}

/** Command. The boarding walkway of a gate: a covered corridor from the terminal's glass wall onto the apron. Open at both ends. */
export function drawWalkway(f, L, u) {
  const {v1} = TERMINAL, {bridgeV0, bridgeV1} = GATES, h = L + WALK_HEIGHT;
  f.fill(u - WALK_HALF - 1, L + 1, v1 + 1, u + WALK_HALF + 1, h + 1, bridgeV1, B.hull_snow);
  f.fill(u - WALK_HALF, L + 1, v1 + 1, u + WALK_HALF, h, bridgeV1, 0);
  f.fill(u - WALK_HALF, L, v1 + 1, u + WALK_HALF, L, bridgeV1, B.hull_plate);
  for (let v = v1 + 2; v < bridgeV1; v += 3) { f.set(u - WALK_HALF - 1, L + 2, v, B.glass_blue); f.set(u + WALK_HALF + 1, L + 2, v, B.glass_blue); }
  f.fill(u - WALK_HALF, h, bridgeV1 - 1, u + WALK_HALF, h, B.hull_plate);
  f.set(u, h, bridgeV0 + 3, B.hang_lantern);
  f.fill(u - WALK_HALF - 1, L, bridgeV1 + 1, u - WALK_HALF - 1, L, bridgeV1 + 1, B.hull_dark); f.fill(u + WALK_HALF + 1, L, bridgeV1 + 1, u + WALK_HALF + 1, L, bridgeV1 + 1, B.hull_dark);
}

/** Command. Rugs of the zones: a grey carpet in the check-in hall, a blue one in the lounge and the cafe. */
function drawFloors(f, L) {
  const {v0, v1} = TERMINAL;
  f.fill(-43, L, v0 + 1, -15, L, v1 - 1, B.carpet_gray);
  f.fill(15, L, v0 + 1, 43, L, v1 - 1, B.carpet_blue);
  f.fill(-13, L, -63, 13, L, -63, B.tile_checker); f.fill(-13, L, -69, 13, L, -69, B.tile_checker); // two bands of tile across the concourse
}

/** Command. The check-in hall in the west wing: two banks of desks with tills and belts, staff chairs, bags and trolleys, the sign over the desks. */
function drawCheckIn(f, L) {
  const y = L + 1, v = -72;
  for (const [a, b] of [[-41, -33], [-29, -21]]) {
    for (let u = a; u <= b; u++) { put(f, u, y, v, "counter_white", 2); put(f, u, y, v - 1, "checkout_belt", 2); }
    for (let u = a + 1; u <= b; u += 3) { put(f, u, y + 1, v, "checkout_till", 2); put(f, u, y, v - 2, "chair_office_blue", 2); }
  }
  f.prop("textplane", -31, L + 4.6, -77, sized({text: SIGNS.checkin, rot: f.face(2), w: 9, h: 2.4, style: "sign"}));
  for (const [u, vv] of [[-42, -66], [-38, -64], [-34, -66], [-22, -64], [-18, -66]]) put(f, u, y, vv, "trunk");
  for (const u of [-40, -36, -32]) put(f, u, y, -60, "shopping_trolley", 0);
  for (const [u, vv] of [[-43, -76], [-15, -76], [-43, -56], [-15, -56]]) put(f, u === -15 ? u - 1 : u + 1, y, vv, "plant_ficus");
  for (const u of [-39, -27]) put(f, u, y, -66, "rug_stripe");
}

/** Command. The concourse: seating islands, the information counter, plants, a clock, and the board of arrivals and departures. */
function drawConcourse(f, L, seed) {
  const y = L + 1;
  for (const [u, v] of [[-10, -60], [-6, -60], [6, -60], [10, -60]]) { put(f, u, y, v, "bench_cushion", 2); put(f, u, y, v + 2, "bench_cushion", 0); }
  for (const u of [-3, -2, -1, 0, 1, 2, 3]) put(f, u, y, -66, "counter_oak", 2);
  put(f, 0, y + 1, -66, "checkout_till", 2);
  for (const u of [-12, 12]) { put(f, u, y, -76, "plant_palm"); put(f, u, y, -56, "plant_palm"); }
  put(f, -9, L + 6, -77, "clock_light", 2); put(f, 9, L + 6, -77, "clock_light", 2);
  const pages = departuresBoard(seed);
  f.prop("textplane", 0, L + 9, -77, sized({texts: pages, rot: f.face(2), w: 14, h: 4.2, style: "screen"}));
  f.prop("textplane", 0, L + 9, -55, sized({texts: pages, rot: f.face(0), w: 14, h: 4.2, style: "screen"}));
  f.prop("textplane", 0, L + 5, -63, sized({text: SIGNS.arrivals, rot: f.face(0), w: 5, h: 1.4, style: "sign"}));
  for (const u of [-6, 6]) for (const v of [-74, -58]) put(f, u, y, v, "plant_ficus");
}

/** Command. The lounge along the airside glass: rows of seats facing the planes, the gate signs and the gate desks. */
function drawLounge(f, L) {
  const y = L + 1;
  for (const g of GATES.u) {
    for (let u = g - 5; u <= g + 5; u += 2) if (Math.abs(u - g) > 1) { put(f, u, y, -57, "bench_cushion", 2); put(f, u, y, -59, "bench_cushion", 2); }
    put(f, g - 2, y, -57, "armchair_blue", 2); put(f, g + 2, y, -57, "armchair_blue", 2);
    put(f, g - 1, y, -58, "counter_white", 0); put(f, g + 1, y, -58, "counter_white", 0); put(f, g + 1, y + 1, -58, "checkout_till", 0);
    f.prop("textplane", g, L + 4.4, -54.5, sized({text: SIGNS.gates(GATES.u.indexOf(g) + 1), rot: f.face(0), w: 3.2, h: 1.4, style: "sign"}));
  }
  for (const u of [-42, 42]) put(f, u, y, -57, "plant_monstera");
}

/** Command. The cafe: a counter with a coffee machine and a fridge, stools, round tables with chairs, a palm. */
function drawCafe(f, L) {
  const y = L + 1;
  f.fill(29, L + 1, -77, 29, L + 3, -68, B.glass); // a glass partition from the shop
  for (let u = 31; u <= 41; u++) put(f, u, y, -70, "counter_oak", 2);
  put(f, 33, y + 1, -70, "coffee_machine", 2); put(f, 37, y + 1, -70, "coffee_machine", 2);
  for (const u of [31, 33, 35]) put(f, u, y, -76, "fridge", 2);
  put(f, 39, y, -76, "stove", 2); put(f, 41, y, -76, "cabinet_wall_oak", 2);
  for (let u = 32; u <= 40; u += 2) put(f, u, y, -69, "stool_bar_steel");
  for (const [u, v] of [[32, -63], [37, -63], [32, -59], [38, -59]]) { put(f, u, y, v, "table_round_white"); put(f, u - 1, y, v, "chair_white", 1); put(f, u + 1, y, v, "chair_white", 3); }
  put(f, 42, y, -66, "plant_palm"); put(f, 42, y, -76, "plant_ficus");
  f.set(36, L + 5, -72, B.hang_lantern);
}

/** Command. The shop: shelves along the back wall, goods stands, a counter with the till, a rack of bags. */
function drawShop(f, L) {
  const y = L + 1;
  for (let u = 16; u <= 27; u++) { put(f, u, y, -76, "shelf_cubes_white", 2); }
  for (const u of [17, 20, 23, 26]) { put(f, u, y, -73, u % 2 ? "goods_toys" : "goods_mugs"); put(f, u, y, -64, "rack_bay_boxes"); }
  put(f, 18, y, -68, "goods_plants"); put(f, 21, y, -68, "goods_candles"); put(f, 24, y, -68, "goods_towels");
  for (let u = 17; u <= 21; u++) put(f, u, y, -62, "counter_white", 0);
  put(f, 19, y + 1, -62, "checkout_till", 0);
  put(f, 27, y, -60, "aisle_sign_1");
  f.set(22, L + 5, -70, B.hang_lantern);
}

/**
 * Command. The people of the terminal: a gate agent at each of the first two gates, passengers waiting in the lounge and the check-in queue, the check-in clerk, the cafe keeper and the shop keeper.
 * Traders have a shop theme (airport/shops.js) so the player can trade with them; everyone else is a plain gnome.
 */
function drawPeople(f, L) {
  const y = L + 1;
  f.spawn("gnome", 35, y, -72, {shop: "airport_cafe"});
  f.spawn("gnome", 19, y, -64, {shop: "airport_gifts"});
  f.spawn("gnome", -37, y, -74, {role: "check-in clerk"});
  f.spawn("gnome", -25, y, -74, {role: "check-in clerk"});
  f.spawn("gnome", GATES.u[0], y, -59, {role: "gate agent"});
  f.spawn("gnome", GATES.u[1], y, -59, {role: "gate agent"});
  for (const [u, v] of [[-32, -68], [-30, -68], [-24, -68], [-26, -70], [-28, -62], [-8, -62], [8, -62], [-27, -58], [26, -58], [32, -61]]) f.spawn("gnome", u, y, v, {role: "passenger"});
}

/** Command. Draws the whole terminal: shell, walkways, floors, rooms, people and the sign on the forecourt side. */
export function drawTerminal(f, L, seed) {
  drawShell(f, L);
  for (const u of GATES.u) drawWalkway(f, L, u);
  drawFloors(f, L);
  drawCheckIn(f, L);
  drawConcourse(f, L, seed);
  drawLounge(f, L);
  drawCafe(f, L);
  drawShop(f, L);
  drawPeople(f, L);
  signPost(f, L, ENTRANCE_HALF + 4, TERMINAL.v0 - CANOPY - 2, 0, "DEPARTURES\nENTER HERE", 4, 1.6);
}
