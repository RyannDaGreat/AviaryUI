/**
 * The Stacks: forty storeys of concrete, each twelve blocks tall, on a street lattice with a stair tower at every junction. Between the streets
 * lie zones: halls of rooms and corridors (some rooms upside down, with their own gravity), atriums that are one open shaft from the flooded bottom
 * to the roof (grating bridges and a pylon of doors across them), and archipelagos of floating maze islands over an open drop. A murmuration
 * of black specks wheels in the voids. Not yellow: cool grey concrete, twelve palettes that change every storey or two, a pale overcast sky.
 */
import {stacksGenerator} from "./gen.js";
import {STOREY, STOREYS, COLUMN_H, BRIDGE_Z_AT, FIXED_INVERTED, HALL_PERIOD, HALL_OFFSET, ZONE, STREET, NOOK_TO, PYLON} from "./terrain.js";
import {NOOK_STOREYS, UTILITY_DOOR_TO, HOTEL_DOOR_TO, ROOF_DOOR_TO, ROOF_SPOT, UTILITY_SPOT, HOTEL_SPOT, BOTTOM_SPOT, spotOnStorey} from "./spots.js";
import {STACKS_AGE} from "../ages.js";

/** The y of the first block of a storey a player stands on. @example floorOf(2) // 25 */
const floorOf = k => k * STOREY + 1;
/** Where the origin junction's portal closets hold their portal cell: the east wall of the closet, the middle row. @example closetAt(39) // [5, 469, 4] */
const closetAt = k => [NOOK_TO, floorOf(k), (3 + NOOK_TO) / 2];
/** Pitch (radians, up is positive) of a look straight along a tower: steep, not vertical, so the view keeps its orientation. */
const STEEP = 1.15;
/** The atrium view looks at the pylon of doors across the shaft, at eye height (blocks above the feet); the bottom street looks up at the stair tower this high (world y). */
const EYE = 1.6, TOWER_LOOK_Y = 8;
/** Storeys the Places rows stand on (the junction's tower is the same on all of them). */
const ROW_STOREY = {tower: 24, atrium: 24, archipelago: 20, hall: 5, bridge: 20};
/** The hall's long corridor: the corridor cell column in the first hall column of room period 1 (see terrain.js roomOf), a few blocks in from the hall's south end. */
const CORRIDOR_X = STREET + HALL_PERIOD - HALL_OFFSET + 17 + 0.5;
/** The upside-down room that every world has (terrain.js FIXED_INVERTED): the corridor outside its west door, in a hall zone, at the door's height. */
const INVERTED_DOOR = {
  x: STREET + FIXED_INVERTED.rn * HALL_PERIOD - HALL_OFFSET - 2 + 0.5,
  z: -ZONE + STREET + FIXED_INVERTED.rm * HALL_PERIOD - HALL_OFFSET + 7 + 0.5,
};
/** The bridge row: the north end of the atrium's first bridge (a band of grating along z, on every fourth storey), looking along it over the drop. */
const BRIDGE_AT = {x: Math.floor((BRIDGE_Z_AT[0] + BRIDGE_Z_AT[1]) / 2) + 0.5, z: STREET + 2.5};

