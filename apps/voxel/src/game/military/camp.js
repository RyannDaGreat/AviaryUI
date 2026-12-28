/**
 * The army camp: a fenced yard 45 x 37 with a gate and two sandbag nests at the front, a watch tower at each corner, two barracks, a command
 * tent, a mess hall, an armoury with locked crates, a vehicle hangar with a tank, a jeep in the yard, a helipad, fuel drums and razor wire along the
 * fence. No guards. Loot: footlockers and ammo crates are open; armoury crates need the Armoury Key from the command tent (or a blast).
 */
import {ID} from "../blocks.js";
import {building, fenceRing, furn, idOf, makePlan, sandbagWall, watchTower} from "./build.js";

/** Half sizes of the fenced yard (blocks from the middle). */
const HU = 22, HV = 18;
/** The gate: its west edge (u) and width in blocks (three double gates, open): wide enough for the tank, which is 5 blocks wide. */
const GATE_U0 = -3, GATE_WIDTH = 6;
/** Pad radius (flat) and plan half size (pad plus blend); the plan stays inside a 220 block cell. */
const PAD = 30, REACH = 40;
/** Cell size of the natural camp kind, and the chance a cell holds one. Camps are rare: half the cells try, few have flat enough ground clear of everything else (about one per square kilometre), cells 220 blocks wide. */
export const CAMP_GRID = {cell: 220, margin: 46, chance: 0.5, tries: 30, salt: 7800};

/** Command. The tent: a stepped cloth roof with a ridge along u, side walls at both ends of u, an entrance on the east end. */
function tent(f, L, pal, u0, v0, u1, v1) {
  const cloth = idOf(pal.tent), mid = Math.round((v0 + v1) / 2), ENTRANCE_HALF = 1, ENTRANCE_HEIGHT = 2;
  f.fill(u0, L, v0, u1, L, v1, idOf("plaster_gray"));
  f.fill(u0, L + 1, v0, u1, L + 5, v1, 0, id => id !== 0);
  for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) {
    const top = L + 4 - Math.abs(v - mid);
    f.set(u, top, v, cloth);
    if (u !== u0 && u !== u1) continue;
    const entrance = u === u1 && Math.abs(v - mid) <= ENTRANCE_HALF;
    for (let y = L + 1; y < top; y++) if (!(entrance && y <= L + ENTRANCE_HEIGHT)) f.set(u, y, v, cloth);
  }
}

/** The helipad: its west and north corner (u, v) and its side in blocks. */
const HELI_U0 = -5, HELI_V0 = 8, HELI_SIZE = 9;
/** The painted H: legs this many blocks in from the west and east edges, running from this many blocks in from the north and south edges. */
const H_INSET = 2, H_END = 1;
/** Blocks of the pad: plain concrete the grey of the helipad plate, and the yellow paint of the H. */
const PAD_CONCRETE = "concrete_dark", PAD_PAINT = "concrete_yellow";

/**
 * Command. The helipad: a square of plain concrete with one big H painted on it (a grid of H plates read as many small H's).
 * Writes the ground layer L only.
 */
function helipad(f, L) {
  const u1 = HELI_U0 + HELI_SIZE - 1, v1 = HELI_V0 + HELI_SIZE - 1, paint = idOf(PAD_PAINT);
  f.fill(HELI_U0, L, HELI_V0, u1, L, v1, idOf(PAD_CONCRETE));
  const left = HELI_U0 + H_INSET, right = u1 - H_INSET, mid = HELI_V0 + (HELI_SIZE - 1) / 2;
  for (const u of [left, right]) f.fill(u, L, HELI_V0 + H_END, u, L, v1 - H_END, paint);
  f.fill(left, L, mid, right, L, mid, paint);
}

