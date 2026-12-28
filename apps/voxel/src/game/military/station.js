/**
 * The police station: a low white building with a glass front door onto a lobby and a front desk, two offices (the chief's holds the armoury key), a
 * row of three cells, and a locked evidence room with lockers, a gun rack and one armoury crate. Three patrol cars stand on a marked lot in front.
 * Local frame: the front faces north (-v), the lot lies north of it.
 */
import {building, furn, idOf, makePlan} from "./build.js";

/** Building footprint (inclusive corners), wall height, and the lot in front (v range). */
const U0 = -10, U1 = 10, V0 = -6, V1 = 6, HEIGHT = 4, LOT = {v0: -19, v1: -7, u0: -15, u1: 15};
/** Pad radius (flat) and plan half size; the lot corner is about 26 blocks from the middle. */
const PAD = 28, REACH = 36;
/** Natural kind grid: a 150 block cell; stations are rare, about one cell in four. */
export const STATION_GRID = {cell: 150, margin: 36, chance: 0.6, tries: 30, salt: 7810};

/** Command. Draws the police station. */
function drawStation(f, b, {L, pal}) {
  f.fill(LOT.u0 - 2, L, LOT.v0 - 1, LOT.u1 + 2, L, V1 + 3, idOf("concrete_dark"));
  f.fill(LOT.u0 - 2, L + 1, LOT.v0 - 1, LOT.u1 + 2, L + 8, V1 + 3, 0, id => id !== 0);
  // lot: parking bays painted with pale stripes, three of them used
  for (let u = -14; u <= 14; u += 7) f.fill(u, L, -17, u, L, -9, idOf("concrete_panel"));
  f.fill(-15, L, -7, 15, L, -7, idOf("concrete_panel"));
  // the building
  const wall = {wall: pal.wall, floor: pal.floor, roof: "concrete_dark"};
  building(f, L, {u0: U0, v0: V0, u1: U1, v1: V1, h: HEIGHT, ...wall, doors: [{side: "n", at: -5, key: "door_glass"}]});
  f.fill(U0, L + 4, V0, U1, L + 4, V0, idOf(pal.trim)); // a coloured band under the roof
  // lobby (west, v -5..-1): front desk and benches
  for (let u = -8; u <= -3; u++) f.set(u, L + 1, -2, furn(f, "desk_white", 0));
  f.set(-9, L + 1, -1, furn(f, "chair_office_blue", 0)); f.set(-5, L + 1, -1, furn(f, "chair_office_blue", 0)); f.set(-5, L + 2, -2, idOf("lamp_desk"));
  for (const u of [-9, -8]) f.set(u, L + 1, -5, furn(f, "bench_oak", 0));
  // the cross wall at v = 0 (doors to the cells and to the evidence room) and the partitions between lobby and offices at u = 0 and u = 5
  f.fill(U0, L + 1, 0, U1, L + 3, 0, idOf(pal.wall));
  for (const u of [0, 5]) { f.fill(u, L + 1, V0 + 1, u, L + 3, -1, idOf(pal.wall)); f.fill(u, L + 1, -3, u, L + 2, -3, 0); f.mb("door_oak", u, L + 1, -3, 1); }
  for (const [u0, u1] of [[1, 4], [6, 9]]) {
    f.set(u0 + 1, L + 1, -4, furn(f, "desk_oak", 0)); f.set(u0 + 1, L + 1, -3, furn(f, "chair_office_black", 2)); f.set(u0 + 1, L + 2, -4, idOf("lamp_desk"));
    f.set(u1, L + 1, -5, furn(f, "filing_cabinet", 0));
  }
  f.set(9, L + 1, -2, idOf("officer_locker")); // the chief's office: the armoury key
  // cells (south-west, v 1..5): a corridor along v = 1 behind an iron door, three cells with bars, a gate, a bunk and a toilet
  f.fill(-3, L + 1, 0, -3, L + 2, 0, 0); f.mb("door_iron", -3, L + 1, 0, 0);
  for (const u0 of [-9, -6, -3]) {
    f.fill(u0 + 2, L + 1, 2, u0 + 2, L + 3, 5, idOf("cage_bars")); // bars on the east side of each cell
    f.fill(u0, L + 1, 2, u0 + 1, L + 3, 2, idOf("cage_bars"));
    f.fill(u0, L + 1, 2, u0, L + 2, 2, 0); f.mb("gate_iron", u0, L + 1, 2, 0);
    f.set(u0 + 1, L + 1, 4, furn(f, "bunk_low", 0)); f.set(u0, L + 1, 5, idOf("toilet"));
  }
  // evidence room (south-east, v 1..5): an iron door from the second office, lockers, a rack, a locked crate
  f.fill(8, L + 1, 0, 8, L + 2, 0, 0); f.mb("door_iron", 8, L + 1, 0, 0);
  for (const u of [2, 3, 4]) f.set(u, L + 1, 5, idOf("evidence_locker"));
  for (const u of [6, 7]) f.set(u, L + 1, 5, idOf("gun_rack"));
  f.set(9, L + 1, 3, idOf("armoury_crate")); f.set(9, L + 1, 4, idOf("ammo_crate"));
  f.set(1, L + 3, 3, idOf("lantern")); f.set(-5, L + 3, -3, idOf("lantern")); f.set(5, L + 3, -4, idOf("lantern"));
}

/**
 * Query. The plan of a police station.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L: number, rot?: number, palette: string}} site
 */
export const planStation = (gen, {x, z, L, rot = 0, palette}) => makePlan(gen, {
  kind: "police_station", name: "Police station", x, z, L, rot, reach: REACH, pad: PAD, palette, draw: drawStation,
  vehicles: [-8, 0, 8].map(u => ({kind: "police_car", u, v: -13, face: 0})),
});
