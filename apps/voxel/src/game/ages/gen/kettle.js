/**
 * Kettle Isles generator: a warm brass sea with six islands, joined by a pier, a drawbridge, a catwalk and a tram arch; a boiler with
 * a chimney, the Pressure Hall, a turntable rotunda, a sea-gate slip, and a glass dome on the seabed. Everything is drawn from the
 * numbers in layouts.js. The machines (ages/mech/kettle.js) change what is drawn here, one step at a time.
 */
import {makeColumn} from "../kit.js";
import {B, islandHeight, scatter, placeNotes} from "./common.js";
import {bridgeCells, trackY, turntableLand} from "./kettleShapes.js";
import {AGES} from "../catalog.js";
import {
  KETTLE_SEA, KETTLE_FLOOR, KETTLE_ISLANDS, KETTLE_FLAT, KETTLE_BRIDGE, KETTLE_ROTUNDA, KETTLE_PIER, KETTLE_CATWALK, KETTLE_HALL,
  KETTLE_TRAM, KETTLE_SUB, KETTLE_DOME, KETTLE_BOILER, KETTLE_ARRIVAL,
} from "../layouts.js";

const KETTLE = AGES.find(a => a.id === "kettle");
/** Only the natural islets have a wobbly shore; the built ones are round so their foundations line up. */
const ISLANDS = Object.entries(KETTLE_ISLANDS).map(([name, isl], i) => ({...isl, name, phase: i * 1.7, wobble: name === "lamp" || name === "landing" ? 1 : 0}));
/** Seabed ripples: the floor varies by up to this many blocks, except where the dome and the sub route need it level. */
const RIPPLE = 2, FLAT_FLOOR_RADIUS = 16, FLAT_ROUTE_HALF = 8;
const TOP = KETTLE_ISLANDS.landing.top;
/** The Age Lantern's spot in the dome, and the dome's inner carve radius. */
const DOME_INNER = KETTLE_DOME.r - 1;

/** Query. Island cell at (x, z): its highest ground and the island it belongs to, or null in open sea. */
function groundAt(x, z) {
  let best = null;
  for (const isl of ISLANDS) {
    const h = isl.name === "rotunda" ? (turntableLand(x, z) ? isl.top : -1) : islandHeight(isl, x, z, KETTLE_FLOOR, KETTLE_FLAT, isl.phase); // the turntable stands in a pool on gangplanks: no way round the room
    if (h >= 0 && (!best || h > best.h)) best = {h, isl};
  }
  return best;
}

/** Pure function. Sea floor height at a cell: gentle ripples around KETTLE_FLOOR. */
const seabed = (x, z) => {
  const nearDome = Math.hypot(x - KETTLE_DOME.x, z - KETTLE_DOME.z) < FLAT_FLOOR_RADIUS;
  const onSubRoute = Math.abs(x - KETTLE_SUB.slip.x) < FLAT_ROUTE_HALF && z > KETTLE_SUB.slip.z1 && z < KETTLE_DOME.z;
  return nearDome || onSubRoute ? KETTLE_FLOOR : KETTLE_FLOOR + Math.round(RIPPLE * Math.sin(x * 0.11) * Math.cos(z * 0.09));
};

/** Command. Sea, seabed and island ground of one column. */
function drawGround(c, seed) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const sb = seabed(x, z), g = groundAt(x, z);
    c.layers(x, z, 1, sb, [[B(scatter(seed, x, 0, z) < 0.3 ? "gravel" : "sand"), 2], [B("stone"), 99]]);
    c.set(x, 0, z, B("bedrock"));
    c.box(x, sb + 1, z, x, KETTLE_SEA, z, B("water_8"));
    if (!g) continue;
    const flat = g.h >= TOP, name = g.isl.name;
    const top = !flat ? "sand" : name === "boiler" || name === "station" ? "stone_brick" : name === "dock" || name === "rotunda" ? "polished" : "grass";
    const dirt = flat && top === "grass" ? "dirt" : "stone";
    c.layers(x, z, 1, g.h, [[B(top), 1], [B(dirt), 2], [B("stone"), 99]]);
    if (g.h < KETTLE_SEA) c.box(x, g.h + 1, z, x, KETTLE_SEA, z, B("water_8"));
  }
}

