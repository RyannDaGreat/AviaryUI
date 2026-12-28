/**
 * Creature, minion and NPC sprites. `registerCreatureSprites(atlas)` registers one painter per animation frame key listed in data/creatures.js and data/npcs.js
 * (`cr:<key>:<pose>_<i>`, `npc:<key>:<pose>_<i>`). Nothing is painted until the atlas asks for a key.
 *
 * Every creature has a LOOK: a body plan (art/plans_ground.js, art/plans_air.js), a feature option and three colours [main, highlight, accent]. Minions reuse the plan of the
 * creature named in their `art` field in their own colours (data `tint`), except the ones listed here with their own look. Sprites face right, feet on the bottom edge.
 * Style: 1 px outline in a dark shade of the body colour, light from the top left, readable at 2x.
 */
import {CREATURES} from "../data/creatures.js";
import {NPCS} from "../data/npcs.js";
import {palette, poseInfo, render} from "./shapes.js";
import {blob, bug, quad, biped, cap, mimic, fish} from "./plans_ground.js";
import {wings, ray, wisp, worm, burrow, hive, lens} from "./plans_air.js";
import {person, PEOPLE} from "./people.js";

const PLANS = {blob, bug, quad, biped, cap, mimic, fish, wings, ray, wisp, worm, burrow, hive, lens};

/** Pure function. Look row shorthand: plan, colours [main, highlight, accent], options. */
const L = (plan, c, o = {}) => ({plan, c, ...o});

