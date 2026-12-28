/**
 * The Field Guide: a page of the pack that fills in as you meet each creature and plant. An entry stays a "?" until its first sighting; then
 * it shows a picture (a creature's model, a plant's icon), the line of descriptions.js and plain facts read from the definitions.
 *
 * Every kind of mobs.js KINDS has an entry and every plant block that is its own item, so a creature or plant added later (the bestiary, a new
 * biome) is in the guide with no change here. Sightings are checked twice a second: a creature counts when it is within SIGHT_RANGE, in front
 * of you and not behind a wall; a plant when it grows within PLANT_RANGE of your head. Only kinds not yet seen are tested, so the cost falls
 * to almost nothing as the guide fills.
 *
 * A third page, Places, has one entry for every underground biome (deep/biomes/): a "?" until you first stand in it, then its name, the layer and its blurb.
 *
 * The Plague page (plague/guide.js) has a page for each part of the plague: the sickness, how it spreads, the turned, the cure and its recipe, the blight, a fallen village, the hazmat set, the clinic, an outbreak; each is a "?" until you see it.
 *
 * The Cave folk page (deep/folk/guide.js) has an entry for each kind of folk that lives in a camp of the nooks; each is a "?" until you see one of its people.
 *
 * The Landmarks page has one entry for every wild place of the surface (wild/): a "?" until you come within a few blocks of one, then its name and blurb.
 *
 * The Weapons page lists every gun, thrown weapon and blade: a "?" until the first one is in your pack, then its picture, line and facts.
 *
 * The Passport is the fifth page: one stamp for every region you have stood in (the name, its biome, the day), kept per world. A region is
 * stamped by being in it, the same check as a sighting, so it costs one `regionOf` call twice a second.
 */
import {blocks} from "../blocks.js";
import {items, ITEM} from "../items.js";
import {KINDS} from "../mobs.js";
import {foundOf} from "../enemies/found.js"; // where a hostile kind is found and how common it is (enemies/audit.js)
import {CREATURE_NOTES} from "../descriptions.js";
import {BIOMES, worldBiomeAt} from "../deep/biomes/index.js";
import {BLOB_TIERS} from "../regions.js";
import {worldIdOf} from "../universe/profiles.js";
import {WILD, WILD_GRID} from "../wild/index.js";
import {GUNS} from "../military/data.js";
import {BLADES} from "../weapons/batch3.js";
import {rarityOf, RARITIES, LEGENDS} from "../weapons/legend.js";
import {plagueEntries, plagueSightings} from "../plague/guide.js";
import {dungeonEntries, dungeonSightings} from "../dungeons/guide.js";
import {folkEntries, folkSightings} from "../deep/folk/guide.js";
import {bookEntries} from "../tomes/guide.js";
import {lightEntries} from "../flashlights/guide.js";
import {Marks, SEEN, MET, CAUGHT} from "../guide/marks.js";
import {BIOMES as LAND_BIOMES} from "../biomes.js";
import {SHOPS} from "../trades.js";

/** Seconds between sighting checks. */
const SIGHT_EVERY = 0.5;
/** A creature is seen within this many blocks when in front of you (the cosine of the half view angle that counts as in front), or within NEAR_SEEN blocks in any direction. */
const SIGHT_RANGE = 32, SIGHT_COS = 0.45, NEAR_SEEN = 3;
/** Blocks within which a sick or turned creature counts for its Plague page. */
const PLAGUE_SIGHT = 16, FOLK_SIGHT = 16;
/** Step (blocks) of the line of sight walk from the eye to a creature. */
const SIGHT_STEP = 0.5;
/** A wild place is seen from this many blocks beyond its own reach (a plan's rectangle is its reach round the middle). */
const LANDMARK_MARGIN = 8;
/** Plants within this box half-size (x and z, then y) round the head are seen. */
const PLANT_RANGE = 5, PLANT_RANGE_Y = 3;
/** A creature is met when it is within this many blocks of you (any direction). */
const MET_RANGE = 6;

/** Region sizes from the biggest to the smallest, the order the Passport counts them in (regions.js: a mega region, then the blob layers). */
export const REGION_SIZES = ["mega", ...BLOB_TIERS.map(t => t.name)];

