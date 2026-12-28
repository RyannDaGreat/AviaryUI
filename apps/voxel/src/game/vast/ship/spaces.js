/**
 * The ship's special spaces, each built by hand: the bridge on top of the saucer, the Lantern (a glass lounge under it), engineering with
 * the drive core, the hangar and its shuttle. Each `draw*` cuts its space into the solid hull, furnishes it and returns its room record
 * (name, inner box, a cell to stand in, spots for the crew).
 */
import {ID} from "../../blocks.js";
import {d8} from "../kit.js";
import {partId} from "./rooms.js";
import {inTube} from "./hull.js";
import {SAUCER, BRIDGE, LANTERN, HULL, HULL_DECKS, ENGINE, HANGAR, SHUTTLE, AIR, ROOM_NAMES} from "./layout.js";

const CV = SAUCER.cv;
/** Bridge: the front arc (cells this far ahead of the middle and more) has three rows of window; the side windows are one row. */
const BRIDGE_FRONT = -4, BRIDGE_SIDE_ROW = 2;
/** Radius of the skylight in the bridge roof, and of the ring of ceiling lights. */
const SKYLIGHT = 3, BRIDGE_LIGHT_RING = 7;
/** Engineering consoles along the walls (v), the drive desks by the core (u, v). */
const ENGINE_CONSOLES = [9, 13, 23, 27], DRIVE_DESKS = [[-3, 9], [3, 9]];
/** Hangar floor guide lights: the rows (|u|) and the step along them. */
const GUIDE_U = 6, GUIDE_STEP = 3;
/** Every so many cells a light in a ring or a lattice. */
const LIGHT_EVERY = 3;

/** Pure function. A room record. */
const record = (type, box, hRange, at, spots) => ({type, key: type, name: ROOM_NAMES[type], box, hRange, at, spots, f: hRange[0] - 1});

/**
 * Command. The bridge: window arc ahead, the captain's seat in the middle, two front stations, side and aft consoles, a skylight.
 *
 * @param {object} g - grid
 * @returns {object} room
 */
export function drawBridge(g) {
  const {f, R, roof} = BRIDGE, top = f + AIR + 1;
  for (let sv = -R; sv <= R; sv++) for (let su = -R; su <= R; su++) {
    const r = d8(su, sv), v = CV + sv;
    if (r <= R - 1) { g.set(su, f, v, ID.terrazzo); for (let h = f + 1; h <= top; h++) g.set(su, h, v, 0); }
    else if (r <= R) for (let h = f + 2; h <= top; h++) if (sv <= BRIDGE_FRONT || (h === f + BRIDGE_SIDE_ROW + 1 && sv < R - 4)) g.set(su, h, v, ID.glass);
    if (r <= SKYLIGHT) { g.set(su, roof, v, ID.glass); g.set(su, roof + 1, v, ID.glass); }
    else if (r > BRIDGE_LIGHT_RING - 1 && r <= BRIDGE_LIGHT_RING && (su + sv) % LIGHT_EVERY === 0) g.set(su, roof, v, ID.hull_lit);
  }
  const put = (su, sv, key, facing = 0) => g.set(su, f + 1, CV + sv, partId(key, facing));
  put(0, -1, "armchair_gray"); put(-2, -1, "chair_office_teal");
  for (const u of [-4, -3, 3, 4]) put(u, -8, "hull_console");
  put(-3, -7, "chair_office_teal"); put(3, -7, "chair_office_teal");
  for (const s of [-1, 1]) for (const sv of [-2, 0, 2]) put(s * 10, sv, "hull_console");
  for (const u of [-6, -5, 5, 6]) put(u, 7, "hull_console");
  put(2, 4, "hull_panel"); // the rail behind the ladder up from the saucer
  const at = (su, sv) => [su, f + 1, CV + sv];
  return record("bridge", [-(R - 2), CV - (R - 2), R - 2, CV + R - 2], [f + 1, top], at(0, 6),
    {captain: [at(1, -1)], work: [at(-4, -7), at(4, -7), at(-9, -2), at(9, -2), at(-9, 2), at(9, 2), at(-5, 6), at(5, 6)], rest: [at(-3, 3)]});
}

/**
 * Command. The Lantern: a glass octagon under the saucer, a glass floor in the middle, sofas looking out on four sides.
 *
 * @param {object} g - grid
 * @returns {object} room
 */
