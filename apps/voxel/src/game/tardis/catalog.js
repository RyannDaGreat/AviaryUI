/**
 * The inside of the Tardis as an Age: one catalog row in the shape ages/catalog.js uses (name, cover, look, pages, spawn), so the world switch, saving and the Age code work for it unchanged.
 * Plain data (no DOM): the generator and the block registry import it. `ageById` (ages/catalog.js) looks the id up here, as it does for the Yellow Rooms.
 * The look: no sky ever shows (a solid ceiling over the whole building), so the sky colours only set the haze at the far end of the long corridors. The time is fixed.
 */
import {FLOOR, ARRIVAL} from "./plan.js";

/** Biome id of the inside (biomes.js gives it a row). Biome ids are bytes (Uint8Array columns); 232 is the Yellow Rooms, 240..248 Low Tide. */
export const TARDIS_BIOME = 233;
/** Id of the Age (and of the place in Warp). */
export const TARDIS_ID = "tardis";

export const TARDIS_AGE = {
  id: TARDIS_ID, name: "The Tardis", tardis: true, silent: true, cover: "#1c4a9e", trim: "#f2f4f8",
  look: {time: 0.3, rate: 0, zenith: [0.55, 0.62, 0.78], horizon: [0.6, 0.66, 0.8], mix: 0.97, fog: 0.9, mist: 0.1, sunTilt: 0.5, light: [1, 1, 1]},
  blurb: "A blue police box, and inside it a white hall with round lights in the walls, a six-sided console and a glass column that rises and falls. It is bigger on the inside.",
  pages: [
    "From outside it is a blue box on a street corner. Inside there is a hall, then corridors, then a library and a wardrobe and a workshop, and the hum never stops.",
    "Pull the big lever on the console and the box leaves. Where it lands is a matter for the dial.",
  ],
  spawn: [ARRIVAL.x, FLOOR + 1, ARRIVAL.z], yaw: ARRIVAL.yaw, view: {pos: [0.5, FLOOR + 4, -9], at: [0.5, FLOOR + 2, 0], sway: 1},
  notes: [], music: null, fauna: [],
};
