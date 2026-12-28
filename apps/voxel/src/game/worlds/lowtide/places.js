/**
 * Places rows of Low Tide (places.js registers them, group "Low Tide"): the wrecked ferry, a Highdry village, the nearest wreck with a Moored,
 * the Hadal Stair's mouth, the Smokers. From another world a row links you to Low Tide (ages/manager.js `link`) and puts you at the spot;
 * inside Low Tide it takes you there directly. A spot with no height settles you on the ground (game.js `needsGround`).
 */
import {START, FIRST_ISLAND, ISLAND_TOP, STAIR, LT_BIOME, LOWTIDE_AGE} from "./age.js";
import {CELLS, cellsNear, wreckOf} from "./features.js";
import {cycleOf, lowTideGenerator} from "./gen.js";
import {seedToInt} from "../../noise.js";
import {parseAgeSeed} from "../../ages/catalog.js";

/** Menu group. */
const GROUP = "Low Tide";
/** How far round the start the searches look (blocks). */
const SEARCH = 1200;
/** Generators by seed string, for spots asked from another world (made once: noise tables). */
const GENERATORS = new Map();

/** Query (cached). The Low Tide generator of an Age seed "age:lowtide:<base>". */
const generatorOf = seed => { if (!GENERATORS.has(seed)) GENERATORS.set(seed, lowTideGenerator(seedToInt(parseAgeSeed(seed)[1]))); return GENERATORS.get(seed); };

/**
 * Query. The spot that takes the player to a point of Low Tide: directly when already there, else a link with the arrival moved.
 * @param {(gen: object, extras: object[]) => {x: number, y: number|undefined, z: number, yaw: number, pitch?: number}} at - the spot
 * @param {string} label - what to tell the player
 */
function travelTo(at, label) {
  return {x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
    if (g.ages.id === LOWTIDE_AGE.id) {
      const s = at(g.world.terrain.lowtide, g.spec.extras ?? []);
      g.player.teleport(s.x, s.y ?? ISLAND_TOP + 8, s.z); g.player.yaw = s.yaw; g.player.pitch = s.pitch ?? 0;
      g.needsGround = s.y === undefined; g.loading = true;
      return label;
    }
    await g.ages.link(LOWTIDE_AGE.id, {arrive: spec => {
      const s = at(generatorOf(spec.seed), spec.extras ?? []);
      return {...spec, player: {...spec.player, x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch ?? 0, spawn: spec.player?.spawn ?? [s.x, s.y ?? ISLAND_TOP, s.z]}};
    }});
    return label;
  }};
}

/** Query. The nearest wreck to the start that has a Moored, as a spot beside it looking at it. */
function wreckSpot(gen, extras) {
  const land = gen.fields.land, cycle = cycleOf(extras);
  const found = cellsNear(-SEARCH, SEARCH, -SEARCH, SEARCH, CELLS.wreck.size, 0).map(([ix, iz]) => wreckOf(gen.seed, ix, iz, cycle, land)).filter(w => w?.moored)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  if (!found) throw new Error(`Low Tide: no wreck with a Moored within ${SEARCH} blocks of the start`);
  return {x: found.x - 9.5, y: undefined, z: found.z - 9.5, yaw: -3 * Math.PI / 4, pitch: -0.1};
}

/** Query. A spot in the Smokers nearest the start, looking on outward over the vents. */
function smokerSpot(gen) {
  for (let r = 64; r < SEARCH; r += 16) for (let a = 0; a < 48; a++) {
    const x = Math.round(Math.cos(a / 48 * 2 * Math.PI) * r), z = Math.round(Math.sin(a / 48 * 2 * Math.PI) * r);
    if (gen.fields.land(x, z).biome === LT_BIOME.SMOKERS) return {x: x + 0.5, y: undefined, z: z + 0.5, yaw: Math.atan2(-x, -z), pitch: -0.2};
  }
  throw new Error(`Low Tide: no Smokers within ${SEARCH} blocks of the start`);
}

/** Pure function. The spot before the Hadal Stair's mouth, looking down the steps. @example stairSpot().y // undefined */
export function stairSpot() {
  const c = Math.cos(STAIR.angle), s = Math.sin(STAIR.angle);
  return {x: STAIR.x - c * 8 + 0.5, y: undefined, z: STAIR.z - s * 8 + 0.5, yaw: Math.atan2(-c, -s), pitch: -0.3};
}

export const LOWTIDE_PLACES = [
  {id: "lowtide:ferry", label: "The wrecked ferry", group: GROUP, blurb: "Where you woke: a ferry in the mud with a tide clock, a blanket, a drip still and the first logbook page.",
    locate: () => travelTo(() => ({x: START.spawn[0], y: START.spawn[1], z: START.spawn[2], yaw: START.yaw}), "Low Tide: the wrecked ferry")},
  {id: "lowtide:highdry", label: "A Highdry village", group: GROUP, blurb: "White houses and orange trees on a mountain that was an island.",
    locate: () => travelTo(() => ({x: FIRST_ISLAND.x + 0.5, y: ISLAND_TOP + 1, z: FIRST_ISLAND.z + 7.5, yaw: 0, pitch: 0.1}), "Low Tide: a Highdry village")},
  {id: "lowtide:wreck", label: "A wreck with a Moored", group: GROUP, blurb: "A ship in the Wreckfields with a drowned sailor chained to its post. Look for the chain before the loot.",
    locate: () => travelTo(wreckSpot, "Low Tide: a wreck with a Moored")},
  {id: "lowtide:stair", label: "The Hadal Stair", group: GROUP, blurb: "A trench cut into steps taller than a person, going down.",
    locate: () => travelTo(stairSpot, "Low Tide: the Hadal Stair")},
  {id: "lowtide:smokers", label: "The Smokers", group: GROUP, blurb: "Vents in the deep floor that never cooled: heat, sulfur, smoke.",
    locate: () => travelTo(smokerSpot, "Low Tide: the Smokers")},
];
