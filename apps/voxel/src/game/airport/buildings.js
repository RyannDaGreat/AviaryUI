/**
 * The airport's other buildings: the hangars (open to the taxiway, with a workshop corner), the control tower (a stair in the shaft, a glass cab with desks and a controller), and the fuel
 * depot (fence, tanks, a refuelling truck, pumps). Every function draws into a frame (local u, v, y at pad level `L`), clipped to the column being generated.
 */
import {B} from "./blocks.js";
import {HANGARS, HANGAR_H, TOWER, FUEL, GATES} from "./layout.js";
import {SIGNS} from "./lore.js";
import {put} from "../furniture/place.js";
import {fenceRing} from "../military/build.js";
import {signPost, sized, drawBaggageTrain} from "./draw.js";

/** Height of the shaft's windows (rows over the pad) and the cab's glass wall in rows. */
const WINDOW_ROWS = [4, 8, 12], CAB_GLASS = 4;
/** The pillars of a hangar's open front stand this far apart. */
const PILLAR_STEP = 8;

/** Command. A hangar: a concrete floor, three walls of plate, a roof, an open south front under a lintel with pillars, a workshop corner, lamps. The plane is added by runtime.js. */
export function drawHangar(f, L, {u0, u1, v0, v1}, number) {
  f.fill(u0, L, v0, u1, L, v1, B.concrete);
  f.fill(u0, L + 1, v0, u1, L + HANGAR_H + 1, v1, 0);
  for (let y = L + 1; y <= L + HANGAR_H; y++) { f.fill(u0, y, v0, u1, y, v0, B.hull_plate); f.fill(u0, y, v0, u0, y, v1, B.hull_plate); f.fill(u1, y, v0, u1, y, v1, B.hull_plate); }
  for (let v = v0 + 3; v < v1; v += 6) for (const u of [u0, u1]) f.fill(u, L + 5, v, u, L + 6, v + 1, B.glass); // windows in the side walls
  for (let u = u0 + 4; u < u1; u += 6) f.fill(u, L + 6, v0, u, L + 7, v0, B.glass); // and the back wall
  f.fill(u0, L + HANGAR_H + 1, v0, u1, L + HANGAR_H + 1, v1, B.slate_tile);
  f.fill(u0, L + HANGAR_H, v1, u1, L + HANGAR_H, v1, B.concrete_red); // the lintel over the open front
  for (let u = u0 + PILLAR_STEP; u < u1 - 2; u += PILLAR_STEP) f.fill(u, L + 1, v1, u, L + HANGAR_H - 1, v1, B.iron_plate);
  f.fill(u0, L + 1, v1, u0, L + HANGAR_H - 1, v1, B.iron_plate); f.fill(u1, L + 1, v1, u1, L + HANGAR_H - 1, v1, B.iron_plate);
  for (let u = u0 + 5; u < u1 - 3; u += 7) f.set(u, L + HANGAR_H - 1, v0 + 6, B.hang_lantern);
  const left = u0 + 2, right = u1 - 2, back = v0 + 1;
  f.set(left, L + 1, back, B.workbench); f.set(left + 1, L + 1, back, B.workbench); put(f, left + 3, L + 1, back, "rack_bay_boxes", 2); put(f, left + 4, L + 1, back, "filing_cabinet", 2);
  for (const u of [right, right - 1]) { f.set(u, L + 1, back, B.barrel); f.set(u, L + 1, back + 1, B.crate); }
  f.set(left, L + 1, back + 1, B.crate); f.set(left, L + 2, back + 1, B.crate);
  signPost(f, L, u1 + 2, v1 + 1, 2, SIGNS.hangar(number), 3, 1.5);
}

/** Pure function. The cells of the tower's stair ring, from the door cell round the 5 wide interior to the cell beside it: [du, dv] offsets from the shaft's middle. @example towerRing().length // 16 */
export function towerRing() {
  const ring = [[0, 2], [-1, 2], [-2, 2]];
  for (const dv of [1, 0, -1, -2]) ring.push([-2, dv]);
  for (const du of [-1, 0, 1, 2]) ring.push([du, -2]);
  for (const dv of [-1, 0, 1, 2]) ring.push([2, dv]);
  ring.push([1, 2]);
  return ring;
}

