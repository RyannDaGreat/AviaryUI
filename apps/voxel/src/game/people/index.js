/**
 * People: the one entry for how anyone in the world looks. Every humanoid (village gnomes, soldiers, guards, shopkeepers, miners, cave folk, the scenery figures with a schedule,
 * city citizens, story people, crews, bandits and pirates) gets an appearance record (appearance.js) from a seed, the same seed always giving the same person, and half of
 * everyone is feminine and half masculine. This file holds the glue per kind: which role, clan, age and wealth a kind of person has. The designer (designer.js) draws the record.
 *
 * Hooks for other code:
 *   - `gnomeAppearance(extra, soldier)` for a village or cave gnome creature (mobs.js),
 *   - `figureAppearance(role, seed)` for a scenery figure or any crew member (crewvis, finds/, work/, vehicles/),
 *   - `appearanceOfJob(a, jobId)` when a gnome takes up a trade,
 *   - `HUMANOID_KINDS`: every kind of person and its path, which tests/people.mjs samples 1000 times each.
 */
import {hashString} from "../shops/standing.js";
import {makeAppearance, redress, presentationOf, clanOfBiome, PRESENTATIONS} from "./appearance.js";
import {outfitForRole} from "./outfits.js";
import {themeOfFlag} from "./themes.js";

export {makeAppearance, redress, presentationOf, clanOfBiome, PRESENTATIONS};
export {OUTFITS, outfitById} from "./outfits.js";

/** The role word of each Mine Shaft Colony job (mineshaft/colony.js ROLES) in outfit terms. */
const COLONY_ROLE = {miner: "miner", hoist: "builder", carter: "builder", smelter: "blacksmith", buyer: "merchant", foreman: "foreman", keeper: "shopkeeper"};
/** Shop kinds with no outfit of their own word, as the outfit that suits the keeper. (Shop keys with their own word, "bakery", "tavern", "smith"..., match an outfit's roles directly.) */
const SHOP_OUTFIT = {
  lamps: "shopkeeper", outfitter: "shopkeeper", toys: "shopkeeper", gadgets: "tinker", candy: "cook", provisions: "cook", butcher: "cook", fishmonger: "fisher", greengrocer: "gardener",
  weaponsmith: "blacksmith", armourer: "blacksmith", bookshop: "scholar", linking: "scholar", maps: "merchant", pets: "shepherd", garden: "gardener", jeweller: "merchant", tailor: "artist",
  furnishing: "carpenter", airport_cafe: "cook", airport_gifts: "shopkeeper", airport_pilot: "tinker", airport_crew: "tinker", airport_tower: "scholar", music: "bard", curio: "merchant", pawn: "merchant", boatshop: "fisher", clinic: "doctor", spaceoutfit: "traveller", gunsmith: "blacksmith",
};

/** Pure function. The outfit id a shop keeper wears. @example outfitOfShop("bakery") // "baker"  @example outfitOfShop("maps") // "merchant"  @example outfitOfShop("folk_potter") // "shopkeeper" */
export const outfitOfShop = shop => outfitForRole(shop)?.id ?? SHOP_OUTFIT[shop] ?? "shopkeeper";

/**
 * Pure function. The role word of a village or cave gnome from what the spawner says about it.
 *
 * @param {{shop?: string, guard?: boolean, colony?: {role: string}}} extra
 * @param {boolean} soldier
 * @returns {string|undefined} undefined = an ordinary resident or wanderer (everyday clothes by clan and wealth)
 * @example roleOfGnome({shop: "bakery"}, false) // "baker"
 * @example roleOfGnome({guard: true}, true) // "soldier"
 * @example roleOfGnome({colony: {role: "hoist"}}, false) // "builder"
 * @example roleOfGnome({role: "kimono"}, false) // "kimono"
 * @example roleOfGnome({}, false) // undefined
 */
export function roleOfGnome(extra, soldier) {
  if (soldier) return "soldier";
  if (extra.colony) return COLONY_ROLE[extra.colony.role] ?? "miner";
  if (extra.shop) return outfitOfShop(extra.shop);
  if (extra.role === "kimono") return "kimono";
  return undefined;
}

