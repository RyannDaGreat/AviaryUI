/**
 * The Yellow Rooms as an Age: one catalog row in the shape ages/catalog.js uses (name, cover, look, pages, spawn, panel view), so the world
 * switch, saving and the linking panel work for it unchanged. `ages/catalog.js` looks rows up here when an id is not one of its own.
 * Plain data (no DOM): the generator and the block registry import it.
 *
 * The look: no sky ever shows (a solid ceiling over the whole level), so the sky colours only set the fog, a dull yellow haze that swallows
 * the far end of long rooms. The time is fixed.
 */
import {FLOOR} from "./layout.js";
import {LEVEL_AGES} from "./levels/ages.js";

/** Biome id of the Yellow Rooms (biomes.js gives it a row): well past the Ages (64..) and the cube world faces and station (96..139); biome ids are bytes (Uint8Array columns), so at most 255. */
export const LIMINAL_BIOME = 232;

export const YELLOW_ROOMS = {
  id: "yellowrooms", name: "The Backrooms", liminal: true, silent: true, cover: "#c4b260", trim: "#f4f0d8", // silent: no music and no stingers there (music/index.js); owner msg 229
  look: {hasSky: false, time: 0.3, rate: 0, zenith: [0.62, 0.56, 0.32], horizon: [0.66, 0.6, 0.34], mix: 0.97, fog: 0.42, mist: 0.5, sunTilt: 0.5, light: [1, 1, 1]},
  blurb: "Low yellow rooms on stacked floors, joined by stair towers and open drops, under humming lights.",
  pages: [
    "Damp carpet, yellow wallpaper, a ceiling of tiles and humming tubes. Every room opens onto another room like it.",
    "People say there are ways out: a hole that drops you home, a door of white light. Nobody says where.",
  ],
  spawn: [10.5, FLOOR + 1, 13.5], yaw: 0, view: {pos: [10, FLOOR + 2.5, 14], at: [10, FLOOR + 2, 4], sway: 1}, // in the first room (liminal/gen.js fixes it at x, z 4..15)
  notes: [], music: null, fauna: [],
};

/** Every Age of the Backrooms: the Yellow Rooms and the other levels (levels/ages.js). */
export const LIMINAL_AGES = [YELLOW_ROOMS, ...LEVEL_AGES];