export function drawLantern(g) {
  const {f, R, ceil, glass} = LANTERN;
  for (let sv = -R; sv <= R; sv++) for (let su = -R; su <= R; su++) {
    const r = d8(su, sv), v = CV + sv;
    if (r <= glass) for (const [h] of [[f], ...LANTERN.under]) g.set(su, h, v, ID.glass);
    else if (r <= R - 1) g.set(su, f, v, ID.terrazzo);
    for (let h = f + 1; h < ceil; h++) if (r <= R - 1) g.set(su, h, v, 0); else if (r <= R) g.set(su, h, v, ID.glass);
    if (r > BRIDGE_LIGHT_RING - 1 && r <= BRIDGE_LIGHT_RING && (su + sv) % LIGHT_EVERY === 0) g.set(su, ceil, v, ID.hull_lit);
    const [h32, r32] = LANTERN.under[1];
    if (r > glass + 2 && r <= r32 && (su + sv) % 2 === 0) g.set(su, h32, v, ID.hull_lit);
  }
  for (let h = f + 1; h < ceil; h++) g.set(-2, h, CV - 4, ID.hull_panel); // the post the ladder well's ladder climbs past
  const sofa = (cells, facing) => cells.forEach(([su, sv], i) => g.set(su, f + 1, CV + sv, partId(["sofa_gray_end_l", "sofa_gray_mid", "sofa_gray_end_r"][i], facing)));
  sofa([[-1, -8], [0, -8], [1, -8]], 0); sofa([[1, 8], [0, 8], [-1, 8]], 2); sofa([[8, -1], [8, 0], [8, 1]], 1); sofa([[-8, 1], [-8, 0], [-8, -1]], 3);
  const at = (su, sv) => [su, f + 1, CV + sv];
  return record("lantern", [-(R - 2), CV - (R - 2), R - 2, CV + R - 2], [f + 1, ceil - 1], at(0, 5), {rest: [at(3, -3), at(-3, 3), at(3, 3), at(-4, 0), at(5, 0)]});
}

/**
 * Command. Engineering: three decks tall between its walls, the drive core rising through the middle, galleries with rails at the two upper
 * deck heights, consoles along the walls and two drive desks by the core.
 *
 * @param {object} g - grid
 * @returns {object} room
 */
export function drawEngineering(g) {
  const {v0, v1, core, coreR, galleries, gallIn, walk} = ENGINE, low = HULL_DECKS[0].f, high = HULL_DECKS[2].f + AIR;
  const gallery = (u, v) => Math.abs(u) >= gallIn || v <= v0 + walk || v >= v1 - walk;
  const reach = HULL.r;
  for (let v = v0; v <= v1; v++) for (let u = -reach; u <= reach; u++) for (let h = low + 1; h <= high; h++) {
    if (!inTube(u, h)) continue;
    const wall = v === v0 || v === v1, door = HULL_DECKS.some(d => h > d.f && h <= d.f + AIR) && Math.abs(u) <= 1;
    g.set(u, h, v, wall && !door ? ID.hull_panel : 0);
  }
  for (let v = v0 + 1; v < v1; v++) for (let u = -reach; u <= reach; u++) {
    if (inTube(u, low + 1)) g.set(u, low, v, ID.hull_floor);
    if (inTube(u, high)) g.set(u, high + 1, v, (u % LIGHT_EVERY === 0 && v % LIGHT_EVERY === 0) ? ID.hull_lit : ID.hull_panel);
    for (const gh of galleries) {
      if (!inTube(u, gh + 1) || !gallery(u, v)) continue;
      g.set(u, gh, v, ID.hull_floor);
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([du, dv]) => !gallery(u + du, v + dv) && v + dv > v0 && v + dv < v1);
      if (edge) g.set(u, gh + 1, v, ID.pane_clear);
    }
  }
  for (let h = 1; h <= HULL.ch * 2 - 1; h++) for (let v = core - coreR - 1; v <= core + coreR + 1; v++) for (let u = -coreR - 1; u <= coreR + 1; u++) {
    const r = d8(u, v - core);
    if (r <= coreR) g.set(u, h, v, ID.core_glow);
    else if (r <= coreR + 1 && (galleries.includes(h) || h === high + 1)) g.set(u, h, v, ID.hull_dark);
  }
  const work = [];
  for (const feet of [low + 1, ...galleries.map(gh => gh + 1)]) {
    let um = 0;
    while (inTube(um + 1, feet) && inTube(um + 1, feet + 1)) um++;
    for (const s of [-1, 1]) for (const v of ENGINE_CONSOLES) { g.set(s * um, feet, v, ID.hull_console); work.push([s * (um - 1), feet, v]); }
  }
  for (const [u, v] of DRIVE_DESKS) { g.set(u, low + 1, v, ID.hull_console); work.push([u, low + 1, v + 1]); }
  return record("engineering", [-(HULL.r - 3), v0 + 1, HULL.r - 3, v1 - 1], [low + 1, high], [0, low + 1, v0 + 2], {work, rest: [[0, low + 1, v1 - 3]]});
}