/** Every hand-made creature look, keyed like CREATURES. */
const LOOKS = {
  dewjelly: L("blob", ["#7ad4ff", "#c0ecff", "#b0e8ff"], {feat: "jelly"}),
  thistle_bug: L("bug", ["#9ab04a", "#d8e08a", "#c86ab0"], {feat: "thistle"}),
  dusk_moth: L("wings", ["#8a70b0", "#e8dcf4", "#f0c8ff"], {feat: "moth", wl: 10}),
  hollow_scarecrow: L("biped", ["#b8884a", "#e8d098", "#e0b040"], {feat: "scarecrow"}),
  grave_mote: L("wisp", ["#9ad8b0", "#e8fff0", "#c8ffd8"], {feat: "mote"}),
  sand_skitter: L("bug", ["#d9c27a", "#f4e8b4", "#b89850"], {feat: "skitter"}),
  glassback_scarab: L("bug", ["#3ab8a8", "#d8fff4", "#7ad8c8"], {feat: "scarab"}),
  dust_wraith: L("wisp", ["#b8a060", "#f4e8b4", "#ffe890"], {feat: "wraith"}),
  mirage_hound: L("quad", ["#c8a060", "#f0d8a0", "#7ad8ff"], {feat: "hound"}),
  snow_puff: L("blob", ["#eef4fc", "#ffffff", "#cdd9e6"], {feat: "puff"}),
  icicle_hare: L("quad", ["#dce8f4", "#ffffff", "#9ee8ff"], {feat: "hare"}),
  rime_wisp: L("wisp", ["#7ad0e8", "#ffffff", "#9ee8ff"], {feat: "frost"}),
  frostbite_bat: L("wings", ["#6a8ab8", "#c0e0ff", "#9ee8ff"], {feat: "bat", wl: 9}),
  mire_leech: L("worm", ["#7a2a3a", "#c0505a", "#e08a90"], {feat: "leech"}),
  bog_hopper: L("blob", ["#7f9a3a", "#c0d870", "#d8e84a"], {feat: "frog"}),
  sporecap: L("cap", ["#b8a0d8", "#e0d0f4", "#a068c8"]),
  lantern_gnat: L("wings", ["#6a7a4a", "#e8f08a", "#f4f090"], {feat: "gnat", wl: 6}),
  cloud_finch: L("wings", ["#d8e4f8", "#ffffff", "#f0a040"], {feat: "bird", wl: 8}),
  gale_spirit: L("wisp", ["#a8d8e0", "#ffffff", "#d0f0f0"], {feat: "gale"}),
  thunder_ray: L("ray", ["#5a70d0", "#e0e8ff", "#ffe84a"]),
  cave_newt: L("quad", ["#c88a5a", "#f0c090", "#e8d060"], {feat: "newt"}),
  stone_slug: L("worm", ["#8890a0", "#d0d8e8", "#b0b8c8"], {feat: "slug"}),
  rock_gnat: L("wings", ["#8890a0", "#d0d8e8", "#c0c8d8"], {feat: "gnat", wl: 5}),
  geode_mimic: L("mimic", ["#7a6aa0", "#d8c8f0", "#c898f0"]),
  lurkworm: L("burrow", ["#a07858", "#d8b090", "#d8b090"]),
  dripfang: L("wings", ["#6a5a88", "#c8b8e0", "#a8e0ff"], {feat: "bat", wl: 8}),
  cairn_golem: L("biped", ["#8a92a4", "#d0d8e8", "#ffd070"], {feat: "golem"}),
  sporeling: L("blob", ["#7ac8e8", "#e0f4ff", "#3a98d0"], {feat: "sprout"}),
  glow_fly: L("wings", ["#5ab898", "#c8ffe8", "#9affd8"], {feat: "gnat", wl: 5}),
  fungal_brute: L("biped", ["#8a6ab0", "#e0d0f4", "#c868b0"], {feat: "brute"}),
  ice_slug: L("worm", ["#7ac8e0", "#ffffff", "#d0f4ff"], {feat: "ice"}),
  frost_imp: L("biped", ["#8ad0e8", "#ffffff", "#b8f4ff"], {feat: "imp", cast: true}),
  shard_golem: L("biped", ["#7ac0e0", "#ffffff", "#d0f8ff"], {feat: "shard"}),
  drone: L("wings", ["#e8b030", "#ffe890", "#fff0b0"], {feat: "bee", wl: 6}),
  hive_guard: L("bug", ["#e0a828", "#ffe890", "#7a4a14"], {feat: "guard"}),
  larva: L("worm", ["#f0e0a0", "#ffffff", "#d8b860"], {feat: "larva"}),
  deep_skulker: L("biped", ["#7078a0", "#c8d0f0", "#a8ffd8"], {feat: "skulker"}),
  crystal_bat: L("wings", ["#a070d8", "#f0e0ff", "#e8b8ff"], {feat: "bat", wl: 11}),
  gem_sprite: L("wisp", ["#5ad8b8", "#d8fff0", "#9affd8"], {feat: "gem"}),
  cinder_imp: L("biped", ["#d85a28", "#ffd070", "#ffb040"], {feat: "imp", cast: true}),
  magma_worm: L("burrow", ["#c8501e", "#ffd070", "#ffa030"], {glow: true}),
  ash_hound: L("quad", ["#58525a", "#908a96", "#ff7a3a"], {feat: "ember"}),
  ember_wraith: L("wisp", ["#d05a28", "#ffd070", "#ffb040"], {feat: "wraith"}),
  gloamling: L("biped", ["#6a4a9a", "#d8b8ff", "#e8a0ff"], {feat: "gloam"}),
  moon_howler: L("quad", ["#b8b0d8", "#f0ecff", "#ffe890"], {feat: "moon"}),
  veil_witch: L("wisp", ["#5a3a8a", "#d8b8ff", "#e8a0ff"], {feat: "witch"}),
  gremlin_scrapper: L("biped", ["#8a9098", "#e8e8f0", "#e8c070"], {feat: "scrapper"}),
  gremlin_sapper: L("biped", ["#8a9098", "#e8e8f0", "#ffd070"], {feat: "sapper", cast: true}),
  gremlin_warlock: L("biped", ["#6a6a78", "#c8c8d8", "#ff9a4a"], {feat: "warlock", cast: true}),
  eyelet: L("wings", ["#e8d870", "#fff8c8", "#c88a28"], {feat: "orb", wl: 3}),
  shore_crab: L("bug", ["#e8805a", "#ffc0a0", "#c04a30"], {feat: "crab"}),
  tide_nipper: L("fish", ["#4aa8d8", "#c0ecff", "#ffffff"]),
  hazel_wren: L("wings", ["#a87a4a", "#e0c090", "#e8a040"], {feat: "bird", wl: 6}),
  gull: L("wings", ["#e8eef4", "#ffffff", "#f0a040"], {feat: "bird", wl: 11}),
  cave_moth: L("wings", ["#a89878", "#e8dcc0", "#d8c8a8"], {feat: "moth", wl: 7}),
  waxnest: L("hive", ["#d49a28", "#efbf55", "#fff0b0"]),
  lens_turret: L("lens", ["#ffe890", "#fffbe0", "#c8742a"]),
  cinder_pet: L("wings", ["#ff7a3a", "#ffb070", "#ffd070"], {feat: "imp", wl: 7}),
};

