/**
 * The airport's outdoor drawing: the runway with its markings and lights, the taxiway and connectors, the apron with the gate stands, the forecourt (plaza, road, car park, shuttle stop),
 * the windsock, the approach lights, the signs and the baggage carts. Every function draws into a frame (structures/kit.js makeFrame: local u, v, y) at pad level `L` and
 * writes only what lies in the column being generated, so the airport looks the same whichever column loads first.
 */
import {B} from "./blocks.js";
import {PAD, RUNWAY, TAXIWAY, APRON, GATES, FORECOURT, SHUTTLE, WINDSOCK, APPROACH, edgeLampU, numberCells, runwayNumbers} from "./layout.js";
import {SIGNS, SCENIC_TEXT, SCHOOL_TEXT} from "./lore.js";
import {SEA} from "../constants.js";
import {put} from "../furniture/place.js";
import {growthFor} from "../signs/layout.js";
import {isSoft} from "../structures/kit.js";

/** Distance (blocks) between two runway edge lamps, and the step of the taxiway's blue lamps. */
const EDGE_STEP = 8, TAXI_STEP = 6;
/** The runway's centre dashes: length, period, and the first and last u. */
const DASH = 8, DASH_PERIOD = 16, DASH_U0 = -56, DASH_U1 = 56;
/** The "piano keys" at each threshold: length along the runway, and the v of the stripes. */
const THRESHOLD_LEN = 6, THRESHOLD_V = [-6, -4, -2, 2, 4, 6];
/** The runway numbers start this far from the threshold. */
const NUMBER_FROM = 10;
/** The aiming bars: u range (from the middle, both sides) and v of each (2 wide). */
const AIM_U = [37, 46], AIM_V = [3, -4];
/** Height of a sign's middle over the ground, for a sign on a post. */
const SIGN_RISE = 3.4;
/** A parked car's size is not drawn: the car park holds lamps and planters. Spacing of its lamps and bays. */
const PARK_LAMP = 12, BAY_WIDTH = 4;

/** Command. Fills a rectangle of the pad's surface layer (y = L) with a block. */
const pave = (f, L, u0, v0, u1, v1, id) => f.fill(u0, L, v0, u1, L, v1, id);

/**
 * Pure function. A text plane record grown (both sizes the same factor, signs/layout.js growthFor) until its words are readable, so no airport board draws mush.
 * @example sized({text: "GATE 1\nBOARDING THIS WAY", w: 3.2, h: 1.4, style: "sign"}).w > 3.2 // true
 * @example sized({text: "RUNWAY", w: 6, h: 2, style: "sign"}).w // 6
 */
export function sized(spec) {
  const k = growthFor(spec);
  return {...spec, w: Math.round(spec.w * k * 100) / 100, h: Math.round(spec.h * k * 100) / 100};
}

/** Command. A sign on a post: two fence blocks, then a text plane that faces local direction `face` (0 north, 1 east, 2 south, 3 west of the frame), grown to be readable. */
export function signPost(f, L, u, v, face, text, w = 3, h = 1.5, style = "sign") {
  const board = sized({text, rot: f.face(face), w, h, style});
  f.fill(u, L + 1, v, u, L + 2, v, B.fence);
  f.prop("textplane", u, L + SIGN_RISE + board.h / 2 - 0.5, v, board);
}

