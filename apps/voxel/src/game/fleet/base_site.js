/**
 * The airbase's ground (a forced structure request {kind: "airbase", x, z}, in the atlas row of atlas.js): a levelled rectangle with a runway, an apron, two hangars, a control
 * tower, a fuel dump and four anti-air emplacements (base_place.js has the layout). It is one plan with one part: every column runs the same
 * drawing and clips it, so the world looks the same whichever column loads first. Pure module (no three.js): the world workers import it through structures/kinds.js.
 */
import {paletteOfBiome, building, fenceRing, sandbagWall, idOf, PALETTES} from "../military/build.js";
import {ladderOnPost, levelTerrain, makeFrame} from "../structures/kit.js";
import {BASES, RUNWAY, APRON, GUN_POSTS, FOOTPRINT} from "./base_place.js";

/** The hangars (u0, u1, v0, v1 of the outer walls): open to the south, onto the apron. */
const HANGARS = [{u0: -88, u1: -50, v0: -52, v1: -34}, {u0: -42, u1: -4, v0: -52, v1: -34}];
/** Hangar wall height; the roof lies one block above. */
const HANGAR_H = 8;
/** The tower's shaft: centre (u, v), half width, wall height; its cab is one block wider each side and CAB_H high. */
const TOWER = {u: 0, v: 17, half: 2, h: 12}, CAB_H = 3, CAB_EXTRA = 2;
/** The runway's centre line: a dash of DASH blocks every DASH_PERIOD. */
const DASH = 4, DASH_PERIOD = 8;
/** The fuel dump (u0, u1, v0, v1 of the fence) and its tanks (centres, radius and height). */
const FUEL = {u0: 40, u1: 80, v0: 22, v1: 50}, TANK_CENTRES = [[48, 29], [60, 29], [72, 29], [48, 43], [60, 43], [72, 43]], TANK_R = 3, TANK_H = 6;
/** Where the fence has a gap (the gate), at v0. */
const GATE = {u0: 58, u1: 62};

/** Blocks above the new ground cleared to air (trees, hill tops, the natural structures' tops) before the base is drawn. */
const CLEAR_ABOVE = 14;

/**
 * Pure function. A `levelTerrain` target for a flat rectangle: height L inside it, a smooth blend back to the natural ground over `blend` blocks outside it, untouched beyond.
 *
 * @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1 - the flat part (world, inclusive)
 * @param {number} L - ground level of the flat part @param {number} blend - width of the skirt
 * @returns {(x: number, z: number, g: number) => (number|null)}
 * @example rectTarget(0, 0, 10, 10, 50, 8)(5, 5, 60) // 50
 * @example rectTarget(0, 0, 10, 10, 50, 8)(14, 5, 60) // 55
 * @example rectTarget(0, 0, 10, 10, 50, 8)(30, 5, 60) // null
 */
export const rectTarget = (x0, z0, x1, z1, L, blend) => (x, z, g) => {
  const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  if (d === 0) return L;
  if (d >= blend) return null;
  const t = d / blend, s = t * t * (3 - 2 * t);
  return Math.round(L + (g - L) * s);
};

/**
 * Pure function. Whether a local cell lies in a disc (used for the fuel tanks).
 * @example inDisc(1, 1, 0, 0, 3) // true
 * @example inDisc(3, 3, 0, 0, 3) // false
 */
export const inDisc = (u, v, cu, cv, r) => (u - cu) ** 2 + (v - cv) ** 2 <= r * r;