/**
 * Pure function. The look of a creature: its own row, or for a minion the row of the creature it recolours, with the minion's tint colours
 * ([main, dark, light] in data becomes [main, highlight, accent]).
 *
 * @param {object} def a CREATURES row
 * @returns {{plan: string, c: string[], feat?: string}}
 * @example lookOf(CREATURES.dewpal).plan // "blob"
 */
export function lookOf(def) {
  const own = LOOKS[def.key];
  if (own) return def.tint && def.minion ? {...own, c: [def.tint[0], def.tint[2], own.c[2]]} : own;
  if (!def.minion) throw new Error(`creature ${def.key} has no look in art/creatures.js`);
  const base = LOOKS[def.art];
  if (!base) throw new Error(`minion ${def.key} recolours "${def.art}", which has no look`);
  return {...base, c: [def.tint[0], def.tint[2], def.tint[2]]};
}

/**
 * Query. Paint one creature frame.
 *
 * @param {object} def a CREATURES row
 * @param {string} pose pose key (idle, walk, windup, ...)
 * @param {number} i frame index
 * @param {number} n frame count of the pose
 * @returns {import("./pixel.js").PixelArt} a def.size[0] x def.size[1] canvas, feet at the bottom
 */
export function paintCreature(def, pose, i, n) {
  const look = lookOf(def), P = palette(...look.c), plan = PLANS[look.plan];
  if (!plan) throw new Error(`creature ${def.key}: unknown plan "${look.plan}"`);
  return render(def.size[0], def.size[1], [def.w, def.h], P, (a, box) => plan(a, P, box, poseInfo(pose, i, n), look));
}

/** Query. Paint one NPC frame. @returns {import("./pixel.js").PixelArt} */
export function paintNpc(def, pose, i, n) {
  const look = PEOPLE[def.key];
  if (!look) throw new Error(`npc ${def.key} has no look in art/people.js`);
  const P = palette(...look.c);
  return render(def.size[0], def.size[1], [def.w, def.h], P, (a, box) => person(a, P, box, poseInfo(pose, i, n), look));
}

/** Command. Register a painter for every frame in `frames` ({pose: [key, ...]}). */
function registerFrames(atlas, frames, paint) {
  for (const [pose, keys] of Object.entries(frames)) keys.forEach((key, i) => atlas.register(key, () => paint(pose, i, keys.length)));
}

/** Command. Register every creature, minion and NPC frame with the atlas. */
export function registerCreatureSprites(atlas) {
  for (const def of Object.values(CREATURES)) registerFrames(atlas, def.frames, (pose, i, n) => paintCreature(def, pose, i, n));
  for (const def of Object.values(NPCS)) registerFrames(atlas, def.frames, (pose, i, n) => paintNpc(def, pose, i, n));
}