/**
 * Pure function. The key of a region's stamp: regions are numbered per world, so the world is part of it.
 *
 * @param {string} worldId - universe/profiles.js world id ("home", "moon"...)
 * @param {number} regionId - the region's id (regions.js)
 * @returns {string}
 *
 * @example stampKey("home", 1234) // "home:1234"
 * @example stampKey("moon", 1234) // "moon:1234"
 */
export const stampKey = (worldId, regionId) => `${worldId}:${regionId}`;

/**
 * Pure function. The stamps as save data, in table form: a stamp repeats its world, biome and size, and the key repeats the world, so they are stored once in a
 * list each and a stamp holds their places in it. A stamp is a row `[world, region id, name, biome, size, day]` (the first, fourth and fifth are places in
 * `worlds`, `biomes` and `sizes`). The save of 500 stamps is about 40 percent of the size of the list of pairs it replaced (tests/passport.mjs measures it).
 *
 * @param {Array<[string, {name: string, biome: string, size: string, world: string, day: number}]>} stamps - [stampKey, stamp] in the order visited
 * @returns {{worlds: string[], biomes: string[], sizes: string[], rows: Array<[number, string, string, number, number, number]>}}
 *
 * @example packStamps([["home:7", {name: "Aldermoor", biome: "flats", size: "mega", world: "home", day: 2}]]) // {worlds: ["home"], biomes: ["flats"], sizes: ["mega"], rows: [[0, "7", "Aldermoor", 0, 0, 2]]}
 * @example packStamps([]).rows // []
 */
export function packStamps(stamps) {
  const worlds = [], biomes = [], sizes = [], at = (list, value) => { const i = list.indexOf(value); return i >= 0 ? i : list.push(value) - 1; };
  const rows = stamps.map(([key, s]) => [at(worlds, s.world), key.slice(s.world.length + 1), s.name, at(biomes, s.biome), at(sizes, s.size), s.day]);
  return {worlds, biomes, sizes, rows};
}

/**
 * Pure function. The stamps of a save, as [stampKey, stamp] in the order visited. Reads the table form of `packStamps` and the list of pairs that saves before 2.3.10
 * held (those load unchanged and are written in table form from the next save on).
 *
 * @param {object|Array} saved - `packStamps` data, or an older list of [key, stamp]
 * @returns {Array<[string, {name: string, biome: string, size: string, world: string, day: number}]>}
 *
 * @example unpackStamps(packStamps([["home:7", {name: "Aldermoor", biome: "flats", size: "mega", world: "home", day: 2}]]))[0][0] // "home:7"
 * @example unpackStamps([["moon:3", {name: "Dust", biome: "peaks", size: "micro", world: "moon", day: 0}]])[0][1].name // "Dust"
 * @example unpackStamps([]) // []
 */
export function unpackStamps(saved) {
  if (Array.isArray(saved)) return saved;
  return saved.rows.map(([w, id, name, b, s, day]) => [stampKey(saved.worlds[w], id), {name, biome: saved.biomes[b], size: saved.sizes[s], world: saved.worlds[w], day}]);
}

/**
 * Pure function. Whether every word of a search appears in a text, ignoring case (a stamp's name, biome, size and world in the Passport's search box). An empty search matches.
 *
 * @param {string} text @param {string} query
 * @returns {boolean}
 *
 * @example matchesWords("Aldermoor Flats, mega, home", "alder mega") // true
 * @example matchesWords("Aldermoor Flats, mega, home", "moon") // false
 * @example matchesWords("anything", "  ") // true
 */
export const matchesWords = (text, query) => query.toLowerCase().split(/\s+/).filter(Boolean).every(word => text.toLowerCase().includes(word));

/**
 * Pure function. How many stamps of each region size, biggest size first (a size without stamps is left out).
 *
 * @param {Iterable<{size: string}>} stamps
 * @returns {Array<[string, number]>}
 *
 * @example stampCounts([{size: "micro"}, {size: "mega"}, {size: "micro"}]) // [["mega", 1], ["micro", 2]]
 * @example stampCounts([]) // []
 */
export function stampCounts(stamps) {
  const count = new Map();
  for (const s of stamps) count.set(s.size, (count.get(s.size) ?? 0) + 1);
  return REGION_SIZES.filter(size => count.has(size)).map(size => [size, count.get(size)]);
}

