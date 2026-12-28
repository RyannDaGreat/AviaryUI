/**
 * The boat pond: an oval basin of water with a stone quay and a plank pier, a boathouse, lamps, and boats: two tied to the pier, one that sails
 * across the pond and back. A fisher stands on the pier. Layout in a frame with the pond's long side along u and the boathouse on the -v shore.
 */
import {ID} from "../../../blocks.js";
import {makeFrame} from "../../kit.js";
import {drawHouse, drawLamp} from "../../buildings.js";
import {planFixed, roll, WATER} from "../vaults/shared.js";

/** The pond: half lengths (u, v) and depth. The quay is the ring of cells up to this much bigger. */
const HALF_U = 11, HALF_V = 6, DEPTH = 3, QUAY = 1.18;
/** The pier: from the shore at -v to this v, half width. */
const PIER_TO = 3, PIER_HALF = 1;
/** Where the boathouse stands (v, on the shore) and the sailing boat's route ends (u). */
const HOUSE_V = -13, ROUTE_U = 8;
const REACH = 20, LEVEL = [-15, -16, 15, 12];

/** Pure function. A cell's radius in the pond's oval (1 at the shore). @example oval(11, 0) // 1 */
const oval = (u, v) => Math.hypot(u / HALF_U, v / HALF_V);

/** Command. The pond's drawing in a frame `f` at ground level L. */
function drawPond(f, b, {L, seed}) {
  for (let u = -HALF_U - 2; u <= HALF_U + 2; u++) for (let v = -HALF_V - 2; v <= HALF_V + 2; v++) {
    const r = oval(u, v);
    if (r <= 1) { f.fill(u, L - DEPTH + 1, v, u, L, v, 0); f.set(u, L - DEPTH, v, ID.clay); f.fill(u, L - DEPTH + 1, v, u, L - 1, v, WATER); }
    else if (r <= QUAY) f.set(u, L, v, ID.stone_brick);
  }
  // pier on posts
  f.fill(-PIER_HALF, L, -HALF_V - 2, PIER_HALF, L, PIER_TO, ID.oak_planks);
  for (const v of [-HALF_V + 1, -1, PIER_TO]) for (const u of [-PIER_HALF, PIER_HALF]) f.fill(u, L - DEPTH + 1, v, u, L - 1, v, ID.oak_log);
  drawLamp(f, -PIER_HALF - 1, L, -HALF_V - 1); drawLamp(f, PIER_HALF + 1, L, -HALF_V - 1); f.set(0, L + 1, PIER_TO, ID.lantern);
  f.spawn("gnome", 0, L + 1, -HALF_V);
  // boats: two moored on each side of the pier, one sailing across the pond
  f.prop("boat", -PIER_HALF - 2, L, -2, {moored: true});
  f.prop("boat", PIER_HALF + 2, L, 0, {moored: true, cloth: "#a8472f"});
  const route = [[f.wx(-ROUTE_U, 3), f.wz(-ROUTE_U, 3)], [f.wx(ROUTE_U, 4), f.wz(ROUTE_U, 4)]];
  f.prop("boat", -ROUTE_U, L, 3, {route, rate: 1.2, cloth: "#3a6a9a"});
  // the boathouse on the north shore, door toward the water (a frame turned half a turn, standing at the shore)
  const house = makeFrame(b, f.wx(0, HOUSE_V), f.wz(0, HOUSE_V), (f.rot + 2) % 4);
  drawHouse(house, {L, hw: 3, d: 5, H: 3, wall: "plaster_white", beam: "oak_log", floor: "oak_planks", roof: "shingle_blue", variant: 1, flowers: false, chimney: true});
  f.set(-5, L + 1, HOUSE_V + 2, ID.barrel); f.set(5, L + 1, HOUSE_V + 2, ID.crate);
  for (let k = 0; k < 8; k++) {
    const a = roll(seed, k, 0, L, 3) * Math.PI * 2, u = Math.round(Math.cos(a) * (HALF_U + 2)), v = Math.round(Math.sin(a) * (HALF_V + 2));
    if (oval(u, v) > QUAY && f.get(u, L + 1, v) === 0) f.set(u, L + 1, v, ID.reed);
  }
}

/** The boat pond type. */
export const HARBOUR = {
  key: "harbour", name: "Boat Pond", weight: 2, reach: REACH, poi: "works",
  plan: (gen, spec) => planFixed(spec, REACH, LEVEL, drawPond),
};
