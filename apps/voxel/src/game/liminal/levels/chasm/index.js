/**
 * The Maintenance Chasm: a canyon world of terraced cliffs, huge concrete slabs pierced by hundreds of identical lit openings, a catwalk across
 * the drop and, on the plateau, the gallery wing (the beige household room under it, the white hall, the courtyard of windows, the fire exit).
 * The first Backrooms video's middle third (its sources and where it is uncertain: agents/reports/backrooms-first-video.md).
 * Not yellow: pale cliff stone, grey slab concrete, green exit signs, a sky of cloud.
 */
import {chasmGenerator} from "./gen.js";
import {PLATEAU as P, CHASM_SLAB, DOOR_OPENING} from "./terrain.js";
import {HOUSE_SPOT, FIRE_SPOT, TERRACE_SPOT, SLAB_DOOR_TO} from "./spots.js";
import {CHASM_AGE} from "../ages.js";

/** Floor block of the household room: 12 under the plateau (gallery.js). */
const PH = P - 12;

export const CHASM = {
  id: CHASM_AGE.id, age: CHASM_AGE,
  generator: seed => chasmGenerator(seed),
  greet: "Wind comes up from far below. Behind you, a long white hall.",
  drone: {tones: [[38, 0.16], [57, 0.07, 0.05]], bands: [{color: "pink", type: "bandpass", f: 300, q: 0.6, g: 0.9, wobble: [0.09, 0.3], sweep: [0.07, 180]}, {color: "brown", type: "lowpass", f: 120, g: 0.5}]},
  hear: () => 0.8,
  spook: "vast",
  fall: null,
  /** Query. The portals worth knowing: the fire exit (to the Yellow Rooms) and the slab's door (when its level exists). */
  portals: () => [{id: "fire_exit", at: [0, P - 5, -61], to: "yellowrooms"}, ...(SLAB_DOOR_TO ? [{id: "slab_door", at: [0, DOOR_OPENING.y0, CHASM_SLAB.z0 + DOOR_OPENING.depth], to: SLAB_DOOR_TO}] : [])],
  /** Query. Where a player coming from another level arrives. */
  entry(from, seed, dest) {
    if (from === "yellowrooms") return dest?.arrive === "fire" ? {...FIRE_SPOT} : {...HOUSE_SPOT};
    if (from === SLAB_DOOR_TO) return {x: 0.5, y: DOOR_OPENING.y0, z: CHASM_SLAB.z0 + DOOR_OPENING.depth - 3.5, yaw: 0};
    return null;
  },
  entryFirst: () => ({...TERRACE_SPOT}),
  fireSpot: FIRE_SPOT,
  /**
   * The Places rows and demos of the level: {key, label, blurb, x, y, z, yaw, pitch?, time?}. Spots are where the feet go; `yaw` 0 looks toward -z.
   * `demo: true` marks the spots that also start a demo.
   */
  places: [
    {key: "terrace", label: "The edge at the end of the hall", demo: true, name: "The Maintenance Chasm", icon: "mdi:wall", ...TERRACE_SPOT, pitch: 0,
      blurb: "The long white hall stops. A steel walk goes out into nothing over a drop of two hundred blocks, to a wall of doors that fills the other side of the sky."},
    {key: "catwalk", label: "The steel walk, halfway", x: 0, y: P + 1, z: 128.5, yaw: Math.PI, pitch: -0.1,
      blurb: "Grating under your feet, rails at your hip, and a long way down on both sides, in fog. The wind is steady."},
    {key: "slabdoor", label: "The wall of doors", x: 0, y: P + 1, z: 196.5, yaw: Math.PI, pitch: 0.1,
      blurb: "The far wall at the end of the walk: rows of identical openings, each with a green sign, in every direction as far as you can see up and down."},
    {key: "hall", label: "The white hall", x: 0.5, y: P + 1, z: -38.5, yaw: Math.PI, pitch: 0,
      blurb: "A long hall, white walls, a wooden floor, a row of tube lights. At the far end, daylight and nothing."},
    {key: "windows", label: "The window room", x: -10.5, y: P + 1, z: -19.5, yaw: Math.PI / 2, pitch: 0, demo: true, name: "The Window Room", icon: "mdi:window-closed-variant", time: 0.45,
      blurb: "A bare room with one wooden chair and a wall of windows. Behind the glass, a garden indoors, three storeys of windows round it."},
    {key: "courtyard", label: "The courtyard of windows", x: -62.5, y: P - 15, z: -19.5, yaw: Math.PI / 2, pitch: 0.15,
      blurb: "An indoor garden under a glass roof, with trees and gravel paths, and rows of windows all the way up the walls. Some are lit."},
    {key: "household", label: "The beige room", ...HOUSE_SPOT, pitch: 0, demo: true, name: "The Beige Room", icon: "mdi:stairs", time: 0.3,
      blurb: "A basement of beige walls and round lights. A long stair goes up. Doors lead to a kitchen, a closet and a dark hallway. It is quieter than the yellow rooms, and wrong in the same way."},
    {key: "darkhall", label: "The dark hallway", x: 14.5, y: PH + 1, z: -33.5, yaw: 0, pitch: 0,
      blurb: "A narrow hallway out of the beige room, with no light. It ends in a plain door."},
    {key: "fire", label: "The fire exit", x: 0.5, y: P + 1, z: -49.5, yaw: 0, pitch: 0.1,
      blurb: "A steel door at the north end of the hall, a green sign over it. Behind it concrete stairs go down, and at their foot, the wall is wrong."},
  ],
};
