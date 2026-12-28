/**
 * Places: small fixed areas (a Buddy gym, the Tank Arena, the ground a demo builds round the player) that sit on top of the region map.
 * Inside one the zone is the place, not the region under it, so the dozens of small regions that happen to cross a tiny area never ring the
 * banner (owner msg 251); the place announces its own name once when you enter it (announce.js). Kept light: data only.
 */
import {REGIONS, radiusOf} from "../universe/regions.js";
import {GYM_PLACES} from "../buddies/gyms/atlas.js";
import {ARENA} from "../tankarena/place.js";
import {CASTLE, GROUNDS} from "../vampire/place.js";

/** A demo build (light/workshop.js runBuild) makes a place of this radius (blocks) round the player's start: the longest build (the Combat Range field) reaches 52 blocks ahead and 24 to the side, 57 at its far corner. */
export const BUILD_PLACE_RADIUS = 64;
/** The Tank Arena's square reaches `ARENA.reach` from its middle (tankarena/place.js); the place is the circle round that square. */
const ARENA_PLACE_RADIUS = Math.ceil(ARENA.reach * Math.SQRT2);

/**
 * Pure function. The places the world always has: each Buddy gym (its disc in universe/regions.js), the Tank Arena and the Vampire Castle.
 *
 * @returns {{id: string, name: string, x: number, z: number, radius: number}[]}
 * @example fixedPlaces().map(p => p.name) // ["Glasshouse Gym", "Frost Rink Gym", "Forge Gym", "Lantern Gym", "Tank Arena", "Vampire Castle"]
 */
export function fixedPlaces() {
  const gyms = GYM_PLACES.map(([id, name]) => {
    const r = REGIONS.find(row => row.id === id);
    if (!r) throw new Error(`bestiary places: universe/regions.js has no region ${id}`);
    return {id, name, x: r.at[0], z: r.at[1], radius: radiusOf(r)};
  });
  return [...gyms, {id: "tank_arena", name: "Tank Arena", x: ARENA.x, z: ARENA.z, radius: ARENA_PLACE_RADIUS}, {id: "vampire_castle", name: "Vampire Castle", x: CASTLE.x, z: CASTLE.z, radius: GROUNDS}];
}
