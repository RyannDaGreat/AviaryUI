/**
 * The Terror Hotel: a sleeping grand hotel seen through the liminal lens. A marble lobby with an elevator bank (one car open: the way to and from the
 * Yellow Rooms), a hundred-balcony atrium under a skylight, a ballroom with one small table, red-carpeted corridors, a pool deck under glass,
 * boiler rooms below, and an elevator shaft you can fall down. Red and gold, dark walnut, white marble, brass; nothing yellow.
 * Original design from generic grand-hotel imagery and the wiki's Level 5 notes (agents/reports/backrooms-first-video.md), not from any film asset.
 */
import {hotelGenerator} from "./gen.js";
import {HOTEL_AGE} from "../ages.js";
import {BOILER, SHELL, inGreatHall} from "./plan.js";
import {ELEVATOR_SPOT, BOILER_SPOT, LOBBY_SPOT, BALCONY_SPOT, BALLROOM_SPOT, POOL_SPOT, SHAFT_SPOT, TOP_SPOT, BANK_SPOT, STACKS_DOOR_TO} from "./spots.js";
import {CAR} from "./lobby.js";
import {SERVICE_DOOR} from "./boiler.js";
import {hotelDeckSpots} from "../../guests.js";

/** The balcony pillars stand every 8 blocks (x = 0, 8, ...): the atrium view stands this far from one (half a pitch), and its focus is the far balcony at this height above the feet. */
const PILLAR_SKIP = 4, EYE_UP = 1.6;

/** Murmur and hum in the drone: pad tones (a slow chord, each pair a little out of tune so it beats) and a distant bed of voices (band-passed noise). */
const DRONE = {
  tones: [[110, 0.07, 0.05], [110.9, 0.06, 0.07], [165, 0.05, 0.04], [166.2, 0.045, 0.06], [220.4, 0.035, 0.05], [277.2, 0.022, 0.03]],
  bands: [
    {color: "pink", type: "bandpass", f: 520, q: 0.9, g: 0.22, wobble: [0.13, 0.08], sweep: [0.05, 90]},
    {color: "pink", type: "bandpass", f: 900, q: 1.4, g: 0.1, wobble: [0.21, 0.05]},
    {color: "brown", type: "lowpass", f: 180, g: 0.16},
  ],
};
/** How loud the drone is in the atrium and the halls, and in the corridors and the rooms down below. */
const LOUD = 0.9, QUIET = 0.5;

export const HOTEL = {
  id: HOTEL_AGE.id, age: HOTEL_AGE,
  generator: seed => hotelGenerator(seed),
  greet: "Red carpet, white marble, and a very tall room. No one is at the desk. Somewhere high up, a bell rings once.",
  drone: DRONE,
  /** Query. The drone is full in the big halls and quieter in the corridors and below. */
  hear(runtime) {
    const b = runtime.g.player.body;
    return inGreatHall(b.x, b.y, b.z) ? LOUD : QUIET;
  },
  spook: "hotel",
  guests: hotelDeckSpots, // the people of the pool deck (guests.js)
  fall: null,
  /** Query. The portals worth knowing: the elevator car (to the Yellow Rooms) and the service door (to the Stacks, when that level exists). */
  portals: () => [
    {id: "elevator", at: [CAR.x[0] - 1, ELEVATOR_SPOT.y, CAR.z[0]], to: "yellowrooms"},
    ...(STACKS_DOOR_TO ? [{id: "service_door", at: [SERVICE_DOOR.x[0], BOILER.floor + 1, BOILER.rect[3] + SERVICE_DOOR.reach + 1], to: STACKS_DOOR_TO}] : []),
  ],
  /** Query. Where a player coming from another level arrives. */
  entry(from) {
    if (from === "yellowrooms") return {...ELEVATOR_SPOT};
    if (from === "stacks") return {...BOILER_SPOT};
    return null;
  },
  entryFirst: () => ({...LOBBY_SPOT}),
  /** The Places rows and demos (see levels/places.js): {key, label, blurb, x, y, z, yaw, pitch?, time?, demo?, name?, icon?}. */
  places: [
    {key: "lobby", label: "The lobby", demo: true, name: "Hotel Lobby", icon: "mdi:hotel", ...LOBBY_SPOT, pitch: 0.05,
      blurb: "A marble hall two storeys tall, a red runner, columns, three chandeliers. A reception desk with nobody at it, and a brass door that opens onto nothing."},
    {key: "atrium", label: "The atrium, from a balcony", demo: true, name: "Hotel Atrium", icon: "mdi:office-building-outline", ...BALCONY_SPOT, x: BALCONY_SPOT.x + PILLAR_SKIP, pitch: -0.15, focus: {at: [BALCONY_SPOT.x + PILLAR_SKIP, BALCONY_SPOT.y + EYE_UP, SHELL - 2 - 0.5], dropAhead: 1}, // between two pillars, looking at the far balcony; the rail holds the player back from the void
      blurb: `A square void thirty-three blocks across. Every storey has a railed balcony, and you can see them all, above and below, down to dark water and up to a skylight.`},
    {key: "top", label: "The top balcony", ...TOP_SPOT, pitch: -0.45,
      blurb: "The highest ring, under the tinted skylight. A long way down, small lamps on every storey."},
    {key: "ballroom", label: "The ballroom", demo: true, name: "The Ballroom", icon: "mdi:chandelier", ...BALLROOM_SPOT, pitch: 0.1,
      blurb: "A parquet hall with doors on every wall and a balcony all round. Rows of chandeliers, and one small table in the middle with a card game left half played."},
    {key: "pool", label: "The pool deck", ...POOL_SPOT, pitch: 0,
      blurb: "White tile under a glass roof, a long pool, loungers, and a diving board on a high tower. The water is still."},
    {key: "bank", label: "The elevators", ...BANK_SPOT, pitch: 0,
      blurb: "A bank of brass elevator doors, all shut, and one car standing open with its light on. The back of the car is the wrong colour."},
    {key: "shaft", label: "The elevator shaft", ...SHAFT_SPOT, pitch: 0,
      blurb: "The corridor ends in open elevator doors on a shaft with no car in it. A ladder runs down the far wall into the dark."},
    {key: "boiler", label: "The boiler rooms", ...BOILER_SPOT, pitch: 0.05,
      blurb: "Under the lobby: iron tanks, brass pipes, grating walks, and pale steam light. A steel door in the far wall."},
  ],
};