/** Command. The runway, its centre line and edge lines, the apron and the taxi link between them. */
function drawPaving(f, L, pal) {
  f.fill(RUNWAY.u0, L, -RUNWAY.half, RUNWAY.u1, L, RUNWAY.half, idOf("concrete_dark"));
  for (let u = RUNWAY.u0 + DASH_PERIOD / 2; u <= RUNWAY.u1 - DASH_PERIOD / 2; u += DASH_PERIOD) f.fill(u, L, 0, u + DASH - 1, L, 0, idOf("tile_white"));
  f.fill(RUNWAY.u0, L, -RUNWAY.half, RUNWAY.u1, L, -RUNWAY.half, idOf("concrete_yellow"));
  f.fill(RUNWAY.u0, L, RUNWAY.half, RUNWAY.u1, L, RUNWAY.half, idOf("concrete_yellow"));
  f.fill(APRON.u0, L, APRON.v0, APRON.u1, L, APRON.v1, idOf(pal.floor));
  f.fill(APRON.u0, L, -RUNWAY.half - 1, APRON.u1, L, -RUNWAY.half - 1, idOf(pal.floor)); // the apron meets the runway
  f.fill(APRON.u0, L, APRON.v1 + 1, APRON.u1, L, -RUNWAY.half - 2, idOf(pal.floor));
}

/** Command. A hangar: three walls, a roof, the south side open (pillars at its ends), crates at the back. */
function drawHangar(f, L, pal, {u0, u1, v0, v1}) {
  f.fill(u0, L, v0, u1, L, v1, idOf(pal.floor));
  f.fill(u0, L + 1, v0, u1, L + HANGAR_H + 1, v1, 0, id => id !== 0);
  for (let y = L + 1; y <= L + HANGAR_H; y++) {
    f.fill(u0, y, v0, u1, y, v0, idOf(pal.wall));
    f.fill(u0, y, v0, u0, y, v1, idOf(pal.wall));
    f.fill(u1, y, v0, u1, y, v1, idOf(pal.wall));
  }
  f.fill(u0, L + HANGAR_H + 1, v0, u1, L + HANGAR_H + 1, v1, idOf(pal.roof));
  f.fill(u0, L + HANGAR_H, v1, u1, L + HANGAR_H, v1, idOf(pal.wall2)); // the lintel over the open front
  for (let u = u0 + 4; u < u1 - 2; u += 8) f.fill(u, L + 1, v1, u, L + HANGAR_H - 1, v1, idOf("iron_plate")); // pillars
  for (let u = u0 + 3; u < u1 - 2; u += 6) { f.set(u, L + 1, v0 + 1, idOf("ammo_crate")); f.set(u + 1, L + 1, v0 + 1, idOf("barrel")); }
}

/** Command. The control tower: a shaft with a door and a ladder, a glass cab on top, a roof and a radar mast with a lamp. */
function drawTower(f, L, pal) {
  const {u, v, half, h} = TOWER, ring = half + 1, cab = half + CAB_EXTRA, cabFloor = L + h + 1;
  building(f, L, {u0: u - ring, u1: u + ring, v0: v - ring, v1: v + ring, h, wall: pal.wall, floor: pal.floor, roof: pal.floor, doors: [{side: "s", at: u}], windows: false});
  f.fill(u - cab, cabFloor, v - cab, u + cab, cabFloor, v + cab, idOf("iron_grating")); // the cab's floor overhangs the shaft
  f.fill(u - ring + 1, cabFloor, v - ring + 1, u + ring - 1, cabFloor, v + ring - 1, idOf(pal.floor));
  ladderOnPost(f, u, v - half + 1, L + 1, cabFloor + 1, 2, idOf("iron_plate"));
  f.set(u, cabFloor, v - half + 1, 0); // the hatch
  for (let y = cabFloor + 1; y <= cabFloor + CAB_H; y++) for (let du = -cab; du <= cab; du++) for (let dv = -cab; dv <= cab; dv++) {
    if (Math.abs(du) !== cab && Math.abs(dv) !== cab) continue;
    const post = Math.abs(du) === cab && Math.abs(dv) === cab;
    f.set(u + du, y, v + dv, idOf(post ? "iron_plate" : "glass"));
  }
  f.fill(u - cab, cabFloor + CAB_H + 1, v - cab, u + cab, cabFloor + CAB_H + 1, v + cab, idOf(pal.roof));
  f.fill(u, cabFloor + CAB_H + 2, v, u, cabFloor + CAB_H + 5, v, idOf("iron_plate"));
  f.set(u, cabFloor + CAB_H + 6, v, idOf("lantern"));
  f.set(u, cabFloor + 1, v - cab + 1, idOf("ammo_crate"));
}