/**
 * Pure function. The guide's two lists: every creature kind (key, name) and every plant block that is its own item, in table order. A kind
 * with `guide: false` stays out (a practice dummy, a person).
 *
 * @param {Record<string, {name: string, guide?: boolean}>} kinds - mobs.js KINDS
 * @param {Array<{key: string, cat: string, noItem?: boolean}>} blockList - blocks.js blocks
 * @param {Record<string, number>} itemIds - items.js ITEM
 * @returns {{creatures: Array<{key: string, name: string}>, plants: Array<{key: string, name: string, block: number}>}}
 *
 * @example guideEntries({deer: {name: "Deer"}}, [{key: "fern", name: "Fern", cat: "plants"}, {key: "stone", name: "Stone", cat: "stone"}], {fern: 4}).plants // [{key: "fern", name: "Fern", block: 0}]
 * @example guideEntries({deer: {name: "Deer"}, dummy: {name: "Dummy", guide: false}}, [], {}).creatures // [{key: "deer", name: "Deer"}]
 */
export function guideEntries(kinds, blockList, itemIds) {
  const creatures = Object.entries(kinds).filter(([, d]) => d.guide !== false).map(([key, d]) => ({key, name: d.name}));
  const plants = blockList.flatMap((b, i) => b.cat === "plants" && !b.noItem && itemIds[b.key] !== undefined ? [{key: b.key, name: b.name, block: i}] : []);
  return {creatures, plants};
}

/**
 * Pure function. The guide's page of places: one entry for each underground biome, in registry order.
 *
 * @param {{id: string, name: string, layer: string, blurb: string}[]} biomes - deep/biomes BIOMES
 * @returns {{key: string, name: string, layer: string, blurb: string}[]}
 *
 * @example placeEntries([{id: "salt_bed", name: "Salt Bed", layer: "crystal", blurb: "A dry white hall.", danger: 1}]) // [{key: "salt_bed", name: "Salt Bed", layer: "crystal", blurb: "A dry white hall."}]
 */
export const placeEntries = biomes => biomes.map(({id, name, layer, blurb}) => ({key: id, name, layer, blurb}));

/**
 * Pure function. The guide's page of landmarks: one entry for every wild place type, in registry order.
 *
 * @param {{key: string, name: string, blurb: string}[]} types - wild/index.js WILD
 * @returns {{key: string, name: string, blurb: string}[]}
 *
 * @example landmarkEntries([{key: "salt_pan", name: "Salt Pan", blurb: "A white flat.", weight: 3}]) // [{key: "salt_pan", name: "Salt Pan", blurb: "A white flat."}]
 */
export const landmarkEntries = types => types.map(({key, name, blurb}) => ({key, name, blurb}));

/**
 * Pure function. The types of the wild places a player at (x, z) is near enough to have seen: each plan's rectangle, grown by `margin`, holds the point.
 *
 * @param {Array<{type: string, rect: number[]}|null>} plans - the wild plans of the cells round the player (null for an empty cell)
 * @param {number} x @param {number} z
 * @param {number} margin
 * @returns {string[]}
 *
 * @example landmarksNear([{type: "salt_pan", rect: [0, 0, 20, 20]}, null], 25, 10, 8) // ["salt_pan"]
 * @example landmarksNear([{type: "salt_pan", rect: [0, 0, 20, 20]}], 40, 10, 8) // []
 */
export const landmarksNear = (plans, x, z, margin) => plans.filter(p => p && x >= p.rect[0] - margin && x <= p.rect[2] + margin && z >= p.rect[1] - margin && z <= p.rect[3] + margin).map(p => p.type);

/**
 * Pure function. The guide's page of weapons: every gun item (military guns, flare guns, thrown weapons), every blade and the Grapple Hook, in table order.
 *
 * @param {Array<{key: string, name: string, kind: string}|null>} itemList - items.js items (an unused id is a null hole)
 * @param {string[]} bladeKeys - keys of the blades (weapons/batch3.js BLADES)
 * @returns {{key: string, name: string}[]}
 *
 * @example weaponEntries([{key: "pocket_pistol", name: "Pocket Pistol", kind: "gun"}, {key: "stone", name: "Stone", kind: "block"}], []) // [{key: "pocket_pistol", name: "Pocket Pistol"}]
 * @example weaponEntries([{key: "grapple_hook", name: "Grapple Hook", kind: "gadget", grapple: 48}], []) // [{key: "grapple_hook", name: "Grapple Hook"}]
 * @example weaponEntries([{key: "machete", name: "Machete", kind: "weapon"}, {key: "iron_sword", name: "Iron Sword", kind: "weapon"}], ["machete"]) // [{key: "machete", name: "Machete"}]
 */