/**
 * Command. The hangar: three decks tall, glass in the stern door, guide lights in the floor, windows from the upper corridors.
 *
 * @param {object} g - grid
 * @returns {object} room
 */
export function drawHangar(g) {
  const {v0, v1, door, top} = HANGAR, low = HULL_DECKS[0].f, reach = HULL.r;
  for (let v = v0; v < v1; v++) for (let u = -reach; u <= reach; u++) for (let h = low + 1; h <= top; h++) {
    if (!inTube(u, h)) continue;
    if (v > v0) { g.set(u, h, v, 0); continue; }
    const deck = HULL_DECKS.find(d => h > d.f && h <= d.f + AIR), opening = deck && Math.abs(u) <= 1;
    g.set(u, h, v, !opening ? ID.hull_panel : deck === HULL_DECKS[0] ? 0 : ID.glass);
  }
  for (let v = v0 + 1; v < v1; v++) for (let u = -reach; u <= reach; u++) {
    if (inTube(u, low + 1)) g.set(u, low, v, Math.abs(u) === GUIDE_U && v % GUIDE_STEP === 0 ? ID.hull_lit : ID.hull_floor);
    if (inTube(u, top)) g.set(u, top + 1, v, (u % LIGHT_EVERY === 0 && v % LIGHT_EVERY === 0) ? ID.hull_lit : ID.hull_panel);
  }
  for (let h = low + 1; h <= top; h++) for (let u = -reach; u <= reach; u++) if (d8(u, h - HULL.ch) < door) g.set(u, h, v1, ID.glass);
  const at = [0, low + 1, v0 + 2];
  return record("hangar", [-(HULL.r - 3), v0 + 1, HULL.r - 3, v1 - 1], [low + 1, top], at, {work: [[-5, low + 1, v0 + 4], [5, low + 1, SHUTTLE.v1 + 2]]});
}

/**
 * Command. The shuttle on the hangar floor: a stepped box with a glass nose over its dashboard, two seats, side windows, a hatch at the back.
 *
 * @param {object} g - grid
 * @returns {object} room
 */
export function drawShuttle(g) {
  const {half, v0, v1, roof} = SHUTTLE, h0 = HULL_DECKS[0].f + 1;
  g.fill(-half, h0, v0, half, roof, v1, ID.hull_panel);
  g.fill(-(half - 1), h0, v0 - 1, half - 1, roof - 1, v0 - 1, ID.hull_panel);
  g.fill(-(half - 2), h0, v0 - 2, half - 2, roof - 2, v0 - 2, ID.hull_dark);
  for (const s of [-1, 1]) g.fill(s * (half + 1), roof - 1, v1 - 3, s * (half + 1), roof, v1, ID.hull_dark);
  g.fill(0, roof + 1, v1 - 4, 0, roof + 1, v1, ID.hull_dark);
  for (let v = v0; v <= v1; v++) for (const s of [-1, 1]) g.set(s * half, roof - 1, v, v % 2 === 0 && v > v0 + 1 && v < v1 - 1 ? ID.glass : ID.tile_white);
  g.fill(-(half - 1), h0, v0 + 1, half - 1, roof - 1, v1 - 1, 0);
  g.fill(-(half - 1), h0, v0, half - 1, h0, v0, ID.hull_console);
  g.fill(-(half - 1), h0 + 1, v0, half - 1, roof - 1, v0, ID.glass);
  g.fill(-1, h0, v1, 1, h0 + 1, v1, 0);
  for (const u of [-1, 1]) g.set(u, h0, v0 + 1, partId("chair_office_teal", 0));
  return record("shuttle", [-(half - 1), v0 + 1, half - 1, v1 - 1], [h0, roof - 1], [0, h0, v1 - 1], {work: [[0, h0, v0 + 2]]});
}