export const STACKS = {
  id: STACKS_AGE.id, age: STACKS_AGE,
  generator: seed => stacksGenerator(seed),
  greet: "Concrete in every direction, and above you the floors keep going. Somewhere a long way up, something is moving.",
  drone: {tones: [[31, 0.18], [46.5, 0.08, 0.04]], bands: [{color: "pink", type: "bandpass", f: 180, q: 0.5, g: 0.8, wobble: [0.07, 0.25], sweep: [0.05, 90]}, {color: "brown", type: "lowpass", f: 90, g: 0.6}]},
  /** Query. How loud the drone is: quiet at the bottom, loud near the roof, where the wind is. */
  hear: rt => 0.5 + 0.5 * Math.min(1, Math.max(0, rt.g.player.body.y / COLUMN_H)),
  spook: "vast",
  /** The archipelago's bottom is open: falling out of it leads home. */
  fall: {below: 2, to: "home", text: "You fall a long way through the dark, and the floors go by. Then daylight, and grass."},
  /** Command. The murmuration, built on the first tick (three.js loads then, so workers and tests never import it). */
  tick(rt, dt) {
    rt.swarmLoad ??= import("./swarm.js").then(m => { if (!rt.disposed) rt.swarm = new m.Swarm(rt.g.renderer.scene, rt.g.world.terrain.liminal.seed); });
    rt.swarm?.update(dt, rt.g.player.eye);
  },
  /** Command. Removes the murmuration. */
  dispose(rt) { rt.disposed = true; rt.swarm?.dispose(); rt.swarm = null; },
  /** Query. The portal closets of the origin junction that lead somewhere. */
  portals: () => [
    {id: "roof_closet", at: closetAt(STOREYS - 1), to: ROOF_DOOR_TO},
    ...(UTILITY_DOOR_TO ? [{id: "utility_closet", at: closetAt(NOOK_STOREYS.utility), to: UTILITY_DOOR_TO}] : []),
    ...(HOTEL_DOOR_TO ? [{id: "hotel_closet", at: closetAt(NOOK_STOREYS.hotel), to: HOTEL_DOOR_TO}] : []),
  ],
  /** Query. Where a player coming from another level arrives. */
  entry(from) {
    if (from === ROOF_DOOR_TO) return {...ROOF_SPOT};
    if (UTILITY_DOOR_TO && from === UTILITY_DOOR_TO) return {...UTILITY_SPOT};
    if (HOTEL_DOOR_TO && from === HOTEL_DOOR_TO) return {...HOTEL_SPOT};
    return null;
  },
  entryFirst: () => ({...BOTTOM_SPOT}),
  places: [
    {key: "bottom", label: "The bottom street", demo: true, name: "The Stacks", icon: "mdi:domain", ...BOTTOM_SPOT, pitch: STEEP, focus: {at: [1, TOWER_LOOK_Y, 0.5], size: 3}, // looking up the stair tower: the column in front of its wall is the subject
      blurb: "A grey street at the bottom, a stair tower beside you. Look up: the stair goes up, and up, past forty floors, to a square of sky."},
    {key: "tower", label: "Down the stair tower", ...spotOnStorey(ROW_STOREY.tower), x: 2.5, pitch: -STEEP,
      blurb: "The well in the middle of the tower, seen from twenty-four floors up. The steps go round it, floor after floor, to a small grey floor at the bottom."},
    {key: "roof", label: "The roof", ...ROOF_SPOT, z: 2.5, pitch: 0.1, demo: true, name: "The Stacks Roof", icon: "mdi:image-filter-hdr", time: 0.55,
      blurb: "The top street, with no ceiling. A closet at the corner has a ladder in it that goes a long way down. All round, the streets run out to the haze, with the shafts between them."},
    {key: "atrium", label: "The atrium", ...spotOnStorey(ROW_STOREY.atrium), x: 1.5, z: 60.5, yaw: -Math.PI / 2, pitch: -0.1, focus: {at: [PYLON[0] + 1.5, spotOnStorey(ROW_STOREY.atrium).y + EYE, 60.5], size: 3}, demo: true, name: "Stacks Atrium", icon: "mdi:warehouse",
      blurb: "A rail, and past it one open shaft a hundred blocks wide and forty floors deep, with water at the bottom. A pylon of small doors stands in the middle. Black specks wheel in the air."},
    {key: "bridge", label: "The grating bridge", ...spotOnStorey(ROW_STOREY.bridge), ...BRIDGE_AT, yaw: Math.PI, pitch: -0.15,
      blurb: "A bridge of steel grating across the atrium, with the pylon at the far end. The floor lets you see all the way to the water."},
    {key: "archipelago", label: "The floating islands", ...spotOnStorey(ROW_STOREY.archipelago), x: -4.5, z: 60.5, yaw: Math.PI / 2, pitch: -0.15, demo: true, name: "Floating Floors", icon: "mdi:terrain",
      blurb: "Small floors hang in the air with nothing under them, each with its own maze of low walls. If you fall off, you fall out of the building."},
    {key: "hall", label: "The long corridor", ...spotOnStorey(ROW_STOREY.hall), x: CORRIDOR_X, z: -20.5, yaw: 0, pitch: 0, focus: {at: [CORRIDOR_X, floorOf(ROW_STOREY.hall) + 1, -60], size: 3}, // a corridor is too narrow for the open-view check: the focus is its far end
      blurb: "A narrow corridor with doors on both sides, running north out of sight. Each room has its own colour of wall."},
    {key: "upside", label: "The upside-down room", ...spotOnStorey(FIXED_INVERTED.k), ...INVERTED_DOOR, yaw: -Math.PI / 2, pitch: 0, focus: {at: [INVERTED_DOOR.x + 8, floorOf(FIXED_INVERTED.k) + 1, INVERTED_DOOR.z], size: 3}, demo: true, name: "The Upside-Down Room", icon: "mdi:chevron-triple-down",
      blurb: "A door at floor level, and behind it a room with its furniture on the ceiling. Step in: down is up. The way out is a door high on the south wall."},
  ],
};