export const weaponEntries = (itemList, bladeKeys) => itemList.filter(i => i && (i.kind === "gun" || i.grapple || i.pouch || i.guard || bladeKeys.includes(i.key))).map(({key, name}) => ({key, name}));

/**
 * Pure function. Plain facts about a weapon for its guide entry: a gun's damage, magazine, fire mode, ammo, rarity and perk; a blade's damage and reach. Anything else has none.
 *
 * @param {{dmg?: number, pellets?: number, mag?: number, auto?: boolean, ammo?: string[], damage?: number, reach?: number}|undefined} def - a GUNS row or a BLADES row
 * @param {(key: string) => string} nameOf - item key -> item name
 * @returns {string[]}
 *
 * @example weaponFacts({dmg: 5, pellets: 1, mag: 30, auto: true, ammo: ["rnd_rifle"], tier: 2}, k => "Rifle Rounds") // ["Damage 5", "Magazine 30", "Automatic: hold to fire", "Ammo: Rifle Rounds", "Rarity: Uncommon"]
 * @example weaponFacts({dmg: 9, pellets: 1, mag: 6, auto: false, ammo: ["x"], rarity: "epic", perk: {line: "Each kill heals you three."}}, k => k).slice(-2) // ["Rarity: Epic", "Perk: Each kill heals you three."]
 * @example weaponFacts({dmg: 3, pellets: 8, mag: 8, auto: false, ammo: ["rnd_shell", "rnd_slug"]}, k => k)[0] // "Damage 3 x 8 pellets"
 * @example weaponFacts({damage: 8, reach: 3}, k => k) // ["Damage 8", "Reach 3 blocks"]
 * @example weaponFacts(undefined, k => k) // []
 */
export function weaponFacts(def, nameOf) {
  if (!def) return [];
  if (def.damage !== undefined) return [`Damage ${def.damage}`, `Reach ${def.reach} blocks`];
  return [`Damage ${def.dmg}${def.pellets > 1 ? ` x ${def.pellets} pellets` : ""}`, `Magazine ${def.mag}`, def.auto ? "Automatic: hold to fire" : "One shot per click", `Ammo: ${def.ammo.map(nameOf).join(", ")}`, `Rarity: ${rarityOf(def)[0].toUpperCase()}${rarityOf(def).slice(1)}`, ...(def.perk ? [`Perk: ${def.perk.line}`] : [])];
}

/** The plague lines of a creature that can pass the plague on, and of an animal the plague turned (plague/zombies.js). */
const CARRIER_LINE = "Carries the plague: a creature it stands next to may fall sick", ROTTED_LINE = "A Plague Cure turns it back into the animal it was";

/** The temper line of a neutral creature: one that warns (a growl, a roar, a stamp), then charges or lunges (bestiary/kit.js guardian). */
const NEUTRAL_TEMPER = "Wary: warns first, fights if you come close or hit it";

/**
 * Pure function. Plain facts about a creature for its guide entry, from its definition.
 *
 * @param {{hostile?: boolean, neutral?: boolean, boss?: boolean, tame?: string, health: number, light?: number, drops?: Array<[string, number, number, number]>}} def
 * @param {(key: string) => string} nameOf - item key -> item name
 * @returns {string[]}
 *
 * @example creatureFacts({health: 9, hostile: true, drops: [["bone", 1, 1, 0.5]]}, k => k === "bone" ? "Bone" : k) // ["Hostile: comes out in the dark", "Health 9", "Drops: Bone"]
 * @example creatureFacts({health: 14, neutral: true, drops: []}, k => k) // ["Wary: warns first, fights if you come close or hit it", "Health 14"]
 * @example creatureFacts({health: 3, light: 6, drops: []}, k => k) // ["Peaceful", "Health 3", "Glows"]
 * @example creatureFacts({health: 6, hostile: true, carrier: true, drops: []}, k => k) // ["Hostile: comes out in the dark", "Health 6", "Carries the plague: a creature it stands next to may fall sick"]
 * @example creatureFacts({health: 14, tame: "a bone or meat", drops: []}, k => k) // ["Peaceful", "Health 14", "Tame it: hold a bone or meat and right click"]
 */