/** Command. Draws the whole camp. */
function drawCamp(f, b, {L, pal}) {
  const wall = {wall: pal.wall, floor: pal.floor, roof: pal.roof};
  // yard, road, fence with a gate gap, razor wire inside it
  f.fill(-HU, L, -HV, HU, L, HV, idOf(pal.yard));
  f.fill(GATE_U0, L, -HV, GATE_U0 + GATE_WIDTH - 1, L, HV, idOf("concrete"));
  f.fill(-HU, L + 1, -HV, HU, L + 8, HV, 0, id => id !== 0);
  fenceRing(f, L, {u0: -HU, v0: -HV, u1: HU, v1: HV, gap: (u, v) => v === -HV && u >= GATE_U0 && u < GATE_U0 + GATE_WIDTH});
  for (let u = GATE_U0; u < GATE_U0 + GATE_WIDTH; u += 2) f.mb("gate_iron_double", u, L + 1, -HV, 0, {corner: true, open: 1});
  for (let k = -HU + 3; k < HU - 2; k += 2) { if (k < GATE_U0 - 1 || k > GATE_U0 + GATE_WIDTH) f.set(k, L + 1, -HV + 1, idOf("razor_wire")); f.set(k, L + 1, HV - 1, idOf("razor_wire")); }
  for (let k = -HV + 3; k < HV - 2; k += 2) { f.set(-HU + 1, L + 1, k, idOf("razor_wire")); f.set(HU - 1, L + 1, k, idOf("razor_wire")); }
  for (const side of [-1, 1]) { sandbagWall(f, L, pal, side * 6, -HV + 3, side * 9, -HV + 3); sandbagWall(f, L, pal, side * 6, -HV + 3, side * 6, -HV + 5); }
  // watch towers at the corners
  for (const [u, v, face] of [[-HU + 2, -HV + 2, 1], [HU - 2, -HV + 2, 3], [-HU + 2, HV - 2, 1], [HU - 2, HV - 2, 3]]) watchTower(f, L, pal, u, v, face);
  // barracks
  for (const [u0, u1, door] of [[-18, -6, "e"], [6, 18, "w"]]) {
    building(f, L, {u0, v0: -14, u1, v1: -8, h: 3, ...wall, doors: [{side: door, at: -11}]});
    for (let u = u0 + 2; u <= u1 - 2; u += 3) { f.set(u, L + 1, -13, furn(f, "bunk_low", 2)); f.set(u, L + 2, -13, furn(f, "bunk_up", 2)); }
    f.set(door === "e" ? u1 - 1 : u0 + 1, L + 1, -9, idOf("footlocker")); f.set(door === "e" ? u1 - 1 : u0 + 1, L + 1, -12, idOf("footlocker"));
  }
  // command tent (west) with the key locker, a desk and a bed
  tent(f, L, pal, -18, -4, -9, 2);
  f.set(-17, L + 1, -3, idOf("officer_locker")); f.set(-17, L + 1, 1, idOf("footlocker"));
  f.set(-14, L + 1, -1, furn(f, "desk_oak", 1)); f.set(-12, L + 1, -1, furn(f, "chair_office_black", 3)); f.set(-14, L + 2, -1, idOf("lamp_desk"));
  // mess hall (east)
  building(f, L, {u0: 9, v0: -4, u1: 18, v1: 2, h: 3, ...wall, doors: [{side: "w", at: -1}]});
  for (const v of [-2, 0]) for (const u of [12, 15]) f.set(u, L + 1, v, furn(f, "table_dining_white", 0));
  f.set(17, L + 1, -3, idOf("footlocker")); f.set(17, L + 1, 1, idOf("ammo_crate"));
  // armoury: thick walls, locked crates, racks
  building(f, L, {u0: -18, v0: 5, u1: -8, v1: 13, h: 4, wall: pal.wall2, floor: pal.floor, roof: pal.roof, doors: [{side: "e", at: 9}], windows: false});
  for (const v of [6, 8, 10, 12]) f.set(-17, L + 1, v, idOf("armoury_crate"));
  for (const u of [-15, -13, -11]) f.set(u, L + 1, 6, idOf("gun_rack"));
  for (const u of [-16, -14]) f.set(u, L + 1, 12, idOf("ammo_crate"));
  f.set(-9, L + 3, 9, idOf("lantern"));
  // vehicle hangar: a roof on posts over a concrete floor, supply crates at the back
  f.fill(6, L, 5, 20, L, 16, idOf("concrete"));
  for (const [u, v] of [[6, 5], [20, 5], [6, 16], [20, 16], [20, 10]]) f.fill(u, L + 1, v, u, L + 6, v, idOf("iron_plate"));
  f.fill(6, L + 7, 5, 20, L + 7, 16, idOf(pal.roof));
  for (const v of [6, 8, 12, 14]) f.set(19, L + 1, v, idOf("supply_crate")); // against the east posts, so the tank can drive out west
  f.set(19, L + 1, 15, idOf("ammo_crate"));
  // helipad with fuel drums
  helipad(f, L);
  for (const [u, v] of [[-6, 17], [-7, 17], [4, 17]]) f.set(u, L + 1, v, ID.barrel);
  for (const [u, v] of [[-7, 4], [-6, 4]]) f.set(u, L + 1, v, ID.barrel);
  // lamps along the road
  for (const v of [-12, -2, 4]) { f.fill(3, L + 1, v, 3, L + 3, v, idOf("iron_plate")); f.set(3, L + 4, v, idOf("lantern")); }
}

/** The crew of the camp's machines: what jumps out when one is nearly dead, and how many. */
const CAMP_CREW = {kind: "bandit_rifleman", size: 2};

/**
 * Query. The plan of an army camp.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L: number, rot?: number, palette: string}} site
 * @returns {object}
 */
export const planCamp = (gen, {x, z, L, rot = 0, palette}) => makePlan(gen, {
  kind: "army_camp", name: "Army camp", x, z, L, rot, reach: REACH, pad: PAD, palette, draw: drawCamp,
  vehicles: [{kind: "tank", u: 13, v: 10, face: 3, crew: CAMP_CREW}, {kind: "jeep", u: -1, v: -3, face: 0}, {kind: "mech1", u: -6, v: -3, face: 0, crew: CAMP_CREW}], // the tank and the scout walker have crews that wake when they see you
});
