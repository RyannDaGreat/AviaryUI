/**
 * A Hesper site in world cells: where the places to visit are (Places rows, the demo), which room holds a block (narration), where the
 * beam pads are (runtime). Model cells (model.js) plus the site's origin and keel.
 */
import {shipModel, roomOfCell} from "./model.js";
import {stationSpots} from "./station.js";
import {SAUCER, BRIDGE, ENGINE, LANTERN, HULL_DECKS} from "./layout.js";

/** Cells behind the bridge's middle where a visitor stands, looking at the window arc; the window row looked at. */
const BRIDGE_STAND = 6, WINDOW_ROW = 3;
/** Engineering: a visitor stands this many cells inside the front wall, looking down the room at the core. */
const ENGINE_STAND = 2, CORE_LOOK_ROW = 2;
/** A visitor in the Lantern stands this far behind its middle. */
const LANTERN_STAND = 6;
/** Size (cells) of a focus that hides itself (startcheck.js `size`): the window arc and the core are big. */
const FOCUS_SIZE = 4;

/**
 * Pure function. A model cell [u, h, v] as a world cell.
 *
 * @example toWorld({x: 100, z: 200, keel: 300}, [1, 2, 3]) // [101, 302, 203]
 */
export const toWorld = (site, [u, h, v]) => [site.x + u, site.keel + h, site.z + v];

/**
 * Pure function. A Places spot (places.js: feet cell middle, yaw 0 looks -z, exact) from a world cell, a yaw and an optional focus point.
 *
 * @example arrival([10, 60, 20], Math.PI).x // 10.5
 */
const arrival = ([x, y, z], yaw, focusAt) => ({x: x + 0.5, y, z: z + 0.5, yaw, pitch: 0, exact: true, ...(focusAt ? {focus: {at: focusAt, size: FOCUS_SIZE}} : {})});

/**
 * Query (reads the shared model). The spot of a named place of a site: "bridge", "engineering", "lantern" or "station".
 *
 * @param {object} site @param {string} name
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number, exact: boolean, focus?: object}}
 */
export function placeSpot(site, name) {
  const cv = SAUCER.cv, w = cell => toWorld(site, cell), mid = ([x, y, z]) => [x + 0.5, y + 0.5, z + 0.5];
  if (name === "bridge") return arrival(w([0, BRIDGE.f + 1, cv + BRIDGE_STAND]), 0, mid(w([0, BRIDGE.f + WINDOW_ROW, cv - BRIDGE.R])));
  if (name === "engineering") { const f = HULL_DECKS[0].f; return arrival(w([0, f + 1, ENGINE.v0 + ENGINE_STAND]), Math.PI, mid(w([0, f + CORE_LOOK_ROW, ENGINE.core]))); }
  if (name === "lantern") return arrival(w([0, LANTERN.f + 1, cv + LANTERN_STAND]), 0, null);
  if (name === "station") { const s = stationSpots(site.station); return arrival(s.stand, 0, mid([s.pad[0], s.pad[1] - 1, s.pad[2]])); }
  throw new Error(`ship: no place "${name}"`);
}

/**
 * Query (reads the shared model). The room of a site that holds a world cell (walls, floor and ceiling count), or null.
 */
export function roomAt(site, x, y, z) {
  return roomOfCell(shipModel().rooms, x - site.x, y - site.keel, z - site.z);
}

/**
 * Query (reads the shared model). The beam pads of a site: the ship's (where a beam up lands, and its cells) and the station's.
 *
 * @returns {{ship: {land: number[], cells: number[][]}, station: {land: number[], cells: number[][]}}}
 */
export function beamPads(site) {
  const {beam} = shipModel(), st = stationSpots(site.station).pad, cells = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) cells.push([st[0] + dx, st[1] - 1, st[2] + dz]);
  return {ship: {land: toWorld(site, beam.land), cells: beam.pads.map(p => toWorld(site, p))}, station: {land: st, cells}};
}