export function creatureFacts(def, nameOf) {
  const temper = def.boss ? "Boss: guards its lair" : def.hostile ? "Hostile: comes out in the dark" : def.neutral ? NEUTRAL_TEMPER : "Peaceful";
  const drops = [...new Set((def.drops ?? []).map(d => nameOf(d[0])))];
  return [temper, `Health ${def.health}`, ...(def.carrier ? [CARRIER_LINE] : []), ...(def.rotted ? [ROTTED_LINE] : []), ...(def.light ? ["Glows"] : []), ...(def.tame ? [`Tame it: hold ${def.tame} and right click`] : []), ...(drops.length ? [`Drops: ${drops.join(", ")}`] : [])];
}

/**
 * Pure function. Whether a point is in front of a viewer: within `range`, and inside the view cone (cosine `cos`), or within `near` anywhere.
 *
 * @param {number[]} eye - [x, y, z]
 * @param {number[]} look - unit view direction [x, y, z]
 * @param {number[]} p - [x, y, z]
 * @returns {boolean}
 *
 * @example inSight([0, 0, 0], [0, 0, -1], [0, 0, -10], 32, 0.45, 3) // true
 * @example inSight([0, 0, 0], [0, 0, -1], [0, 0, 10], 32, 0.45, 3) // false (behind)
 * @example inSight([0, 0, 0], [0, 0, -1], [0, 0, 2], 32, 0.45, 3) // true (close enough anywhere)
 */
export function inSight(eye, look, p, range, cos, near) {
  const dx = p[0] - eye[0], dy = p[1] - eye[1], dz = p[2] - eye[2], d = Math.hypot(dx, dy, dz);
  if (d <= near) return true;
  return d <= range && (dx * look[0] + dy * look[1] + dz * look[2]) / d >= cos;
}

/**
 * Pure function. Whether the straight line from a to b passes no opaque cell (walked in steps of SIGHT_STEP; the end cells are not tested).
 *
 * @param {(x: number, y: number, z: number) => boolean} opaqueAt - whether the cell holding a point blocks sight
 * @returns {boolean}
 *
 * @example clearLine(() => false, [0, 0, 0], [10, 0, 0]) // true
 * @example clearLine((x) => x >= 4 && x < 5, [0.5, 0.5, 0.5], [9.5, 0.5, 0.5]) // false (a wall at x 4)
 */
export function clearLine(opaqueAt, a, b) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.floor(d / SIGHT_STEP);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (opaqueAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)) return false;
  }
  return true;
}

/** Query. Item name of an item key (the key itself when no item has it). */
const itemName = key => (ITEM[key] !== undefined ? items[ITEM[key]].name : key);

/** Rarity names for the guide: "epic" -> "Epic". */
const titled = word => word[0].toUpperCase() + word.slice(1);

/**
 * Pure function. The lines of the guide's "Rarity and perks" page: how rarity works, then each named gun the player has found with its rarity and perk (the best first),
 * and a count of those not found yet (their perks stay hidden).
 *
 * @param {Record<string, {name: string, rarity: string, perk: {line: string}}>} legends - weapons/legend.js LEGENDS
 * @param {Set<string>|Map<string, any>} found - item keys of the weapons seen so far
 * @returns {string[]}
 *
 * @example rarityLines({mercy: {name: "Mercy", rarity: "epic", perk: {line: "Each kill heals you three."}}, ghost: {name: "Ghost", rarity: "legendary", perk: {line: "Goes through four."}}}, new Set(["mercy"]))
 * // [..., "Mercy (Epic): Each kill heals you three.", "1 named gun not found yet."]
 */
export function rarityLines(legends, found) {
  const order = Object.entries(legends).sort((a, b) => RARITIES.indexOf(b[1].rarity) - RARITIES.indexOf(a[1].rarity));
  const have = order.filter(([key]) => found.has(key)), missing = order.length - have.length;
  return [
    `Rarity goes ${RARITIES.map(titled).join(", ")}. Sidearms are Common, main guns Uncommon and heavy guns Rare.`,
    "Named guns beat their base gun and carry a perk. They drop from officer and heavy crates and from bosses.",
    ...have.map(([, l]) => `${l.name} (${titled(l.rarity)}): ${l.perk.line}`),
    ...(missing ? [`${missing} named gun${missing === 1 ? "" : "s"} not found yet.`] : []),
  ];
}

