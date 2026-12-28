/**
 * Places rows of the Cinderlands (places.js registers them, group "Cinderlands"): the arrival gate, one for each biome and the Keep. From another world a row links you to the
 * world (ages/manager.js `link`) and puts you at the spot; inside the world it takes you there directly. Every spot has an explicit height: the world's roof would catch
 * the ground search of game.js `needsGround`.
 */
import {START, CINDER_AGE, SEA_Y} from "./age.js";
import {CODE} from "./fields.js";
import {cinderGenerator} from "./gen.js";
import {keepOfCell, CELL as KEEP_CELL, HALF as KEEP_HALF} from "./keep.js";
import {seedToInt} from "../../noise.js";
import {parseAgeSeed} from "../../ages/catalog.js";

/** Menu group. */
const GROUP = "Cinderlands";
/** How far round the arrival the searches look (blocks), and the step between samples (blocks): a region disc is at least 300 across, so a 40 block step cannot skip one. */
const SEARCH = 3000, STEP = 40;
/** A biome spot lies at least this far inside its region (blocks), so the biome's own ground is under you. */
const INSIDE = 60;
/** Blocks south of a keep's wall where the Keep spot stands, looking north at its gate. */
const KEEP_FRONT = 6;
/** Generators by seed string, for spots asked from another world (made once: noise tables). */
const GENERATORS = new Map();

/** Query (cached). The world's generator of an Age seed "age:cinder:<base>". */
const generatorOf = seed => { if (!GENERATORS.has(seed)) GENERATORS.set(seed, cinderGenerator(seedToInt(parseAgeSeed(seed)[1]))); return GENERATORS.get(seed); };

/**
 * Query. The spot that takes the player to a point of the world: directly when already there, else a link with the arrival moved.
 * @param {(gen: object) => {x: number, y: number, z: number, yaw: number, pitch?: number}} at - the spot @param {string} label - what to tell the player
 */
function travelTo(at, label) {
  return {x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
    if (g.ages.id === CINDER_AGE.id) {
      const s = at(g.world.terrain.cinder);
      g.player.teleport(s.x, s.y, s.z); g.player.yaw = s.yaw; g.player.pitch = s.pitch ?? 0;
      g.loading = true;
      return label;
    }
    await g.ages.link(CINDER_AGE.id, {arrive: spec => {
      const s = at(generatorOf(spec.seed));
      return {...spec, player: {...spec.player, x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch ?? 0, spawn: spec.player?.spawn ?? [s.x, s.y, s.z]}};
    }});
    return label;
  }};
}

/**
 * Query (reads the world's fields). The nearest dry spot well inside a region of the biome, looking on toward the middle of the world.
 * @param {object} gen - the world's generator @param {number} code - a region code (fields.js CODE)
 * @throws {Error} when no such region lies within SEARCH blocks
 */
export function biomeSpot(gen, code) {
  for (let r = STEP; r <= SEARCH; r += STEP) for (let a = 0, n = Math.ceil(2 * Math.PI * r / STEP); a < n; a++) {
    const x = Math.round(Math.cos(a / n * 2 * Math.PI) * r), z = Math.round(Math.sin(a / n * 2 * Math.PI) * r), g = gen.fields.land(x, z);
    if (g.code === code && g.rim >= INSIDE && g.h > SEA_Y) return {x: x + 0.5, y: g.h + 1, z: z + 0.5, yaw: Math.atan2(x, z) + Math.PI, pitch: 0.1};
  }
  throw new Error(`Cinderlands: no region of code ${code} within ${SEARCH} blocks of the arrival`);
}

/**
 * Query (reads the world's fields). The nearest keep to the arrival, as a spot in front of its south gate looking in, with the keep as its focus.
 * @param {object} gen - the world's generator @throws {Error} when no keep lies within the search
 */
export function keepSpot(gen) {
  const reach = Math.ceil(SEARCH / KEEP_CELL);
  let best = null;
  for (let iz = -reach; iz <= reach; iz++) for (let ix = -reach; ix <= reach; ix++) {
    const k = keepOfCell(gen.seed, ix, iz, gen.fields.baseAt);
    if (k && (!best || Math.hypot(k.x, k.z) < Math.hypot(best.x, best.z))) best = k;
  }
  if (!best) throw new Error(`Cinderlands: no keep within ${SEARCH} blocks of the arrival`);
  return {x: best.x + 0.5, y: best.y + 1, z: best.z + KEEP_HALF + KEEP_FRONT + 0.5, yaw: 0, pitch: 0.05, focus: {at: [best.x + 0.5, best.y + 1, best.z + 0.5], size: KEEP_HALF}}; // the keep is the subject: its column, so the curtain wall in front does not hide it
}

export const CINDER_PLACES = [
  {id: "cinder:gate", label: "The arrival gate", group: GROUP, blurb: "A lit Cinder Gate on a flat apron of ash, with the roof of black rock a hundred blocks up.",
    locate: () => travelTo(() => ({x: START.spawn[0], y: START.spawn[1], z: START.spawn[2], yaw: START.yaw}), "Cinderlands: the arrival gate")},
  {id: "cinder:emberwood", label: "Emberwood", group: GROUP, blurb: "A forest of fungus trees that glow from the inside, with spore buds in the undergrowth.",
    locate: () => travelTo(gen => biomeSpot(gen, CODE.EMBER), "Cinderlands: Emberwood")},
  {id: "cinder:gorge", label: "Glasslight Gorge", group: GROUP, blurb: "A plateau cut by canyons, with crystal spires that burn orange on the walls.",
    locate: () => travelTo(gen => biomeSpot(gen, CODE.GORGE), "Cinderlands: Glasslight Gorge")},
  {id: "cinder:bone", label: "Bone Fields", group: GROUP, blurb: "White dust and ribs as tall as houses. Cinder Wretches walk here.",
    locate: () => travelTo(gen => biomeSpot(gen, CODE.BONE), "Cinderlands: the Bone Fields")},
  {id: "cinder:spires", label: "Slag Spires", group: GROUP, blurb: "Black columns from the lava sea to the roof, and falls of lava from the roof.",
    locate: () => travelTo(gen => biomeSpot(gen, CODE.SPIRES), "Cinderlands: the Slag Spires")},
  {id: "cinder:keep", label: "The Cinder Keep", group: GROUP, blurb: "A fortress nobody finished: ruined walls, four towers, a forge pit, and reliquaries with loot.",
    locate: () => travelTo(keepSpot, "Cinderlands: the Cinder Keep")},
];