/** Command. Fence posts along a straight run (rails of the pier and the catwalk). */
function railRun(c, x0, z0, x1, z1, y) {
  c.box(x0, y, z0, x1, y, z1, B("rope_rail"));
}

/** Command. A lamp post: an iron post with an ember lamp on top. */
function lampPost(c, x, y, z, height = 3) {
  c.box(x, y, z, x, y + height - 1, z, B("iron_plate")); c.set(x, y + height, z, B("emberlamp"));
}

/** Command. Landing: lectern for the way home, the note, a shed wall and posts. */
function drawLanding(c) {
  const [lx, ly, lz] = KETTLE_ARRIVAL.lectern;
  c.set(lx, ly, lz, B("link_book_home"));
  for (const [x, z] of [[2, -5], [2, 5], [-6, -4], [-6, 4]]) lampPost(c, x, TOP + 1, z);
  c.box(-9, TOP + 1, -2, -9, TOP + 3, 2, B("copper_hull")); // a windbreak of hull plate behind the spawn
  c.set(-9, TOP + 3, 0, B("emberlamp"));
}

/** Command. The pier of oak planks on pilings from the landing to the boiler isle. */
function drawPier(c) {
  const {x0, x1, z} = KETTLE_PIER;
  c.box(x0, TOP, z - 1, x1, TOP, z + 1, B("oak_planks"));
  for (let x = x0 + 2; x <= x1; x += 4) for (const dz of [-1, 1]) c.box(x, KETTLE_FLOOR + 1, z + dz, x, TOP - 1, z + dz, B("oak_log"));
  railRun(c, x0, TOP + 1, z - 2, x1, TOP + 1, z - 2); railRun(c, x0, TOP + 1, z + 2, x1, TOP + 1, z + 2);
  c.box(x0, TOP, z - 2, x1, TOP, z - 2, B("oak_planks")); c.box(x0, TOP, z + 2, x1, TOP, z + 2, B("oak_planks"));
  for (let x = x0 + 4; x <= x1; x += 8) { lampPost(c, x, TOP + 1, z - 2, 2); lampPost(c, x, TOP + 1, z + 2, 2); }
}

/** Command. The boiler: a tank of copper plate with brass bands, a chimney, a roof ledge with a chest, and the vent pad beside it. */
function drawBoiler(c) {
  const {x, z, r, height, chimneyTop, vent, chest} = KETTLE_BOILER, y0 = TOP + 1, top = TOP + height;
  c.disc(x, z, r, y0, top - 1, B("copper_hull"));
  for (const y of [y0 + 1, y0 + 6, top - 2]) c.ring(x, z, r - 1, r + 0.4, y, y, B("brass_plate"));
  c.disc(x, z, r + 0.4, top, top, B("brass_plate"));
  c.ring(x, z, r - 0.6, r + 0.5, top + 1, top + 1, B("iron_plate")); // the rim of the roof ledge
  c.disc(x, z - 2, 1.7, top + 1, chimneyTop, B("iron_plate"));
  c.ring(x, z - 2, 1.0, 1.7, chimneyTop - 2, chimneyTop - 2, B("brass_plate"));
  c.set(chest[0], chest[1], chest[2], B("vault_chest"));
  c.set(vent[0], vent[1], vent[2], B("steam_vent"));
  c.ring(vent[0], vent[2], 1.6, 2.4, vent[1], vent[1], B("iron_grating"));
  c.set(vent[0], vent[1], vent[2], B("steam_vent"));
  // pipes leave the tank at the foot and run to the hall and to the bridge hinge
  const foot = Math.round(z - r) - 1, hinge = KETTLE_BRIDGE.z0 + 2;
  c.box(x - 3, y0, hinge, x - 3, y0, foot, B("brass_pipe")); c.box(x - 3, y0, foot, x - 2, y0 + 1, foot, B("brass_pipe"));
  c.box(x + 3, y0, hinge, x + 3, y0, foot, B("brass_pipe_hot")); c.box(x + 2, y0, foot, x + 3, y0 + 1, foot, B("brass_pipe_hot"));
}