/** Query. The "Rarity and perks" page lines for the guide, from the named guns found so far. @param {Map<string, any>} found - Field Guide `weapons` map */
export const rarityPageLines = found => rarityLines(LEGENDS, found);

/** Query. Everything the guide page shows for one weapon: its facts, from the gun table or the blade table (a thrown weapon has none beyond its line). @param {string} key - an item key */
export function weaponEntry(key) {
  const def = BLADES[key] ?? GUNS[items[ITEM[key]].gun];
  return {facts: weaponFacts(def, itemName)};
}

/**
 * Query. Everything the guide page shows for one creature: name, note (descriptions.js CREATURE_NOTES, or the kind's own `note`) and facts.
 * @param {string} kind - a key of KINDS
 * @returns {{name: string, note: string, facts: string[]}}
 */
export function creatureEntry(kind) {
  const def = KINDS[kind];
  return {name: def.name, note: CREATURE_NOTES[kind] ?? def.note ?? "", facts: [...creatureFacts(def, itemName), ...foundOf(kind)]};
}

export class FieldGuide {
  /** @param {object} g - the game */
  constructor(g) {
    this.g = g;
    this.entries = {...guideEntries(KINDS, blocks, ITEM), places: placeEntries(BIOMES), landmarks: landmarkEntries(WILD), plague: plagueEntries(itemName, kind => KINDS[kind].name), dungeons: dungeonEntries(kind => KINDS[kind].name), folk: folkEntries(itemName, id => BIOMES.find(b => b.id === id).name), weapons: weaponEntries(items, Object.keys(BLADES)), books: bookEntries(), lights: lightEntries()};
    this.plantOfBlock = new Map(this.entries.plants.map(p => [p.block, p.key]));
    this.creatureKeys = new Set(this.entries.creatures.map(c => c.key));
    this.weaponKeys = new Set(this.entries.weapons.map(w => w.key));
    this.start(null);
  }

  /**
   * Command. Loads the sightings of a world (or none for a new one).
   * @param {{creatures?: Array<[string, {region: string, day: number}]>, plants?: Array<[string, {region: string, day: number}]>, places?: Array<[string, {region: string, day: number}]>, stamps?: object|Array}|null} saved - `stamps` is `packStamps` data (or the older list of pairs)
   */
  start(saved) {
    this.creatures = new Map(saved?.creatures ?? []); // kind -> where and on which day it was first seen
    this.plants = new Map(saved?.plants ?? []);
    this.weapons = new Map(saved?.weapons ?? []); // weapon item key -> where and on which day it was first in the pack
    this.folk = new Map(saved?.folk ?? []); // cave folk entry key -> where and on which day one of its people was first seen (deep/folk/guide.js)
    this.research = new Map(saved?.research ?? []); // the Plague Clinic's research: zombie kind -> samples handed in (plague/clinic.js)
    this.plague = new Map(saved?.plague ?? []); // plague page key -> where and on which day it was first seen (plague/guide.js)
    this.dungeons = new Map(saved?.dungeons ?? []); // dungeon page key -> where and on which day it was first seen (dungeons/guide.js)
    this.lights = new Map(saved?.lights ?? []); // light item key -> where and on which day the first one was in the pack (flashlights/guide.js)
    this.books = new Map(saved?.books ?? []); // tome id -> where and on which day it was first found (tomes/guide.js)
    this.shelves = new Set(saved?.shelves ?? []); // bookshelves searched in saves of 2.3.22 and before ("world:x,y,z"): kept so those saves load unchanged; shelves are containers now (shelves/)
    this.places = new Map(saved?.places ?? []); // underground biome id -> where and on which day it was first entered
    this.landmarks = new Map(saved?.landmarks ?? []); // wild place type -> where and on which day it was first seen
    this.stamps = new Map(unpackStamps(saved?.stamps ?? [])); // stampKey -> the region's name, biome key, size and world, and the day of the first visit (in the order visited)
    this.marks = new Marks(saved?.marks); // the Field Guide v2 marks: seen, met, caught per entry id (guide/marks.js)
    this.timer = 0;
  }