/** Command. The runway: paving, edge lines, shoulders, threshold stripes, the numbers, the centre dashes, the aiming bars and the blast pads at both ends. */
export function drawRunway(f, L) {
  const {u0, u1, half} = RUNWAY;
  pave(f, L, PAD.u0, -half, PAD.u1, half, B.gravel); // the overrun: gravel to the pad's edge, the skirt takes it to the land
  pave(f, L, u0 - 1, -half - 2, u1 + 1, half + 2, B.concrete); // shoulders
  pave(f, L, u0, -half, u1, half, B.concrete_dark);
  pave(f, L, u0, -half, u1, -half, B.tile_white); pave(f, L, u0, half, u1, half, B.tile_white); // edge lines
  for (const [end, dir] of [[u0, 1], [u1, -1]]) for (const v of THRESHOLD_V) pave(f, L, end, v, end + dir * (THRESHOLD_LEN - 1), v, B.tile_white);
  for (let u = DASH_U0; u + DASH - 1 <= DASH_U1; u += DASH_PERIOD) pave(f, L, u, 0, u + DASH - 1, 0, B.tile_white);
  for (const side of [-1, 1]) for (const v of AIM_V) pave(f, L, side * AIM_U[0], v, side * AIM_U[1], v + 1, B.tile_white);
  const [nearNumber, farNumber] = runwayNumbers(f.rot);
  for (const [across, along] of numberCells(nearNumber)) pave(f, L, u0 + NUMBER_FROM + along, -half + 1 + across, u0 + NUMBER_FROM + along, -half + 1 + across, B.tile_white); // read by a pilot heading +u
  for (const [across, along] of numberCells(farNumber)) pave(f, L, u1 - NUMBER_FROM - along, half - 1 - across, u1 - NUMBER_FROM - along, half - 1 - across, B.tile_white); // read by a pilot heading -u
}

/** Command. The runway's lights: white lamps on both shoulders, green across the threshold at the u0 end and red at the u1 end. They glow at night. */
export function drawRunwayLights(f, L) {
  const {u0, u1, half} = RUNWAY, inConnector = (u, v) => v < 0 && TAXIWAY.connectors.some(c => Math.abs(u - c) <= TAXIWAY.connectorHalf + 1);
  for (const u of edgeLampU(EDGE_STEP)) for (const v of [-half - 2, half + 2]) if (!inConnector(u, v)) f.set(u, L + 1, v, B.lantern);
  for (let v = -half; v <= half; v += 2) { f.set(u0 - 1, L + 1, v, B.fairy_green); f.set(u1 + 1, L + 1, v, B.fairy_red); }
}

/** Command. The taxiway (centre line, blue lamps on the runway side) and its connectors across the shoulder to the runway (centre line, hold bar). */
export function drawTaxiways(f, L) {
  const {v0, v1, u0, u1, connectors, connectorHalf} = TAXIWAY, mid = Math.round((v0 + v1) / 2), shoulder = -RUNWAY.half - 2;
  pave(f, L, u0, v0, u1, v1, B.concrete_dark);
  pave(f, L, u0, mid, u1, mid, B.concrete_yellow);
  for (let u = u0; u <= u1; u += TAXI_STEP) if (!connectors.some(c => Math.abs(u - c) <= connectorHalf + 1)) f.set(u, L + 1, v1 + 1, B.fairy_blue);
  for (const c of connectors) {
    pave(f, L, c - connectorHalf, v1 + 1, c + connectorHalf, shoulder, B.concrete_dark);
    pave(f, L, c, v1 + 1, c, shoulder, B.concrete_yellow);
    pave(f, L, c - connectorHalf, shoulder - 1, c + connectorHalf, shoulder - 1, B.concrete_yellow); // the hold bar before the runway
    f.set(c - connectorHalf - 1, L + 1, v1 + 2, B.fairy_blue); f.set(c + connectorHalf + 1, L + 1, v1 + 2, B.fairy_blue);
  }
}