/** Command. The control tower: a plaster shaft with a door on the south, a stair of solid steps round the inside (one block up per cell), windows, then a glass cab with desks, a roof, a mast and a lamp. */
export function drawTower(f, L) {
  const {u, v, half, shaft, cab} = TOWER, inner = half - 1, floor = L + shaft, ring = towerRing();
  f.fill(u - half, L + 1, v - half, u + half, floor + CAB_GLASS + 2, v + half, 0);
  for (let y = L + 1; y < floor; y++) {
    f.fill(u - half, y, v - half, u + half, y, v - half, B.plaster_white); f.fill(u - half, y, v + half, u + half, y, v + half, B.plaster_white);
    f.fill(u - half, y, v - half, u - half, y, v + half, B.plaster_white); f.fill(u + half, y, v - half, u + half, y, v + half, B.plaster_white);
  }
  f.fill(u - half, L + 1, v + half, u + half, L + 1, v + half, B.concrete_red); // a red base course
  for (const y of WINDOW_ROWS.map(r => L + r)) for (const [du, dv] of [[0, -half], [0, half], [-half, 0], [half, 0]]) f.set(u + du, y, v + dv, B.glass_blue);
  f.fill(u, L + 1, v + half, u, L + 2, v + half, 0); // the door
  ring.forEach(([du, dv], k) => f.fill(u + du, L, v + dv, u + du, L + k, v + dv, B.stone_brick)); // the stair: cell k is k blocks over the floor
  f.fill(u - inner, floor, v - inner, u + inner, floor, v + inner, B.plaster_gray);
  f.fill(u - cab, floor, v - cab, u + cab, floor, v + cab, B.iron_grating); f.fill(u - inner, floor, v - inner, u + inner, floor, v + inner, B.plaster_gray);
  for (const k of [ring.length - 3, ring.length - 2, ring.length - 1]) f.set(u + ring[k][0], floor, v + ring[k][1], 0); // the hatch the stair comes up through: three cells, so the last step up has head room
  f.fill(u - cab, floor + 1, v - cab, u + cab, floor + CAB_GLASS, v + cab, 0);
  for (let y = floor + 1; y <= floor + CAB_GLASS; y++) for (let d = -cab; d <= cab; d++) for (const [a, b] of [[d, -cab], [d, cab], [-cab, d], [cab, d]]) f.set(u + a, y, v + b, Math.abs(a) === cab && Math.abs(b) === cab ? B.iron_plate : B.glass);
  f.fill(u - cab - 1, floor + CAB_GLASS + 1, v - cab - 1, u + cab + 1, floor + CAB_GLASS + 1, v + cab + 1, B.slate_tile);
  f.fill(u, floor + CAB_GLASS + 2, v, u, floor + CAB_GLASS + 5, v, B.iron_plate);
  f.set(u, floor + CAB_GLASS + 6, v, B.lantern);
  for (const du of [-2, 0, 2]) { put(f, u + du, floor + 1, v - cab + 1, "desk_pc_white", 2); put(f, u + du, floor + 1, v - cab + 2, "chair_office_teal", 0); }
  put(f, u - cab + 1, floor + 1, v + 1, "lamp_floor_white"); put(f, u + cab - 1, floor + 1, v + 1, "plant_fern");
  f.spawn("gnome", u, floor + 1, v + 1, {shop: "airport_tower"});
  f.prop("textplane", u, L + 2.6, v + half + 0.1, sized({text: SIGNS.tower, rot: f.face(2), w: 4, h: 1.4, style: "sign"}));
}

/** Command. A disc of blocks: a vertical tank of radius r. */
const tank = (f, L, cu, cv, r, h) => {
  for (let du = -r; du <= r; du++) for (let dv = -r; dv <= r; dv++) {
    if (du * du + dv * dv > r * r + 1) continue;
    f.fill(cu + du, L + 1, cv + dv, cu + du, L + h, cv + dv, B.hull_snow);
    f.set(cu + du, L + 3, cv + dv, B.concrete_red);
    f.set(cu + du, L + h + 1, cv + dv, B.iron_plate);
  }
  f.set(cu, L + h + 2, cv, B.lantern);
};

/** Command. The fuel depot: a fence with a gate, three tanks, a refuelling truck, a pump island with a lamp and the warning sign on the gate. */
export function drawFuel(f, L) {
  const {u0, u1, v0, v1, gate, tanks, radius, height} = FUEL;
  f.fill(u0, L, v0, u1, L, v1, B.gravel);
  fenceRing(f, L, {u0, u1, v0, v1, gap: (u, v) => v === v1 && u >= gate[0] && u <= gate[1]});
  for (const [cu, cv] of tanks) tank(f, L, cu, cv, radius, height);
  const tu = 76, tv = -68; // the truck: a red cab, a white tank on its back, dark wheels
  f.fill(tu, L + 1, tv, tu + 1, L + 2, tv + 2, B.concrete_red); f.fill(tu, L + 2, tv, tu, L + 2, tv + 2, B.glass);
  f.fill(tu + 2, L + 1, tv, tu + 7, L + 2, tv + 2, B.hull_snow); f.fill(tu + 2, L + 3, tv + 1, tu + 7, L + 3, tv + 1, B.hull_snow);
  for (const du of [0, 4]) { f.set(tu + du, L, tv - 1, B.hull_dark); f.set(tu + du, L, tv + 3, B.hull_dark); }
  f.fill(66, L + 1, v1 - 3, 67, L + 1, v1 - 3, B.concrete_yellow); f.fill(66, L + 2, v1 - 3, 66, L + 4, v1 - 3, B.iron_plate); f.set(66, L + 5, v1 - 3, B.lamp_post);
  f.prop("textplane", Math.round((gate[0] + gate[1]) / 2), L + 3, v1 - 0.4, sized({text: SIGNS.fuel, rot: f.face(2), w: 3.4, h: 1.7, style: "sign"}));
  f.spawn("gnome", 74, L + 1, -66, {shop: "airport_crew"});
}

/** Command. The ground crew's apron: two baggage trains and a gnome by the first gate that sells charters. */
export function drawApronLife(f, L) {
  drawBaggageTrain(f, L, 42, -46); drawBaggageTrain(f, L, -58, -46); drawBaggageTrain(f, L, 40, -30);
  f.spawn("gnome", GATES.u[0] + 6, L + 1, GATES.planeV - 4, {shop: "airport_pilot"});
  f.spawn("gnome", GATES.u[3] - 2, L + 1, GATES.planeV - 6, {role: "ground crew"});
  f.spawn("gnome", GATES.u[2] + 6, L + 1, GATES.planeV - 6, {role: "ground crew"});
}

/** Command. The two hangars. */
export function drawHangars(f, L) { HANGARS.forEach((h, i) => drawHangar(f, L, h, i + 1)); }