  /** Query. The sightings as save data. */
  toJSON() { return {creatures: [...this.creatures], plants: [...this.plants], places: [...this.places], landmarks: [...this.landmarks], plague: [...this.plague], research: [...this.research], dungeons: [...this.dungeons], folk: [...this.folk], weapons: [...this.weapons], books: [...this.books], lights: [...this.lights], shelves: [...this.shelves], stamps: packStamps([...this.stamps]), marks: this.marks.toJSON()}; }

  /**
   * Command. Every SIGHT_EVERY seconds: records the creatures and plants seen for the first time and says so.
   * @param {number} dt
   * @param {number} day - days since the world began (sundries/runtime.js counts them)
   */
  update(dt, day) {
    if ((this.timer += dt) < SIGHT_EVERY) return;
    this.timer = 0;
    this.stampHere(day);
    this.noteMarks();
    const g = this.g, p = g.player, eye = [p.body.x, p.body.y + p.eyeHeight, p.body.z];
    const look = [-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)];
    const opaqueAt = (x, y, z) => { const id = g.world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); return id < 0 || blocks[id].opaque; };
    for (const m of g.mobs.list) {
      if (this.creatures.has(m.kind) || m.removed || !this.creatureKeys.has(m.kind)) continue;
      const c = m.centre;
      if (inSight(eye, look, c, SIGHT_RANGE, SIGHT_COS, NEAR_SEEN) && clearLine(opaqueAt, eye, c)) this.record(this.creatures, m.kind, KINDS[m.kind].name, this.entries.creatures.length, day);
    }
    const here = worldBiomeAt(g.world.terrain, p.body.x, p.body.y, p.body.z);
    if (here && !this.places.has(here.biome.id)) this.record(this.places, here.biome.id, here.biome.name, this.entries.places.length, day);
    this.noteWeapons(day);
    this.noteBooks();
    this.noteLights(day);
    if (this.folk.size < this.entries.folk.length) for (const key of folkSightings(g, {x: eye[0], z: eye[2]}, FOLK_SIGHT)) if (!this.folk.has(key)) this.record(this.folk, key, this.entries.folk.find(e => e.key === key).name, this.entries.folk.length, day);
    this.noteLandmarks(day, p.body.x, p.body.z);
    if (this.plague.size < this.entries.plague.length) for (const key of plagueSightings(g, {x: eye[0], y: eye[1], z: eye[2]}, PLAGUE_SIGHT)) if (!this.plague.has(key)) this.record(this.plague, key, this.entries.plague.find(e => e.key === key).name, this.entries.plague.length, day);
    if (this.dungeons.size < this.entries.dungeons.length) for (const key of dungeonSightings(g)) if (!this.dungeons.has(key)) this.record(this.dungeons, key, this.entries.dungeons.find(e => e.key === key).name, this.entries.dungeons.length, day);
    const [hx, hy, hz] = eye.map(Math.floor);
    for (let y = hy - PLANT_RANGE_Y; y <= hy + PLANT_RANGE_Y; y++) for (let z = hz - PLANT_RANGE; z <= hz + PLANT_RANGE; z++) for (let x = hx - PLANT_RANGE; x <= hx + PLANT_RANGE; x++) {
      const key = this.plantOfBlock.get(g.world.getBlock(x, y, z));
      if (key && !this.plants.has(key)) this.record(this.plants, key, blocks[g.world.getBlock(x, y, z)].name, this.entries.plants.length, day);
    }
  }

  /**
   * Command. The marks of the Field Guide v2 (guide/marks.js), twice a second: creatures seen and met, items that were in the pack, the land biome stood in, the vehicle driven, the Buddies caught.
   * Cheap: a lookup per creature kind, one pass over the pack slots, and nothing is built for a mark already given.
   */
  noteMarks() {
    const g = this.g, m = this.marks, b = g.player.body;
    for (const kind of this.creatures.keys()) m.add(`creature:${kind}`, SEEN);
    for (const mob of g.mobs.list) if (!mob.removed && KINDS[mob.kind] && Math.hypot(mob.centre[0] - b.x, mob.centre[1] - b.y, mob.centre[2] - b.z) <= MET_RANGE) m.add(`creature:${mob.kind}`, SEEN | MET);
    const dex = g.inventory.buddies?.dex ?? {};
    for (const kind in dex) if (dex[kind]) m.add(`creature:${kind}`, SEEN | MET | CAUGHT);
    for (const s of g.inventory.slots) if (s) m.add(`item:${items[s.id].key}`, SEEN);
    const land = LAND_BIOMES[g.world.terrain.biomeAt(b.x, b.z)];
    if (land) m.add(`biome:${land.key}`, SEEN | MET);
    const kind = g.military?.vehicles?.driven?.kind;
    if (kind) m.add(`vehicle:${kind}`, SEEN | MET);
  }

  /** Command. Marks a shop as met (its keeper's trade window opened); the trade event carries the shop's name. */
  noteShop(name) {
    const key = Object.keys(SHOPS).find(k => SHOPS[k].name === name);
    if (key) this.marks.add(`shop:${key}`, SEEN | MET);
  }

  /** Command. Records the wild places the player is near for the first time (the plan cards of the nine cells round the player, only while some type is unseen; there are none in a world that does not allow wild places). */
  noteLandmarks(day, x, z) {
    const g = this.g;
    if (this.landmarks.size >= this.entries.landmarks.length) return;
    const cell = WILD_GRID.cell, cx = Math.floor(x / cell), cz = Math.floor(z / cell), nine = [];
    for (let iz = cz - 1; iz <= cz + 1; iz++) for (let ix = cx - 1; ix <= cx + 1; ix++) nine.push([ix, iz]);
    const plans = g.world.scout.cells("wild", nine); // plan cards from the planner worker (planner.js); null until it has answered
    if (!plans) return;
    for (const type of landmarksNear(plans, x, z, LANDMARK_MARGIN)) {
      if (!this.landmarks.has(type)) this.record(this.landmarks, type, WILD.find(t => t.key === type).name, this.entries.landmarks.length, day);
    }
  }

  /** Command. Logs the books that are in the pack for the first time (a book taken off a shelf, bought or traded: noteBook ignores a second copy). */
  noteBooks() {
    for (const s of this.g.inventory.slots) if (s && items[s.id].tome) this.noteBook(items[s.id].tome);
  }

  /** Command. Records the weapons that are in the pack for the first time (one pass over the slots, only for weapons not yet seen). */
  noteWeapons(day) {
    for (const s of this.g.inventory.slots) {
      const key = s && items[s.id].key;
      if (key && this.weaponKeys.has(key) && !this.weapons.has(key)) this.record(this.weapons, key, items[s.id].name, this.entries.weapons.length, day);
    }
  }

  /** Command. Records the lights (flashlights/) that are in the pack for the first time. */
  noteLights(day) {
    for (const s of this.g.inventory.slots) {
      const key = s && items[s.id].light;
      if (key && !this.lights.has(key)) this.record(this.lights, key, items[s.id].name, this.entries.lights.length, day);
    }
  }

  /** Command. Stamps the passport when the player stands in a region for the first time (says so, with the page sound). */
  stampHere(day) {
    const g = this.g, b = g.player.body, world = worldIdOf(g.world), r = g.atlas.regionOf(b.x, b.z), key = stampKey(world, r.id);
    if (this.stamps.has(key)) return;
    this.stamps.set(key, {name: r.name, biome: r.biome, size: r.size, world, day});
    g.sound("guide_page", b.x, b.y + g.player.eyeHeight, b.z);
    g.say(`Passport: ${r.name} stamped (${this.stamps.size} regions)`);
  }

  /** Command. Logs a book found for the first time (a second copy changes nothing). */
  noteBook(id) {
    if (this.books.has(id)) return;
    const day = this.g.sundries.days;
    this.record(this.books, id, this.entries.books.find(e => e.key === id).name, this.entries.books.length, day);
  }

  /** Command. Notes a first sighting (the region it was in and the day), plays the page sound and says what was added. */
  record(seen, key, name, total, day) {
    const g = this.g, b = g.player.body;
    seen.set(key, {region: g.atlas.regionOf(b.x, b.z).name, day});
    g.sound("guide_page", b.x, b.y + g.player.eyeHeight, b.z);
    g.say(`Field Guide: ${name} (${seen.size} of ${total})`);
  }
}