/** Command. The fuel dump: a fence with a gate, six tanks, barrels and crates by the gate. */
function drawFuel(f, L, pal) {
  fenceRing(f, L, {u0: FUEL.u0, u1: FUEL.u1, v0: FUEL.v0, v1: FUEL.v1, gap: (u, v) => v === FUEL.v0 && u >= GATE.u0 && u <= GATE.u1});
  f.fill(FUEL.u0 + 1, L, FUEL.v0 + 1, FUEL.u1 - 1, L, FUEL.v1 - 1, idOf(pal.yard));
  for (const [cu, cv] of TANK_CENTRES) for (let du = -TANK_R; du <= TANK_R; du++) for (let dv = -TANK_R; dv <= TANK_R; dv++) {
    if (!inDisc(du, dv, 0, 0, TANK_R)) continue;
    f.fill(cu + du, L + 1, cv + dv, cu + du, L + TANK_H, cv + dv, idOf(pal.hull));
    f.set(cu + du, L + TANK_H + 1, cv + dv, idOf("iron_grating"));
  }
  for (let u = GATE.u0 - 4; u <= GATE.u1 + 4; u += 2) f.set(u, L + 1, FUEL.v0 + 2, idOf(u % 4 ? "barrel" : "ammo_crate"));
}

/** Command. An anti-air emplacement: a ring of sandbags, a post and a twin barrel pointing up and north. */
function drawGun(f, L, pal, u, v) {
  f.fill(u - 2, L, v - 2, u + 2, L, v + 2, idOf("gravel"));
  for (let d = -2; d <= 2; d++) for (const [du, dv] of [[d, -2], [d, 2], [-2, d], [2, d]]) f.fill(u + du, L + 1, v + dv, u + du, L + 2, v + dv, idOf(pal.bags));
  f.fill(u, L + 1, v, u, L + 2, v, idOf("iron_plate"));
  f.fill(u - 1, L + 3, v, u + 1, L + 3, v, idOf("iron_plate"));
  f.fill(u - 1, L + 4, v - 2, u - 1, L + 4, v - 1, idOf("iron_plate"));
  f.fill(u + 1, L + 4, v - 2, u + 1, L + 4, v - 1, idOf("iron_plate"));
  sandbagWall(f, L, pal, u - 1, v + 1, u + 1, v + 1, 3);
}

/**
 * Query. The forced plan of a request {kind: "airbase", x, z}: the whole base on a levelled rectangle (FOOTPRINT) with a sloping skirt, as one drawing part.
 *
 * @param {object} gen - terrain generator (reads the biome for the palette)
 * @param {{x: number, z: number}} req
 * @returns {{rect: number[], parts: object[]}}
 */
export function forcedAirbase(gen, req) {
  const base = BASES.find(b => b.x === req.x && b.z === req.z);
  if (!base) throw new Error(`fleet: no airbase at ${req.x}, ${req.z}`);
  const {x, z, L} = base, {u0, u1, v0, v1, skirt} = FOOTPRINT, palette = paletteOfBiome(gen.profile(x, z).biome), pal = PALETTES[palette];
  const rect = [x + u0 - skirt, z + v0 - skirt, x + u1 + skirt, z + v1 + skirt];
  const draw = b => {
    levelTerrain(b, rectTarget(x + u0, z + v0, x + u1, z + v1, L, skirt), CLEAR_ABOVE);
    const f = makeFrame(b, x, z, 0);
    drawPaving(f, L, pal);
    for (const h of HANGARS) drawHangar(f, L, pal, h);
    drawTower(f, L, pal);
    drawFuel(f, L, pal);
    for (const g of GUN_POSTS) drawGun(f, L, pal, g.u, g.v);
  };
  return {kind: "airbase", name: base.name, rect, centre: [x, z], radius: Math.hypot(rect[2] - rect[0], rect[3] - rect[1]) / 2, palette, L, rot: 0, vehicles: [], parts: [{rect, draw}]};
}