/** Command. The Pressure Hall: brass-and-hull house with the dials, the wheel and the lamps (all dark; the machine code lights them). */
function drawHall(c) {
  const h = KETTLE_HALL, y0 = h.floor + 1, y1 = h.floor + h.height;
  c.box(h.x0, h.floor - 7, h.z0, h.x1, h.floor, h.z1, B("iron_plate")); // a plinth, since the corners reach past the flat shore
  c.shell(h.x0, h.floor, h.z0, h.x1, y1, h.z1, B("copper_hull"), 0);
  c.box(h.x0 - 1, y1 + 1, h.z0 - 1, h.x1 + 1, y1 + 1, h.z1 + 1, B("brass_plate"));
  c.box(h.x0 + 2, y1 + 2, h.z0 + 2, h.x1 - 2, y1 + 2, h.z1 - 2, B("copper_hull"));
  c.box(h.door[0], y0, h.z0, h.door[1], y0 + 1, h.z0, 0);
  c.box(h.door[0] - 1, y0 + 2, h.z0, h.door[1] + 1, y0 + 2, h.z0, B("brass_plate"));
  for (const x of [h.x0 + 3, h.x0 + 8]) for (const z of [h.z0, h.z1]) { c.set(x, y0 + 2, z, B("window_lit")); c.set(x + 1, y0 + 2, z, B("window_lit")); }
  for (const z of [h.z0 + 4, h.z0 + 8]) for (const x of [h.x0, h.x1]) c.set(x, y0 + 2, z, B("window_lit"));
  h.dials.forEach(([x, y, z], k) => c.set(x, y, z, B(`steam_dial_${k}`)));
  h.selectLamps.forEach(([x, y, z]) => c.set(x, y, z, B("steam_lamp_off")));
  for (const [x, y, z] of h.pressureLamps) c.set(x, y, z, B("steam_lamp_off"));
  for (const [x, y, z] of h.tankLamps) c.set(x, y, z, B("steam_lamp_off"));
  // pipes along the south wall behind the dials feed four outlets through the east wall
  c.box(h.x0 + 1, y0, h.z1 - 1, h.x1 - 1, y0, h.z1 - 1, B("brass_pipe"));
  c.box(h.x0 + 2, y1, h.z0 + 1, h.x1 - 2, y1, h.z0 + 1, B("brass_pipe"));
  c.box(h.x0 + 1, y0, h.z0 + 1, h.x0 + 1, y1, h.z0 + 1, B("brass_pipe"));
  c.set(h.wheel[0], h.wheel[1], h.wheel[2], B("release_wheel")); // after the pipes: the south pipe runs through this cell
}

/** Command. The drawbridge in its raised state. */
function drawBridge(c) {
  const {x, z0, length} = KETTLE_BRIDGE; // landing pads at both ends, since the shore slopes away from the flat top
  c.box(x - 3, TOP - 7, z0 - 1, x + 3, TOP, z0 + 2, B("stone_brick"));
  c.box(x - 3, TOP - 7, z0 - length - 3, x + 3, TOP, z0 - length - 1, B("stone_brick"));
  for (const [x, y, z, kind] of bridgeCells(0)) c.set(x, y, z, kind === 0 ? B("iron_plate") : B("copper_hull"));
  // two hinge posts at the shore end
  for (const dx of [-2, 2]) c.box(KETTLE_BRIDGE.x + dx, TOP + 1, KETTLE_BRIDGE.z0, KETTLE_BRIDGE.x + dx, TOP + 4, KETTLE_BRIDGE.z0, B("iron_plate"));
}