/**
 * Pure function. The appearance record of a gnome creature: seeded by its spawn point key when it has one (so it looks the same every visit and nothing needs saving), else by the
 * `rand` draw; clan from the biome it spawns in (cave folk are rock gnomes); child and elder residents only in the villages.
 *
 * @param {{spawnKey?: string, shop?: string, guard?: boolean, colony?: object, folk?: object, biome?: number, appearance?: object, hat?: string, x?: number, z?: number}} extra (hat: a parts.js HATS id that replaces the fashion hat)
 * @param {boolean} soldier - alive/soldiers.js isSoldier(extra)
 * @param {() => number} rand - a uniform [0, 1) source for gnomes with no spawn key (a wanderer is new every time anyway)
 * @returns {object} appearance record
 * @example gnomeAppearance({spawnKey: "gnome:10,64,-3"}, false).seed // "gnome:10,64,-3"
 * @example gnomeAppearance({spawnKey: "gnome:10,64,-3", biome: 4}, false).clan // "snow"
 * @example gnomeAppearance({spawnKey: "gnome:1,64,0"}, true).outfit // "soldier"
 * @example gnomeAppearance({folk: {id: 1}, spawnKey: "k"}, false).clan // "rock"
 */
export function gnomeAppearance(extra, soldier, rand = Math.random) { // extra.flag: the flag the gnome's place flies (era 7 worlds): a themed place dresses its people (themes.js)
  if (extra.appearance) return extra.appearance;
  const seed = extra.spawnKey ?? `gnome:${Math.round(extra.x ?? 0)},${Math.round(extra.z ?? 0)}:${Math.floor(rand() * 2 ** 32)}`;
  const resident = !!extra.spawnKey && !extra.shop && !extra.colony && !extra.guard;
  const clan = extra.folk || extra.colony ? "rock" : clanOfBiome(extra.biome);
  return makeAppearance({seed, kind: "gnome", clan, role: roleOfGnome(extra, soldier), ages: extra.ages ?? (resident ? ["child", "adult", "elder"] : ["adult", "elder"]), wealth: extra.shop ? 0.55 : extra.folk ? 0.3 : undefined, fair: resident, theme: themeOfFlag(extra.flag)?.key, signature: true, hat: extra.hat, presentation: extra.presentation ?? (extra.role === "kimono" ? "feminine" : undefined)});
}

/**
 * Pure function. The appearance of anyone drawn as a scenery figure or a crew member: a farmer, a lamplighter, a citizen on the sidewalk, a story person, a space crew member.
 *
 * @param {string} role - an outfit id or role word ("farmer", "lamplighter", "courier", "citizen", "soldier"...)
 * @param {string|number} seed - the identity (a position, a phase, an index): the same seed is the same person
 * @param {{template?: string, clan?: string, kind?: string, ages?: string[], wealth?: number, outfit?: string, presentation?: string, theme?: string}} [o] - theme: a themes.js key (a citizen of a themed city)
 * @returns {object} appearance record
 * @example figureAppearance("lamplighter", 7).outfit // "lamplighter"
 * @example figureAppearance("citizen", 3, {template: "human"}).template // "human"
 * @example figureAppearance("courier", "a").key === figureAppearance("courier", "a").key // true
 */
export function figureAppearance(role, seed, {template = "gnome", clan = "hill", kind = "figure", ages, wealth, outfit, presentation, theme} = {}) {
  return makeAppearance({seed: `${role}|${seed}`, kind, template, clan, role: outfit ? undefined : role, outfit, ages: ages ?? ["adult", "elder"], wealth, presentation, theme, fair: role === "citizen" || role === "villager"});
}

