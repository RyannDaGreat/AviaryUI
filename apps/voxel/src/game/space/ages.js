/**
 * The cube worlds as Ages: one catalog row each, in the shape ages/catalog.js uses (name, cover, look, pages, spawn, panel view), so linking books,
 * the book screen, the live panel, the world switch and saving work for them unchanged. `ages/catalog.js` looks rows up here when an id is not
 * one of its own. Plain data (no DOM): the generator and the block registry import it.
 */
import {CUBE_WORLDS, STATION, STATION_BIOME, cubeWorld} from "./worlds.js";
import {padSpawn} from "./station.js";
import {stationSpawn, DECK_Y} from "./orbitalPlan.js";

/** Height of the linking panel's camera over the pad, and how far south of it (blocks). */
const VIEW_HEIGHT = 22, VIEW_BACK = 34;

/**
 * Pure function. The Age row of a cube world.
 *
 * @param {object} w - a CUBE_WORLDS row
 * @returns {object}
 * @example cubeAge(CUBE_WORLDS[0]).spawn // [0.5, 47, 4.5]
 */
export function cubeAge(w) {
  const y = w.arrival.y;
  return {
    id: w.id, name: w.name, cube: true, cover: w.cover, trim: w.trim, look: w.look, blurb: w.blurb, pages: [...w.pages, w.reason],
    spawn: padSpawn(y), yaw: 0, view: {pos: [0, y + VIEW_HEIGHT, VIEW_BACK], at: [0, y + 2, 0], sway: 4}, notes: [], music: null, fauna: [],
  };
}

export const CUBE_AGES = CUBE_WORLDS.map(cubeAge);

/** The station panel's camera: up over the bay and back from it (blocks). */
const STATION_VIEW_HEIGHT = 30, STATION_VIEW_BACK = 50;

/**
 * Pure function. The Age row of the Orbital Station's world: its own biome; `station` picks its generator (orbital.js, in ages/terrainAge.js); the
 * Moon's black sky with the day stopped.
 * @example stationAge().spawn // [0.5, 33, -41.5]
 */
export function stationAge() {
  return {
    id: STATION.id, name: STATION.name, station: true, biome: STATION_BIOME, cover: STATION.cover, trim: STATION.trim,
    look: {...cubeWorld("moon").look, time: 0.25, rate: 0}, blurb: "A station in orbit round your world: a docking bay open to space, a book room, a store, a control room and a glass gallery.",
    pages: ["Catch it with a ship, slow down beside it, and you are taken into its bay.", "Climb out of the bay to leave. The book room holds a lectern for every world of the belt."],
    spawn: stationSpawn(), yaw: 0, view: {pos: [0, DECK_Y + STATION_VIEW_HEIGHT, STATION_VIEW_BACK], at: [0, DECK_Y, 0], sway: 6}, notes: [], music: null, fauna: [],
  };
}

/** Every Age row of the belt: the cube worlds and the station. */
export const BELT_AGES = [...CUBE_AGES, stationAge()];