/** Pure function. Whether a cell lies in the turntable's wall ring or floor disc (squared distance in the rotunda's own frame). */
function rotundaCell(x, z) {
  const r = KETTLE_ROTUNDA, d2 = (x - r.x) ** 2 + (z - r.z) ** 2;
  return d2 <= r.outer ** 2 ? (d2 >= r.inner ** 2 ? "wall" : "floor") : null;
}

/** Command. The turntable rotunda at rotation 0: doors south and west, a lever in the middle, windows and a lit roof. */
function drawRotunda(c) {
  const r = KETTLE_ROTUNDA, y0 = r.floor + 1, y1 = r.floor + r.height;
  c.disc(r.x, r.z, r.outer, r.floor, r.floor, B("turntable_floor"));
  c.ring(r.x, r.z, r.inner, r.outer, y0, y1 - 1, B("copper_hull"));
  c.disc(r.x, r.z, r.outer, y1, y1, B("brass_plate"));
  c.disc(r.x, r.z, r.inner - 2, y1 + 1, y1 + 1, B("copper_hull"));
  c.disc(r.x, r.z, 1.5, y1 + 2, y1 + 2, B("brass_plate"));
  c.ring(r.x, r.z, r.inner, r.outer, y0 + 5, y0 + 5, B("brass_plate"));
  // doors: south (+z) and west (-x), three wide, three high
  c.box(r.x - 1, y0, r.z + 5, r.x + 1, y0 + 2, r.z + 7, 0);
  c.box(r.x - 7, y0, r.z - 1, r.x - 5, y0 + 2, r.z + 1, 0);
  // windows in the ring at the two blank quarters
  for (const [dx, dz] of [[0, -6], [6, 0], [-4, -4], [4, -4], [4, 4], [-4, 4]]) c.set(r.x + dx, y0 + 4, r.z + dz, B("window_lit"));
  c.set(r.x, r.floor + 1, r.z, B("lever_off"));
  c.set(r.x - 3, y0 + 5, r.z - 3, B("steam_lamp_off")); c.set(r.x + 3, y0 + 5, r.z - 3, B("steam_lamp_off"));
  c.set(r.x + 3, y0 + 5, r.z + 3, B("steam_lamp_off")); c.set(r.x - 3, y0 + 5, r.z + 3, B("steam_lamp_off"));
}

/** Command. The catwalk from the rotunda's east door to the station: grating deck, rails and pylons. */
function drawCatwalk(c) {
  const {x0, x1, z} = KETTLE_CATWALK;
  c.box(x0, TOP, z - 1, x1, TOP, z + 1, B("iron_grating"));
  c.box(x0, TOP, z, x1, TOP, z, B("brass_plate"));
  for (let x = x0 + 3; x <= x1; x += 6) for (const dz of [-1, 1]) c.box(x, KETTLE_FLOOR + 1, z + dz, x, TOP - 1, z + dz, B("iron_plate"));
  railRun(c, x0, TOP + 1, z - 2, x1, TOP + 1, z - 2); railRun(c, x0, TOP + 1, z + 2, x1, TOP + 1, z + 2);
  c.box(x0, TOP, z - 2, x1, TOP, z - 2, B("iron_plate")); c.box(x0, TOP, z + 2, x1, TOP, z + 2, B("iron_plate"));
  for (let x = x0 + 6; x <= x1; x += 12) { lampPost(c, x, TOP + 1, z - 2, 2); lampPost(c, x, TOP + 1, z + 2, 2); }
}