/** Command. The apron: paving, a lead-in line to every gate stand and a yellow box where the plane stops; two lamp posts at each end. */
export function drawApron(f, L) {
  pave(f, L, APRON.u0, APRON.v0, APRON.u1, APRON.v1, B.concrete);
  for (const u of GATES.u) {
    pave(f, L, u, GATES.planeV + 8, u, APRON.v1 - 1, B.concrete_yellow); // the lead-in line from the taxiway
    pave(f, L, u - 8, GATES.planeV + 8, u + 8, GATES.planeV + 8, B.concrete_yellow); // the stop line
    pave(f, L, u - 8, GATES.planeV - 9, u - 8, GATES.planeV + 8, B.concrete_yellow); pave(f, L, u + 8, GATES.planeV - 9, u + 8, GATES.planeV + 8, B.concrete_yellow); // the stand box
  }
  for (const u of [APRON.u0, APRON.u1]) for (const v of [APRON.v0 + 2, APRON.v1 - 2]) { f.fill(u, L + 1, v, u, L + 5, v, B.lamp_post); }
}

/** Command. The forecourt: the plaza before the terminal, the road with its dashes, the car park (bays, planters, lamps) and the lane out to the spur. */
export function drawForecourt(f, L) {
  const {roadV, roadHalf, plazaV0, plazaV1, parkV0, parkV1, spurHalf} = FORECOURT, u0 = PAD.u0 + 6, u1 = PAD.u1 - 6;
  pave(f, L, -50, plazaV0, 50, plazaV1, B.chalk_brick); // the plaza
  pave(f, L, u0, roadV - roadHalf, u1, roadV + roadHalf, B.concrete_black);
  for (let u = u0 + 2; u < u1 - 4; u += 8) pave(f, L, u, roadV, u + 3, roadV, B.tile_white);
  pave(f, L, -50, parkV0, 50, parkV1, B.concrete_dark);
  for (let u = -48; u <= 48; u += BAY_WIDTH) if (Math.abs(u) > spurHalf + 1) { pave(f, L, u, parkV0, u, parkV0 + 2, B.tile_white); pave(f, L, u, parkV1 - 2, u, parkV1, B.tile_white); } // bay lines on both edges
  for (let u = -48; u <= 48; u += PARK_LAMP) for (const v of [parkV0 + 1, parkV1 - 1]) if (Math.abs(u) > spurHalf + 1) f.fill(u, L + 1, v, u, L + 4, v, B.lamp_post);
  for (let u = -46; u <= 46; u += 12) if (Math.abs(u) > spurHalf + 3) put(f, u, L + 1, Math.round((parkV0 + parkV1) / 2), "planter_box"); // a planter down the middle of the car park
  pave(f, L, -spurHalf, PAD.v0, spurHalf, parkV0, B.concrete_black); // the lane to the spur, through the car park
  pave(f, L, 0, PAD.v0, 0, roadV, B.tile_white);
}

/** Command. The shuttle stop: a glass roof on four posts, a bench, a lamp and the sign. The bus stands beside it (a long white box with a glass band). */
export function drawShuttle(f, L, withCity) {
  const {u, v} = SHUTTLE;
  for (const [du, dv] of [[-3, -1], [3, -1], [-3, 1], [3, 1]]) f.fill(u + du, L + 1, v + dv, u + du, L + 3, v + dv, B.iron_plate);
  f.fill(u - 3, L + 4, v - 1, u + 3, L + 4, v + 1, B.glass_blue);
  f.set(u - 1, L + 1, v, B.bench_cushion); f.set(u + 1, L + 1, v, B.bench_cushion);
  f.set(u + 4, L + 1, v, B.lamp_post);
  signPost(f, L, u + 5, v, 2, withCity ? SIGNS.shuttle : SIGNS.shuttleFar, 3, 1.5);
  const bus = {u0: u + 9, u1: u + 19, v0: FORECOURT.roadV - 3, v1: FORECOURT.roadV - 2};
  f.fill(bus.u0, L + 1, bus.v0, bus.u1, L + 3, bus.v1, B.hull_snow);
  f.fill(bus.u0 + 1, L + 2, bus.v0, bus.u1 - 1, L + 2, bus.v0, B.glass_blue); f.fill(bus.u0 + 1, L + 2, bus.v1, bus.u1 - 1, L + 2, bus.v1, B.glass_blue);
  f.fill(bus.u0, L + 4, bus.v0, bus.u1, L + 4, bus.v1, B.hull_plate);
  f.fill(bus.u1, L + 3, bus.v0, bus.u1, L + 3, bus.v1, B.glass);
  for (const du of [2, 8]) f.fill(bus.u0 + du, L, bus.v0 - 1, bus.u0 + du + 1, L, bus.v0 - 1, B.hull_dark);
}