/**
 * Pure function. The appearance of one member of a vehicle crew (the hook for crewvis295: a tank crew, a ship's deck hands, a pilot). Seat `index` of the vehicle `key` is the same person every time.
 * Feed it to `personFigure(a, {tool: false, extra})` (finds/figures.js) instead of `buildFigure([...gnomeParts(gnome), ...extra])`.
 *
 * @param {string} role - an outfit id or role word: "soldier", "sailor", "pilot"...
 * @param {string|number} key - the vehicle's identity (its spawn key or id)
 * @param {number} index - the seat number
 * @returns {object} appearance record
 * @example crewAppearance("sailor", "boat7", 0).key === crewAppearance("sailor", "boat7", 0).key // true
 * @example crewAppearance("soldier", "tank3", 1).outfit // "soldier"
 */
export const crewAppearance = (role, key, index) => figureAppearance(role, `${key}:${index}`);

/**
 * Pure function. A gnome who takes up a trade keeps their face, build and presentation and puts on the trade's outfit.
 *
 * @param {object} a - appearance record
 * @param {string} jobId - an occupation id ("baker", "smith", "scribe", "fisher", "gardener", "shopkeeper"...)
 * @returns {object} new record (the same record when the person already wears that outfit)
 * @example appearanceOfJob(makeAppearance({seed: 1}), "smith").outfit // "blacksmith"
 * @example appearanceOfJob(makeAppearance({seed: 1}), "scribe").outfit // "scholar"
 */
export function appearanceOfJob(a, jobId) {
  const o = outfitForRole(jobId);
  return !o || o.id === a.outfit ? a : redress(a, o.id);
}

/** Pure function. A hash of an appearance's seed for places that want a number (a phase, a pose offset). @example seedNumber({seed: "a"}) // 3826002220 */
export const seedNumber = a => hashString(a.seed);

/**
 * Every kind of person the game draws and how its appearance is made: `(seed) => record`. tests/people.mjs samples each kind 1000 times and fails when either presentation is
 * outside 45 to 55 percent. A kind added here is tested; a kind of person that is not listed here is a kind that has no appearance model (the code reviewer's checklist for new people).
 */
export const HUMANOID_KINDS = {
  gnome_villager: seed => gnomeAppearance({spawnKey: `gnome:${seed}`}, false),
  gnome_wanderer: seed => gnomeAppearance({x: seed, z: 0}, false, () => hashString(`w${seed}`) / 2 ** 32),
  gnome_soldier: seed => gnomeAppearance({spawnKey: `gnome:${seed}`}, true),
  gnome_guard: seed => gnomeAppearance({spawnKey: `gnome:${seed}`, guard: true}, true),
  gnome_shopkeeper: seed => gnomeAppearance({spawnKey: `gnome:${seed}`, shop: ["bakery", "smith", "potion", "maps", "tavern", "toys"][seed % 6]}, false),
  gnome_miner: seed => gnomeAppearance({spawnKey: `gnome:${seed}`, colony: {role: "miner"}}, false),
  gnome_cave_folk: seed => gnomeAppearance({spawnKey: `gnome:${seed}`, folk: {id: 1}}, false),
  child: seed => makeAppearance({seed: `child|${seed}`, age: "child", clan: "hill"}),
  farmer: seed => figureAppearance("farmer", seed),
  lamplighter: seed => figureAppearance("lamplighter", seed),
  courier: seed => figureAppearance("courier", seed),
  caravan_driver: seed => figureAppearance("merchant", seed),
  carrier: seed => figureAppearance("builder", seed),
  dog_walker: seed => figureAppearance("villager", seed),
  worshipper: seed => figureAppearance("monk", seed),
  festival_crowd: seed => figureAppearance("villager", `crowd${seed}`),
  citizen: seed => figureAppearance("citizen", seed, {template: "human"}),
  story_person: seed => figureAppearance("traveller", seed, {template: "human"}),
  crew_member: seed => figureAppearance("builder", `crew${seed}`, {template: "human"}),
  bandit: seed => figureAppearance("rogue", seed, {template: "human", kind: "bandit"}),
  pirate: seed => figureAppearance("sailor", seed, {template: "human", kind: "pirate"}),
  boss: seed => figureAppearance("officer", seed, {template: "human", kind: "boss"}),
};
