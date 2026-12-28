/**
 * The view from a giant's seat. Sitting down in the seat shows what the giant was watching: the wonders, vaults and working places within a radius that
 * grows with the size of the seat (the old ones' seat sees farthest), and the next stop of the trail (the next seat, or the giants' hall). The map keeps
 * these as marks (finds/index.js `seen`), drawn faded like any place you have seen but not visited.
 */
import {findsNear} from "../finds/registry.js";
import {stopOf} from "./trail.js";

/** How far (blocks) each kind of seat sees. A rest seat is as low as the hall armchairs (seat 3 blocks up) and sees the next hills; the old ones' seat is 12 up, so it sees the country. Each radius reads the plans of every cell in it once (about 30 ms a cell on a loaded machine, then cached): these ranges keep the first sit under a second on a free machine. */
export const VIEW_RADIUS = {rest: 320, old: 640};
/** The finds kinds the view shows and the map glyph of each (finds/mapitem.js GLYPHS). */
const SHOWN = [["wonder", "wonder"], ["vault", "vault"], ["works", "works"]];
/** A find this close to the seat is the seat itself or its neighbour on the same hill: not marked. A "pure" vault holds nothing (finds/registry.js scrapTarget skips it too): not marked. */
const SAME_PLACE = 20;
/** Glyphs of the trail stop: the next seat is a wonder of the map, the hall is a building. */
const STOP_GLYPH = {seat: "wonder", hall: "town"};
/** Names of the trail stops on the map. */
const STOP_NAME = {seat: "Giant's seat", hall: "Giants' hall"};

/**
 * Query. The places a seat sees: [{x, z, glyph, name}], the trail's next stop first, then the finds in range nearest first.
 *
 * @param {object} terrain - generator
 * @param {{kind: "rest"|"old", x: number, z: number}} seat
 * @returns {Array<{x: number, z: number, glyph: string, name: string}>}
 */
export function viewFrom(terrain, seat) {
  const stop = stopOf(terrain, seat), out = [];
  if (stop.type !== "none") out.push({x: Math.round(stop.x), z: Math.round(stop.z), glyph: STOP_GLYPH[stop.type], name: STOP_NAME[stop.type]});
  for (const [kind, glyph] of SHOWN) for (const {plan, dist} of findsNear(terrain, kind, seat.x, seat.z, VIEW_RADIUS[seat.kind])) {
    if (dist > SAME_PLACE && !(kind === "vault" && plan.pure)) out.push({x: plan.centre[0], z: plan.centre[1], glyph, name: plan.name});
  }
  return out;
}
