/**
 * The Utility Halls: an endless underground parking garage and the machinery under it, from the Backrooms wiki's Levels 1, 2 and 3 (the habitable
 * zone, the utility halls, the electrical station), made original. Grey concrete, sodium orange and cold white tubes, green exit signs, rust.
 * Twenty-eight storeys of decks joined by drive ramps and fire stairs, with the arrival corridor from the Maintenance Chasm on the middle one.
 */
import {utilityGenerator} from "./gen.js";
import {ARRIVAL_SPOT, STACKS_SPOT, STACKS_DOOR_TO} from "./spots.js";
import {portalCells} from "./arrival.js";
import {FLOORS, SUMP, LIFT_BAY} from "./terrain.js";
import {UTILITY_AGE} from "../ages.js";
import {DRONE, loudness, tick} from "./sound.js";

const door = portalCells();

/**
 * Pure function. A spot standing on the floor of a storey, from its x, z and yaw.
 *
 * @example deckSpot(11, 0.5, 0.5, 0) // {x: 0.5, y: 109, z: 0.5, yaw: 0}
 */
const deckSpot = (k, x, z, yaw) => ({x, y: FLOORS[k] + 1, z, yaw});

export const UTILITY = {
  id: UTILITY_AGE.id, age: UTILITY_AGE,
  generator: seed => utilityGenerator(seed),
  greet: "Concrete in every direction, a long way up and a long way down. Somewhere, water drips.",
  drone: DRONE,
  /** Query. The drone is loudest in the well and the station and quietest out on the decks (sound.js). */
  hear: runtime => { const b = runtime.g.player.body; return loudness(b.x, b.z); },
  tick,
  spook: "utility",
  fall: null,
  /** Query. The portals worth knowing: the heavy door back to the chasm (and the freight lift's door, when its level exists). */
  portals: () => [
    {id: "heavy_door", at: [door.x, door.y0, 0], to: "chasm"},
    ...(STACKS_DOOR_TO ? [{id: "freight_lift", at: [0, SUMP.landing + 1, LIFT_BAY.z1 + 1], to: STACKS_DOOR_TO}] : []),
  ],
  /** Query. Where a player coming from another level arrives. */
  entry(from) {
    if (from === "chasm") return {...ARRIVAL_SPOT};
    if (from === "stacks") return {...STACKS_SPOT};
    return null;
  },
  entryFirst: () => ({...ARRIVAL_SPOT}),
  /** The Places rows and demos of the level (see chasm/index.js for the shape). */
  places: [
    {key: "first_deck", label: "The first deck", demo: true, name: "Parking Deck", icon: "mdi:warehouse", ...ARRIVAL_SPOT, pitch: 0,
      blurb: "A short concrete corridor with a heavy door behind you opens on a parking deck that goes on in every direction: grey pillars with painted numbers, stalls, a few dusty cars, rows of tubes, some of them dead."},
    {key: "ramp", label: "A drive ramp", ...deckSpot(11, -56.5, 34.5, -Math.PI / 2), pitch: 0.15,
      blurb: "The aisle climbs. A ramp of grooved concrete goes up through a hole in the ceiling to the next deck, and another starts where it ends."},
    {key: "stairs", label: "The fire stairs", ...deckSpot(11, -50.5, 16.5, 2.8), pitch: 0.05,
      blurb: "A steel door under a green sign. Behind it a stair winds up and down through every deck, with a door on each landing."},
    {key: "tall", label: "A double-height deck", ...deckSpot(8, -20.5, 18.5, -Math.PI / 2), pitch: 0.1,
      blurb: "Twice the usual ceiling. The tubes hang on chains and the pillars go up into the dark."},
    {key: "low", label: "A low deck", ...deckSpot(5, -20.5, 18.5, -Math.PI / 2), pitch: 0,
      blurb: "The ceiling is a hand above your head. The tubes are bright and very near, and the cars are only just under the pipes."},
    {key: "flooded", label: "A flooded deck", x: -123.5, y: FLOORS[7] + 4.5, z: 34.5, yaw: Math.PI / 2, pitch: -0.2,
      blurb: "Ankle-deep water over the whole floor. The painted lines go under it and the tubes shake on its surface."},
    {key: "orange", label: "The orange deck", ...deckSpot(12, -20.5, 18.5, -Math.PI / 2), pitch: 0,
      blurb: "Caged sodium lamps instead of tubes. Everything is orange and black, and the cars are the colour of rust."},
    {key: "dark", label: "A dark deck", ...deckSpot(13, -20.5, 18.5, -Math.PI / 2), pitch: 0,
      blurb: "No lights at all. The only things you can see are the green exit signs, hung in the dark a long way apart."},
    {key: "grate_floors", label: "The grate floors", demo: true, name: "The Grate Floors", icon: "mdi:lamps", ...deckSpot(12, 0.5, 100.5, -Math.PI / 2), pitch: -0.3,
      blurb: "Here every floor is iron grating. Look down and you see deck after deck of lamps, pipes and parked cars, a dozen storeys deep, and you hear the rest of the building coming up through the floor."},
    {key: "well_top", label: "The pipe well, from a landing", demo: true, name: "The Pipe Well", icon: "mdi:pipe", ...deckSpot(21, -10, 6.5, 0), pitch: -0.3,
      blurb: "A shaft twenty-two blocks across that goes through every deck. A grating landing runs round its wall at each one, with rusted pipes in the corners and ladders on the walls. Far down there is black water."},
    {key: "station", label: "The electrical station", demo: true, name: "The Electrical Station", icon: "mdi:domain", ...deckSpot(3, 86.5, -6.5, -1.2), pitch: 0.15,
      blurb: "A brick hall more than a hundred and twenty blocks tall. Transformers stand in rows, two coils hum and spit on their tops, and a lit window glows in the wall at every height. Catwalks leave a brick pier in the middle."},
    {key: "catwalk", label: "A station catwalk", ...deckSpot(11, 90.5, 0.5, -Math.PI / 2), pitch: -0.25,
      blurb: "A grating bridge from the west door to the pier, with the transformers far below it and the coils level with your eyes."},
    {key: "over_the_pit", label: "The catwalk over the pit", ...deckSpot(5, 130.5, 0.5, -Math.PI / 2), pitch: -0.2,
      blurb: "A grating bridge that runs out over a pit of black water, rails along both sides, and stops in the air with a cut cable hanging from its end."},
    {key: "tunnels", label: "The pipe tunnels", demo: true, name: "The Pipe Tunnels", icon: "mdi:pipe", ...deckSpot(11, -50.5, -108.5, 0), pitch: 0,
      blurb: "Four blocks wide, four high, pipes along the ceiling and sodium lamps every few steps. The passage turns at forty-five degrees and some stretches of floor are grating."},
    {key: "well_bottom", label: "The bottom of the well", x: -10, y: SUMP.landing + 1, z: 0.5, yaw: -Math.PI / 2, pitch: 0.5,
      blurb: "The deepest landing, over a pool of black water. Up the shaft the lamps get smaller, one to a deck. On the south side a steel door leads to a freight lift."},
  ],
};