/** Command. The station: a platform shed with the tram lever and its lamps, and the first stretch of rail. */
function drawStation(c) {
  const t = KETTLE_TRAM, y0 = TOP + 1;
  c.box(98, y0, -62, 108, y0, -62, B("copper_hull")); c.box(98, y0 + 1, -62, 108, y0 + 3, -62, B("copper_hull"));
  c.box(98, y0 + 4, -62, 110, y0 + 4, -52, B("brass_plate"));
  for (const [x, z] of [[98, -62], [98, -52], [110, -52], [110, -62]]) c.box(x, y0, z, x, y0 + 3, z, B("iron_plate"));
  c.set(t.lever[0], t.lever[1], t.lever[2], B("lever_off"));
  for (const [x, y, z] of t.lamps) c.set(x, y, z, B("steam_lamp_off"));
}

/** Command. The rail arch from the station to the dock: rails, rail beds and pylons down to the sea floor. */
function drawTram(c) {
  const t = KETTLE_TRAM;
  for (let x = t.x0; x <= t.x1; x++) {
    const y = Math.round(trackY(x)) - 1;
    c.box(x, y, t.z, x, y, t.z, B("rail_x"));
    c.box(x, y - 1, t.z - 1, x, y - 1, t.z + 1, B("iron_grating"));
    if ((x - t.x0) % 7 === 3) for (const dz of [-1, 1]) {
      c.box(x, KETTLE_FLOOR + 1, t.z + dz, x, y - 2, t.z + dz, B("iron_plate"));
    }
  }
  // sleepers on the island ends
  c.set(t.pump[0], t.pump[1], t.pump[2], B("lever_off"));
  lampPost(c, t.x1 + 1, TOP + 1, t.z + 2, 3);
}

/** Command. The sea-gate slip on the dock's south shore: a channel with water, the iron gate, the lever and its lamps. */
function drawSlip(c) {
  const s = KETTLE_SUB.slip;
  c.box(s.x - 1, 31, s.z0, s.x + 1, 35, s.z1 + 1, 0);
  c.box(s.x - 1, 31, s.z0, s.x + 1, 32, s.z1 + 1, B("water_8"));
  c.box(s.x - 1, 30, s.z0, s.x + 1, 30, s.z1 + 1, B("stone"));
  for (const [x, y, z] of KETTLE_SUB.gate) c.set(x, y, z, B("iron_gate"));
  for (const [x, y, z] of KETTLE_SUB.lamps) c.set(x, y, z, B("steam_lamp_off"));
  c.box(s.x - 2, TOP + 1, s.z0, s.x - 2, TOP + 1, s.z1, B("rope_rail")); c.box(s.x + 2, TOP + 1, s.z0, s.x + 2, TOP + 1, s.z1, B("rope_rail"));
  c.set(KETTLE_SUB.lever[0], KETTLE_SUB.lever[1], KETTLE_SUB.lever[2], B("lever_off")); // after the rails: a rail runs through this cell
  c.box(s.x - 2, 31, s.z0, s.x - 2, TOP, s.z1 + 1, B("copper_hull")); c.box(s.x + 2, 31, s.z0, s.x + 2, TOP, s.z1 + 1, B("copper_hull"));
  c.box(s.x - 1, TOP + 3, s.z0, s.x + 1, TOP + 3, s.z0 + 1, B("brass_plate"));
}

