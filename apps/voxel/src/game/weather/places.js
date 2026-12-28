/**
 * Places of the weather: where to stand to see each weather. The Places registry (places.js) turns each row into a kind. `weather` is what
 * the visit asks of `game.weather.go()`: a kind to force, or "front" for a storm front coming over the horizon.
 */
import {BIOME} from "../biomes.js";
import {nearest} from "../biomes2/places.js";
import {holds, planStorm, WORTH_SEEING} from "./storms.js";

/** Blocks between probes when searching for a biome, and the feet height above the surface when arriving. */
const PROBE_STEP = 24, ARRIVE_LIFT = 3;

/** Query. The nearest point of a biome to (x, z), or null. */
const biomeFinder = biome => (gen, x, z) => nearest(Math.floor(x), Math.floor(z), PROBE_STEP, (px, pz) => gen.biomeAt(px, pz) === biome ? {x: px + 0.5, z: pz + 0.5, y: gen.surfaceY(px, pz) + ARRIVE_LIFT} : null);

/**
 * A storm is staged at a spot only where it has room (storms.js `planStorm`: it starts 130 blocks away and must live inside storm country for a while), so the spot cannot be at the
 * edge of a biome. The search first asks for STORM_NEAR blocks of storm country round the spot (cheap), then for a plan that can be seen for WORTH_SEEING seconds; the step is the distance between spots tried.
 */
const STORM_NEAR = 60, STORM_STEP = 25;
/** A visit arrives looking toward -z (yaw 0): the heading the storm is planned for, radians with 0 along +x. */
const ARRIVE_FACING = -Math.PI / 2;

/** Query. The nearest spot where a storm (a tornado when `tornado`) can be staged, or null. */
const stormFinder = tornado => (gen, x, z) => {
  const biomeAt = (a, b) => gen.biomeAt(Math.floor(a), Math.floor(b));
  const worth = (px, pz) => holds(biomeAt, px, pz, STORM_NEAR) && (planStorm({x: px, z: pz, facing: ARRIVE_FACING, t: 0, tornado}, biomeAt)?.lasts ?? 0) >= WORTH_SEEING;
  return nearest(Math.floor(x), Math.floor(z), STORM_STEP, (px, pz) => worth(px, pz) ? {x: px + 0.5, z: pz + 0.5, y: gen.surfaceY(px, pz) + ARRIVE_LIFT} : null);
};

/** The registry. `time` is the hour the weather looks best at (0.02 is just after sunrise). */
export const WEATHER_PLACES = [
  {id: "front", name: "Storm front", weather: "front", time: 0.42, blurb: "Clover Flats under a clear sky, and a storm coming over the horizon: dark clouds, rain shafts, lightning, thunder that arrives late.", find: biomeFinder(BIOME.FLATS)},
  {id: "supercell", name: "Severe thunderstorm", weather: "supercell", time: 0.4, blurb: "Open grass country under a clear sky, and a supercell rolling in: a huge dark storm with heavy rain, wind and lightning. Severe storms only form over Clover Flats and Tawny Plains.", find: stormFinder(false)},
  {id: "tornado", name: "Tornado", weather: "tornado", time: 0.4, blurb: "Open grass country, and a tornado coming down out of a supercell 130 blocks away. It pulls, lifts and throws you, creatures and loose items, and it damages nothing. Tornadoes only form over Clover Flats and Tawny Plains and die out at the edge.", find: stormFinder(true)},
  {id: "blizzard", name: "Blizzard", weather: "blizzard", time: 0.2, blurb: "Frostbite Shelf in a whiteout, with snow piling up.", find: biomeFinder(BIOME.FROST)},
  {id: "sandstorm", name: "Sandstorm", weather: "sand", time: 0.2, blurb: "The Salt Dunes in a dust storm: a tan sky and the sun gone dim.", find: biomeFinder(BIOME.DUNES)},
  {id: "mist", name: "Valley mist", weather: "fog", time: 0.02, blurb: "A bog at sunrise, wrapped in a morning mist.", find: biomeFinder(BIOME.BOG)},
];
