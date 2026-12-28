/**
 * Finding the nearest instance of a locator target (locate/targets.js) in the world's deterministic generator: nothing has to be explored or loaded first, the search asks the
 * terrain (`game.world.terrain`, or `terrainFor(seed)` in a script) where things stand. Every search is a generator that yields now and then, so `runSlowly` (places.js) can spread it
 * over frames.
 */
import {BIOME, isMicro} from "../biomes.js";
import {locateCleared, nearestInGrid, placeKinds} from "../places.js";
import {startOf} from "../universe/index.js";
import {inUniverse} from "./targets.js";

/** Blocks between the samples of a biome search. A land biome patch (regions.js, the smallest blob layer but the micro one) is at least 17 blocks in radius, so a lattice of 16 puts a sample in it. */
const BIOME_STEP = 16;
/** ... and for a micro biome (glade, sinkhole, oasis, crater: radius from 6 blocks) the lattice is finer. */
const MICRO_STEP = 8;
/** Biomes the height decides, not the region (terrain.js `pickBiome`): open sea and mountain tops. A search for one reads the surface biome at every sample. */
const HEIGHT_BIOMES = [BIOME.BAY, BIOME.PEAKS];
/** The prefix of an atlas row id (universe/index.js). */
const ATLAS_PREFIX = "atlas:";

/**
 * Query (a generator: yields while it searches). The nearest spot, from a start, whose surface biome is one of `ids`: a ring search over a lattice of samples, each read from the
 * region map first (cheap) and confirmed on the surface biome. Stops at the search radius of places.js.
 *
 * @param {object} gen - terrain @param {Set<number>} ids - biome ids @param {{x: number, z: number}} from
 * @returns {Generator<void, {x: number, y: number, z: number}|null>}
 */
export function* nearestBiome(gen, ids, from) {
  const step = [...ids].some(isMicro) ? MICRO_STEP : BIOME_STEP, byHeight = HEIGHT_BIOMES.some(id => ids.has(id));
  const hit = yield* nearestInGrid(step, from, (ix, iz) => {
    const x = ix * step + step / 2, z = iz * step + step / 2;
    if (!byHeight && !ids.has(gen.regionAt(x, z).region.biome)) return null; // the region's biome decides what the surface is, except where the height does
    return ids.has(gen.biomeAt(x, z)) ? {x, z} : null;
  });
  return hit && {x: hit.x, y: gen.surfaceY(Math.round(hit.x), Math.round(hit.z)), z: hit.z};
}

/** Pure function. The point of a Places spot: the middle of the thing it shows (`focus.at`) when it has one, else the spot itself. @example pointOf({x: 1, y: 2, z: 3}) // {"x": 1, "y": 2, "z": 3} @example pointOf({x: 1, y: 2, z: 3, focus: {at: [10, 20, 30]}}) // {"x": 10, "y": 20, "z": 30} */
export const pointOf = spot => spot.focus ? {x: spot.focus.at[0], y: spot.focus.at[1], z: spot.focus.at[2]} : {x: spot.x, y: spot.y, z: spot.z};

/**
 * Query. Where an atlas row stands in the world of UNIVERSE_SEED (a fixed site, universe/index.js): its start. Another world's row, or a row in a world of another seed, is elsewhere.
 * @returns {{x: number, y: number, z: number}|{elsewhere: true}}
 */
function atlasPoint(kind, gen, spot) {
  if (!kind.id.startsWith(ATLAS_PREFIX) || !spot.sameWorld || !inUniverse(gen)) return {elsewhere: true};
  const s = startOf(kind.id.slice(ATLAS_PREFIX.length));
  return {x: s.x, y: s.y ?? gen.surfaceY(Math.round(s.x), Math.round(s.z)), z: s.z};
}

/**
 * Query (a generator). The nearest instance of a target, from a start.
 *
 * @param {object} target - a locator target (targets.js) @param {object} gen - the world's terrain @param {{x: number, z: number}} from
 * @returns {Generator<void, {x: number, y: number, z: number}|{elsewhere: true}|null>} the point; `{elsewhere: true}` for a place in another world (Warp links there, a walk cannot); null when none stands within the search radius
 */
export function* findNearest(target, gen, from) {
  switch (target.kind) {
    case "spawn": case "marker": return {x: target.x, y: target.y, z: target.z};
    case "region": return {x: target.x, y: gen.surfaceY(Math.round(target.x), Math.round(target.z)), z: target.z};
    case "biome": return yield* nearestBiome(gen, new Set([target.biome]), from);
    case "creature": return yield* nearestBiome(gen, new Set(target.biomes), from);
    case "place": {
      const kind = placeKinds().find(k => k.id === target.id);
      if (!kind) throw new Error(`locate: no place kind "${target.id}"`);
      const spot = yield* locateCleared(kind, gen, from, false); // the finder's own spot: a guide points at the thing, it needs no standing place
      if (!spot) return null;
      return spot.travel ? atlasPoint(kind, gen, spot) : pointOf(spot);
    }
    default: throw new Error(`locate: unknown target kind "${target.kind}"`);
  }
}

/**
 * The way in to places in another world, from the home world: [test on a target id, id of the place to walk to, what to do there]. Warp links straight there; a walk has to go through
 * the entrance, so the guide points at that.
 */
const WAYS_IN = [
  [/^(yellowrooms|hotel|utility|stacks|chasm):/, "liminal:seam", "Walk into the yellow wall."],
  [/^age:/, "ages:library", "Read a linking book."],
  [/^space:/, "space:launch", "Take a spaceship."],
];

/**
 * Pure function. The way in on foot to a place in another world: the home-world place to walk to and what to do there, or null when there is none.
 *
 * @param {string} id - a target id
 * @returns {{id: string, text: string}|null}
 * @example wayIn("yellowrooms:arrival") // {"id": "liminal:seam", "text": "Walk into the yellow wall."}
 * @example wayIn("age:kettle").id // "ages:library"
 * @example wayIn("structure:village") // null
 */
export function wayIn(id) {
  const way = WAYS_IN.find(([test]) => test.test(id));
  return way ? {id: way[1], text: way[2]} : null;
}