/** Command. The glass dome on the seabed: shell, air inside, a doorway for the sub, the Age Lantern, a chest, the onward book, and the shaft up to the islet. */
function drawDome(c) {
  const d = KETTLE_DOME, base = d.base;
  c.ball(d.x, base, d.z, d.r, B("glass_blue"), id => id === B("water_8"));
  c.ball(d.x, base, d.z, DOME_INNER, 0, () => true); // the lamp islet's rocky skirt reaches into the dome: carve through it too
  c.disc(d.x, d.z, DOME_INNER, base - DOME_INNER, base - 1, B("stone")); // and put back the ground under the floor
  c.ring(d.x, d.z, DOME_INNER - 0.5, d.r, base + 1, base + 1, B("copper_hull"));
  c.disc(d.x, d.z, DOME_INNER - 1, base, base, B("polished"));
  c.box(d.x - 1, base + 1, d.z - d.r, d.x + 1, base + 3, d.z - d.r + 2, 0); // the doorway the sub comes through
  c.box(d.x - 2, base + 1, d.z - d.r, d.x - 2, base + 4, d.z - d.r, B("brass_plate")); c.box(d.x + 2, base + 1, d.z - d.r, d.x + 2, base + 4, d.z - d.r, B("brass_plate"));
  c.box(d.x - 1, base + 4, d.z - d.r, d.x + 1, base + 4, d.z - d.r, B("brass_plate"));
  c.set(d.lamp[0], d.lamp[1], d.lamp[2], B("shrine_dark"));
  c.set(d.chest[0], d.chest[1], d.chest[2], B("vault_chest"));
  c.set(d.lever[0], d.lever[1], d.lever[2], B("lever_off"));
  c.set(d.book[0], d.book[1], d.book[2], B("link_book_gloam"));
  c.set(d.x + 3, base + 1, d.z - 2, B("journal_stand"));
  for (const a of [0.8, 2.4, 4, 5.6]) lampPost(c, Math.round(d.x + Math.cos(a) * 6), base + 1, Math.round(d.z + Math.sin(a) * 6), 2);
}

/** Command. The lamp islet above the dome's south edge, with the shaft ladder down into the dome. */
function drawShaft(c) {
  const [x, z] = KETTLE_DOME.shaft, base = KETTLE_DOME.base;
  c.box(x - 1, base + 1, z - 1, x + 1, TOP, z + 1, B("copper_hull"));
  c.box(x, base + 1, z, x, TOP, z, 0);
  c.box(x, base + 1, z, x, TOP, z, B("ladder_n"));
  c.box(x, base + 1, z - 1, x, base + 3, z - 1, 0); // the way into the shaft from the dome (the ladder points north, so it is climbed from this side)
  c.box(x - 1, TOP, z - 1, x + 1, TOP, z + 1, B("brass_plate")); c.set(x, TOP, z, B("ladder_n"));
  lampPost(c, x + 3, TOP + 1, z + 1, 3);
}

/** Command. Every journal stand of the Age. */
const drawNotes = c => placeNotes(c, KETTLE.notes);

/**
 * Query. The Kettle Isles generator.
 *
 * @param {number} seed - base seed (scatter only)
 * @returns {{column: Function, surfaceY: Function}}
 */
export function kettleGenerator(seed) {
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawGround(c, seed);
      if (c.hits(-12, -6, 12, 6)) drawLanding(c);
      if (c.hits(KETTLE_PIER.x0, -3, KETTLE_PIER.x1, 3)) drawPier(c);
      if (c.hits(40, -22, 52, 20)) { drawBoiler(c); drawBridge(c); }
      if (c.hits(KETTLE_HALL.x0 - 1, KETTLE_HALL.z0 - 1, KETTLE_HALL.x1 + 1, KETTLE_HALL.z1 + 1)) drawHall(c);
      if (c.hits(38, -64, 54, -48)) drawRotunda(c);
      if (c.hits(KETTLE_CATWALK.x0, -60, KETTLE_CATWALK.x1, -52)) drawCatwalk(c);
      if (c.hits(95, -64, 112, -50)) drawStation(c);
      if (c.hits(KETTLE_TRAM.x0, KETTLE_TRAM.z - 3, KETTLE_TRAM.x1 + 2, KETTLE_TRAM.z + 5)) drawTram(c);
      if (c.hits(168, -50, 177, -40)) drawSlip(c);
      if (c.hits(160, -6, 184, 24)) { drawDome(c); drawShaft(c); }
      drawNotes(c);
      return c.finish();
    },
    surfaceY: (x, z) => Math.max(groundAt(x, z)?.h ?? seabed(x, z), KETTLE_SEA),
  };
}
