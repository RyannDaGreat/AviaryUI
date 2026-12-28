/**
 * Places rows of the Front (places.js registers them, group "The Front"): one warp per mission, at its start line. From another world a row links you to the Front
 * (ages/manager.js `link`) and puts you at the spot; inside the Front it takes you there directly. The runtime (runtime.js) sees where you stand and starts that mission.
 */
import {FRONT_AGE} from "./age.js";
import {frontGenerator} from "./gen.js";
import {MISSIONS, centreZ} from "./route.js";
import {seedToInt} from "../noise.js";
import {parseAgeSeed} from "../ages/catalog.js";
import {siteOf} from "./site.js";
import {giveKit} from "./kit.js";

/** Menu group. */
const GROUP = "The Front";
/** Blocks past a mission's start line where its warp puts you (inside the safe zone: no soldier posts there), and how many blocks of road ahead the start looks along (where the road bends, due east is a cliff face). */
const INTO = 8, LOOK = 16;
/** Generators by seed string, for spots asked from another world (made once: noise tables). */
const GENERATORS = new Map();

/** Query (cached). The world's generator of an Age seed "age:front:<base>". */
const generatorOf = seed => { if (!GENERATORS.has(seed)) GENERATORS.set(seed, frontGenerator(seedToInt(parseAgeSeed(seed)[1]))); return GENERATORS.get(seed); };

/**
 * Query (reads the world's ground). The spot at the start line of a mission: feet on the ground, facing along the road (east where it runs straight; yaw 0 faces -z).
 * @param {{surfaceY: Function}} gen - the world's generator @param {number} index - mission index @param {number} [into] - blocks past the start line (default INTO)
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number}}
 */
export function missionSpot(gen, index, into = INTO) {
  const x = MISSIONS[index].x0 + into, z = Math.round(centreZ(x)), roadDz = centreZ(x + LOOK) - centreZ(x);
  return {x: x + 0.5, y: gen.surfaceY(x, z) + 1, z: z + 0.5, yaw: Math.atan2(-LOOK, -roadDz), pitch: 0.05};
}

/**
 * Query (reads the ground). The spot at the start line of a mission in the shared world's Front site (site.js): a plain teleport in the same world, so online play can go there.
 * @param {number} seed - the world's integer seed @param {number} index - mission index
 */
function homeSpot(seed, index) {
  const {gen, origin} = siteOf(seed), s = missionSpot(gen, index);
  return {x: s.x + origin[0], y: s.y, z: s.z + origin[1], yaw: s.yaw, pitch: s.pitch, exact: true};
}

/** Command. Tops the pack up to the Front kit (kit.js) and says so after the place name. @param {object} g @param {string} label @returns {string} */
const withKit = (g, label) => [label, giveKit(g)].filter(Boolean).join("; ");

/** Query. The spot that takes the player to a mission: directly when already in the Front, else a link with the arrival moved. @param {number} index @param {string} label */
function travelTo(index, label) {
  return {x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
    if (g.ages.id === FRONT_AGE.id) {
      const s = missionSpot(g.world.terrain.front, index);
      g.player.teleport(s.x, s.y, s.z); g.player.yaw = s.yaw; g.player.pitch = s.pitch;
      g.loading = true;
      return withKit(g, label);
    }
    await g.ages.link(FRONT_AGE.id, {arrive: spec => {
      const s = missionSpot(generatorOf(spec.seed), index);
      return {...spec, player: {...spec.player, x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, spawn: [s.x, s.y, s.z]}};
    }});
    return withKit(g, label);
  }};
}


export const FRONT_PLACES = MISSIONS.map((m, i) => ({id: `front:${m.id}`, label: `${i + 1}. ${m.name}`, group: GROUP, blurb: m.blurb, arrive: giveKit, locate: terrain => terrain.vast ? homeSpot(terrain.seed, i) : travelTo(i, `The Front: ${m.name}`)}));