/** Command. The windsock: an iron pole with a lantern on top and four bands of orange and white cloth. */
export function drawWindsock(f, L) {
  const {u, v, pole} = WINDSOCK;
  f.fill(u, L + 1, v, u, L + pole, v, B.iron_plate);
  f.set(u, L + pole + 1, v, B.lantern);
  [B.fluff_orange, B.fluff_white, B.fluff_orange, B.fluff_white].forEach((id, i) => f.set(u + 1 + i, L + pole, v, id));
}

/** Command. A baggage train: a tractor and three carts with bags on them, in a row along u. */
export function drawBaggageTrain(f, L, u, v) {
  f.fill(u, L + 1, v, u + 1, L + 1, v + 1, B.concrete_blue); f.fill(u, L + 2, v, u, L + 2, v + 1, B.glass); f.set(u + 1, L + 2, v, B.concrete_blue); f.set(u + 1, L + 2, v + 1, B.concrete_blue);
  for (let i = 0; i < 3; i++) {
    const cu = u + 3 + i * 4;
    f.fill(cu, L + 1, v, cu + 2, L + 1, v + 1, B.iron_plate);
    put(f, cu + 1, L + 2, v, "trunk"); f.set(cu + 2, L + 2, v + 1, B.crate); put(f, cu, L + 2, v + 1, "trunk");
    f.set(cu - 1, L + 1, v, B.rope_rail); // the coupling to the cart in front
  }
}

/** How high (blocks over the ground) the trees are cleared round each approach lamp. */
const CANOPY = 16;

/** Command. The approach lights of one runway end: a line of lamps on short posts along the centre line, with a cross bar of three every third lamp, on the ground as it is. `dir` is -1 beyond u0 and 1 beyond u1. */
export function drawApproach(b, f, dir) {
  const end = dir < 0 ? RUNWAY.u0 : RUNWAY.u1;
  for (let i = 1; i <= APPROACH.count; i++) {
    const u = end + dir * (APPROACH.spacing * i - APPROACH.spacing + 3), bar = i % 3 === 0 ? APPROACH.bar : 0;
    for (let v = -bar; v <= bar; v += bar ? 1 : 2) {
      const x = f.wx(u, v), z = f.wz(u, v);
      if (!b.inside(x, z)) continue;
      const g = b.groundAt(x, z);
      if (g <= SEA) continue; // not on a lake bed
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (b.inside(x + dx, z + dz)) for (let y = g + 1; y <= g + CANOPY; y++) if (isSoft(b.get(x + dx, y, z + dz))) b.set(x + dx, y, z + dz, 0); // no tree hides a lamp
      b.set(x, g + 1, z, B.fence); b.set(x, g + 2, z, i === APPROACH.count ? B.fairy_red : B.lantern);
    }
  }
}

/** Command. The signs of the airside and the landside: the runway warning, the flight school's board and the scenic flight's, the name over the forecourt road. */
export function drawSigns(f, L, name) {
  signPost(f, L, 0, FORECOURT.parkV1 - 3, 2, name.toUpperCase().replace(" ", "\n"), 7, 3);
  signPost(f, L, RUNWAY.u0 + 14, RUNWAY.half + 4, 0, SIGNS.runway, 4, 2);
  signPost(f, L, -64, RUNWAY.half + 4, 0, SCHOOL_TEXT, 6, 3.2);
  signPost(f, L, -54, RUNWAY.half + 4, 0, SCENIC_TEXT, 6, 2.6);
}
