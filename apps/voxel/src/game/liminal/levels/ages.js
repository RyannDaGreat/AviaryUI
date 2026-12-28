/**
 * The Age rows of the Backrooms levels beyond the Yellow Rooms (catalog.js lists them; ages/catalog.js looks an id up there). Plain data
 * with no block or generator imports: the Age catalog is loaded everywhere, early. `level: true` sends the Age's terrain to levels/registry.js
 * and its runtime to levels/runtime.js.
 */
import {PLATEAU, COLUMN_H} from "./chasm/terrain.js";
import {TERRACE_SPOT} from "./chasm/spots.js";
import {COLUMN_H as HOTEL_COLUMN_H} from "./hotel/plan.js";
import {LOBBY_SPOT} from "./hotel/spots.js";
import {COLUMN_H as UTILITY_COLUMN_H} from "./utility/terrain.js";
import {ARRIVAL_SPOT as UTILITY_SPOT} from "./utility/spots.js";
import {COLUMN_H as STACKS_H} from "./stacks/terrain.js";
import {BOTTOM_SPOT} from "./stacks/spots.js";

/** Columns of sight in the chasm: the far wall is 140 blocks from the terrace and 280 from the plateau's rim, wide enough to see the whole of it. */
const CHASM_VIEW = 20;

export const CHASM_AGE = {
  id: "chasm", name: "Backrooms: The Maintenance Chasm", liminal: true, level: true, silent: true, cover: "#8c9296", trim: "#dfe4e6", columnHeight: COLUMN_H, viewDistance: CHASM_VIEW,
  look: {hasSky: false, time: 0.45, rate: 0, zenith: [0.36, 0.40, 0.44], horizon: [0.56, 0.58, 0.58], mix: 0.95, fog: 1, mist: 0.25, sunTilt: 0.2, light: [0.5, 0.54, 0.6]},
  blurb: "A gallery of white walls ends at a drop. Across it, a concrete wall as tall as the sky, cut with a thousand identical doors.",
  pages: [
    "A beige room under a stair. A white hall with a wooden floor, and a wall of windows onto a garden indoors. At the hall's end the floor stops.",
    "Across the drop is a wall of doors, each with a green sign. A steel walk reaches it. It is a long way down.",
  ],
  spawn: [TERRACE_SPOT.x, TERRACE_SPOT.y, TERRACE_SPOT.z], yaw: TERRACE_SPOT.yaw,
  view: {pos: [0, PLATEAU + 6, 46], at: [0, PLATEAU - 10, 220], sway: 1},
  notes: [], music: null, fauna: [],
};

/** Columns of sight in the hotel: the atrium is 43 blocks across and the wings run 70 blocks out, so eight columns (128 blocks) show a whole storey's ring and the halls round it. */
const HOTEL_VIEW = 8;

export const HOTEL_AGE = {
  id: "hotel", name: "Backrooms: The Terror Hotel", liminal: true, level: true, silent: true, cover: "#6e1c24", trim: "#d8b46a", columnHeight: HOTEL_COLUMN_H, viewDistance: HOTEL_VIEW,
  look: {hasSky: false, time: 0.8, rate: 0, zenith: [0.05, 0.03, 0.04], horizon: [0.13, 0.07, 0.06], mix: 0.97, fog: 1.1, mist: 0.1, sunTilt: 0.5, light: [0.5, 0.34, 0.28]},
  blurb: "A grand hotel asleep: a marble lobby, red corridors, and an atrium so tall its balconies go on above and below out of sight.",
  pages: [
    "Red carpet and white marble, brass and dark walnut. The lobby is two storeys tall and nobody is at the desk. One elevator stands open with its light on.",
    "Past the arch, the floor stops and the hotel opens upward: balcony on balcony, each with its own colour of wall. Far below, black water. Far above, a skylight.",
  ],
  spawn: [LOBBY_SPOT.x, LOBBY_SPOT.y, LOBBY_SPOT.z], yaw: LOBBY_SPOT.yaw,
  view: {pos: [0, LOBBY_SPOT.y + 8, 60], at: [0, LOBBY_SPOT.y + 12, 0], sway: 1},
  notes: [], music: null, fauna: [],
};

/** Columns of sight in the Utility Halls: the decks are open plan, so a long view down an aisle or a shaft is the point; fog and the dark close it in. */
const UTILITY_VIEW = 10;

export const UTILITY_AGE = {
  id: "utility", name: "Backrooms: The Utility Halls", liminal: true, level: true, silent: true, cover: "#62666c", trim: "#e0782a", columnHeight: UTILITY_COLUMN_H, viewDistance: UTILITY_VIEW,
  look: {hasSky: false, time: 0.5, rate: 0, zenith: [0.04, 0.04, 0.05], horizon: [0.09, 0.09, 0.1], mix: 1, fog: 0.8, mist: 0.15, sunTilt: 0.2, light: [0.26, 0.29, 0.34]},
  blurb: "A parking garage with no outside. Grey pillars, painted numbers, orange and white lights, ramps that climb for ever, and pipes going down into the dark.",
  pages: [
    "Stalls and dusty cars on deck after deck. Some floors are wet, some are dark, some have ceilings you could touch. The numbers on the pillars do not always agree.",
    "In the middle of it all is a shaft you could drop a house down. Pipes run down its walls and ladders go all the way to the water.",
  ],
  spawn: [UTILITY_SPOT.x, UTILITY_SPOT.y, UTILITY_SPOT.z], yaw: UTILITY_SPOT.yaw,
  view: {pos: [UTILITY_SPOT.x + 8, UTILITY_SPOT.y + 2, 0], at: [UTILITY_SPOT.x + 40, UTILITY_SPOT.y, 0], sway: 1},
  notes: [], music: null, fauna: [],
};

/** Columns of sight in the Stacks: 96 blocks, as far as the shafts and streets let you see anyway. A column here costs about 115 ms to generate and mesh (the Yellow Rooms 12, the chasm 17: 40 storeys of walls and light to flood), so the view stays small: 169 columns is about 19 s of one core. */
const STACKS_VIEW = 6;

export const STACKS_AGE = {
  id: "stacks", name: "Backrooms: The Stacks", liminal: true, level: true, silent: true, cover: "#7d858b", trim: "#c9d0d4", columnHeight: STACKS_H, viewDistance: STACKS_VIEW,
  look: {hasSky: false, time: 0.5, rate: 0, zenith: [0.30, 0.34, 0.40], horizon: [0.52, 0.55, 0.58], mix: 0.95, fog: 1, mist: 0.3, sunTilt: 0.15, light: [0.55, 0.6, 0.68]},
  blurb: "Forty floors of grey concrete, streets between them and a stair tower at every corner. Some rooms are upside down. Black specks wheel in the shafts.",
  pages: [
    "Streets of concrete, each floor twelve blocks high, and at every crossing a stair tower that goes from the bottom to the roof.",
    "Between the streets: halls of small rooms, shafts a hundred blocks wide with water at the bottom, and islands floating over a drop that has no end.",
  ],
  spawn: [BOTTOM_SPOT.x, BOTTOM_SPOT.y, BOTTOM_SPOT.z], yaw: BOTTOM_SPOT.yaw,
  view: {pos: [20, 40, 20], at: [0, 200, 0], sway: 1},
  notes: [], music: null, fauna: [],
};

/** Every level Age row, in the order of the levels (registry.js). */
export const LEVEL_AGES = [CHASM_AGE, HOTEL_AGE, UTILITY_AGE, STACKS_AGE];
