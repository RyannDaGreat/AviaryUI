/**
 * What a player can ask the locator to guide them to (owner msg 313, R32: "being able to find where things are"). One list, searched with the same matcher as the Warp
 * dialog (warp/rank.js, with the words of warp/tags.js):
 *  - every Places row of the world (places.js: structures, landmarks, wonders, caves, dungeons, the atlas rows, ...), found by the nearest-instance finder each row has;
 *  - every land biome ("desert", "swamp", "forest"), found by walking the world's region map outward;
 *  - the home of each creature that lives in a few biomes only ("horse", "penguin": the biomes it is common in);
 *  - the regions you charted, your own markers, and your spawn point (known places, no search).
 * A target is `{id, label, group, blurb, icon, tags, kind: "place"|"biome"|"creature"|"region"|"marker"|"spawn", ...}`.
 */
import {BIOME, BIOMES} from "../biomes.js";
import {KINDS} from "../mobs.js";
import {placeKindsIn, oneRowPerPlace} from "../places.js";
import {HOME, worldIdOf} from "../universe/profiles.js";
import {UNIVERSE_SEED} from "../universe/seed.js";
import {seedToInt} from "../noise.js";
import {tagsOf} from "../warp/tags.js";
import {rankTargets} from "../warp/rank.js";
import {iconOf, BIOME_ICONS, CREATURE_ICONS, CREATURE_ICON, SPAWN_ICON, MARKER_ICON, REGION_ICON} from "./icons.js";

/** Pure function. Whether a terrain is the universe's world (the one with the atlas rows' fixed sites): the terrain keeps its seed as a number. @example inUniverse({seed: seedToInt(UNIVERSE_SEED)}) // true @example inUniverse({seed: 5}) // false */
export const inUniverse = gen => gen.seed === seedToInt(UNIVERSE_SEED);
/** The id of the spawn point target. */
export const SPAWN_ID = "spawn";
/** The group names of the targets that are not Places rows. */
export const GROUPS = {biome: "Biomes", creature: "Creatures", region: "Charted regions", marker: "My markers", spawn: "Return"};

/** Words a player types for a biome that its name does not hold ("desert", "swamp", "forest"). */
const BIOME_WORDS = {
  bay: "ocean sea water coast beach shore swim", flats: "grassland grass plains meadow field fields", woods: "forest woodland trees timber", needle: "pine forest conifer trees ridge",
  frost: "snow ice cold tundra arctic frozen winter", mesa: "badlands red rock canyon desert", dunes: "desert sand dune salt dry", bog: "swamp marsh wetland mire fen",
  hollow: "mushroom fungus purple", peaks: "mountain mountains rocky summit high cliffs", savanna: "grassland plains safari steppe", taiga: "snowy forest pine boreal cold",
  bloom: "flowers flower meadow pink", weald: "birch forest white trees", dell: "blossom orchard flowers pink", oasis: "desert water palm", sinkhole: "pit garden hole",
  crater: "bowl flowers ring", glade: "clearing forest green", moonspore: "glowing mushroom forest fen blue purple",
};
/** What a player calls each biome: the target is listed as "Desert: Salt Dunes", so the common word is the first word of its name and the search finds it first. Biomes with no common word keep their own name. */
const BIOME_COMMON = {bay: "Ocean", flats: "Plains", woods: "Forest", needle: "Pine forest", frost: "Snow", mesa: "Badlands", dunes: "Desert", bog: "Swamp", hollow: "Mushroom hollow", peaks: "Mountains", savanna: "Grassland", taiga: "Snowy forest", bloom: "Flowers", weald: "Birch forest", dell: "Blossoms"};
/** Words a player types for a creature that its game name does not hold. */
const CREATURE_WORDS = {waddler: "penguin bird", fluffback: "sheep fluffy", puddlehop: "frog hopper", boulderback: "turtle rock", sporeling: "mushroom", nightkite: "bat bird"};
/** A biome the creature lives in: its share of that biome's spawns is at least this part of its best share (so a creature common in two biomes and rare in a third has two homes). */
const HOME_SHARE = 0.5;
/** A creature that spawns in more than this part of the land biomes lives everywhere (zombies, fish): there is no home to point to. */
const EVERYWHERE = 0.5;

/** Pure function. Title case of a key. @example titleCase("glow_moth") // "Glow Moth" */
const titleCase = key => key.split("_").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");

/** Pure function. The land biome ids: the ones of `BIOME` (the Ages and the Yellow Rooms have biome rows of their own that are not this world's land). @example landBiomes().includes(BIOME.WOODS) // true */
export const landBiomes = () => Object.values(BIOME);

/**
 * Pure function. The biome targets, one per land biome.
 *
 * @returns {object[]}
 * @example biomeTargets().find(t => t.label === "Desert: Salt Dunes").id // "biome:dunes"
 * @example biomeTargets().find(t => t.id === "biome:dunes").tags.includes("desert") // true
 */
export function biomeTargets() {
  return landBiomes().map(id => {
    const b = BIOMES[id], target = {id: `biome:${b.key}`, label: BIOME_COMMON[b.key] ? `${BIOME_COMMON[b.key]}: ${b.name}` : b.name, group: GROUPS.biome, blurb: `The nearest ${b.name}.`, kind: "biome", biome: id, icon: BIOME_ICONS[b.key]};
    return {...target, tags: `${tagsOf(target)} ${BIOME_WORDS[b.key] ?? ""}`.trim()};
  });
}

/**
 * Pure function. For each creature that has a home: the land biomes it is common in. A creature's share in a biome is its spawn weight over all the weights of that biome (day, night and water
 * lists); a biome is a home when the share is at least HOME_SHARE of the creature's best share. A creature that spawns in more than EVERYWHERE of the land biomes at all has no home.
 *
 * @returns {Map<string, number[]>} creature key -> biome ids
 * @example creatureHomes().get("waddler").includes(BIOME.FROST) // true
 * @example creatureHomes().has("zombie") // false  (it spawns at night everywhere)
 */
export function creatureHomes() {
  const shares = new Map(), land = landBiomes();
  for (const id of land) {
    const b = BIOMES[id], weights = new Map(), add = list => { for (const [key, w] of list ?? []) weights.set(key, (weights.get(key) ?? 0) + w); };
    add(b.fauna); add(b.night); add(b.water);
    const total = [...weights.values()].reduce((a, w) => a + w, 0);
    for (const [key, w] of weights) { if (!shares.has(key)) shares.set(key, []); shares.get(key).push([id, w / total]); }
  }
  const homes = new Map();
  for (const [key, list] of shares) {
    const best = Math.max(...list.map(([, s]) => s)), where = list.filter(([, s]) => s >= HOME_SHARE * best).map(([id]) => id);
    if (list.length <= EVERYWHERE * land.length) homes.set(key, where); // it spawns in few biomes: those that hold much of it are its homes
  }
  return homes;
}

/**
 * Pure function. The creature targets: one per creature with a home, named as the game names it.
 *
 * @returns {object[]}
 * @example creatureTargets().find(t => t.id === "creature:waddler").label // "Waddler"
 * @example creatureTargets().find(t => t.id === "creature:waddler").blurb // "Where waddlers live: Frostbite Shelf, Gull Bay."
 */
export function creatureTargets() {
  return [...creatureHomes()].map(([key, biomes]) => {
    const name = KINDS[key]?.name ?? titleCase(key), where = biomes.map(id => BIOMES[id].name).sort().join(", ");
    const target = {id: `creature:${key}`, label: name, group: GROUPS.creature, blurb: `Where ${name.toLowerCase()}s live: ${where}.`, kind: "creature", biomes, icon: CREATURE_ICONS[key] ?? CREATURE_ICON};
    return {...target, tags: `${tagsOf(target)} animal animals home habitat ${key.replaceAll("_", " ")} ${CREATURE_WORDS[key] ?? ""}`};
  });
}

/**
 * Pure function. Targets of the places you know: the regions you charted, your markers and your spawn point.
 *
 * @param {{id: number, name: string, x: number, z: number}[]} charted - the Lantern Atlas entries
 * @param {{id: number, name: string, x: number, y: number, z: number}[]} markers
 * @param {number[]} spawn - [x, y, z]
 * @returns {object[]}
 * @example knownTargets([{id: 7, name: "Fern Holt", x: 10, z: 20}], [], [0, 64, 0]).map(t => t.id) // ["spawn", "region:7"]
 * @example knownTargets([], [{id: 1, name: "Marker 1", x: 5, y: 60, z: 9}], [0, 64, 0]).at(-1).kind // "marker"
 */
export function knownTargets(charted, markers, spawn) {
  const known = [{id: SPAWN_ID, label: "Spawn point", group: GROUPS.spawn, blurb: "Where you wake up.", kind: "spawn", x: spawn[0], y: spawn[1], z: spawn[2], icon: SPAWN_ICON, tags: "home bed start respawn base"}];
  for (const r of charted) known.push({id: `region:${r.id}`, label: r.name, group: GROUPS.region, blurb: "A region you charted.", kind: "region", x: r.x, z: r.z, icon: REGION_ICON, tags: "region charted lantern atlas shrine"});
  for (const m of markers) known.push({id: `marker:${m.id}`, label: m.name, group: GROUPS.marker, blurb: "A marker you dropped.", kind: "marker", x: m.x, y: m.y, z: m.z, icon: MARKER_ICON, tags: "marker flag waypoint pin mine my own custom"});
  return known;
}

/**
 * Query. Every target the locator can guide to in a world, the places first. The biomes and creature homes are the home world's (the Ages and the other worlds have their own,
 * and their places are Places rows already); the atlas rows (a fixed site each, in the world of UNIVERSE_SEED) are left out of other seeds' worlds, where nothing stands at their coordinates.
 *
 * @param {object} gen - the world's terrain (`game.world.terrain`) @param {{charted: object[], markers: object[], spawn: number[]}} known
 * @returns {object[]}
 */
export function locateTargets(gen, {charted, markers, spawn}) {
  const home = worldIdOf(gen) === HOME, universe = inUniverse(gen);
  const places = placeKindsIn(gen).filter(k => universe || !k.id.startsWith("atlas:")).map(k => ({...k, kind: "place", icon: iconOf(k)}));
  const extra = home ? [...biomeTargets(), ...creatureTargets()] : [];
  return [...oneRowPerPlace([...places, ...extra]), ...knownTargets(charted, markers, spawn)];
}

/** One picture tile of the Find dialog: its short name (one or two common words) and the target it goes to (an id of `locateTargets`). */
export const QUICK_PICKS = [
  {label: "Spawn", id: SPAWN_ID}, {label: "Village", id: "structure:village"}, {label: "City", id: "structure:city"}, {label: "Castle", id: "place:keep"},
  {label: "Vampires", id: "atlas:vampire_castle"}, {label: "Mine", id: "place:mine"}, {label: "Caves", id: "place:crystal_caves"}, {label: "Coaster", id: "coaster:ridge"},
  {label: "Arcade", id: "arcade:city"}, {label: "Library", id: "ages:library"}, {label: "Backrooms", id: "liminal:seam"}, {label: "Dungeon", id: "dungeon:crypt"},
  {label: "Dragon", id: "bestiary:dragon_crag"}, {label: "Dinosaurs", id: "dinosaurs:valley"}, {label: "Farm", id: "structure:farm"}, {label: "Shops", id: "shops:district"},
  {label: "Theme park", id: "themepark"}, {label: "Tower", id: "structure:tower"}, {label: "Forest", id: "biome:woods"}, {label: "Desert", id: "biome:dunes"},
  {label: "Snow", id: "biome:frost"}, {label: "Swamp", id: "biome:bog"}, {label: "Sea", id: "biome:bay"}, {label: "Mountains", id: "biome:peaks"},
];

/**
 * Pure function. The target a search text names, with the other matches behind it. The same ranking as Warp (warp/rank.js): a text that is exactly a name or an id wins, else the best match,
 * with a word-start, plural and typo forgiving matcher. A guide has to pick one (Warp lists choices; the locator guides to the best and says what else matched).
 *
 * @param {object[]} targets @param {string} text
 * @returns {{target: object, others: object[]}|null} null when nothing matches
 *
 * @example pickTarget([{id: "a", label: "Dock"}, {id: "b", label: "Dockyard"}], "dock").target.id // "a"
 * @example pickTarget([{id: "x:a", label: "Old tower"}, {id: "x:b", label: "Tall tower"}], "tower").others.length // 1
 * @example pickTarget([{id: "a", label: "Dock"}], "tower") // null
 * @example pickTarget([{id: "wild:oasis_town", label: "Desert Oasis Town"}, {id: "biome:dunes", kind: "biome", label: "Desert: Salt Dunes"}], "desert").target.id // "biome:dunes"
 */
export function pickTarget(targets, text) {
  const t = text.trim().toLowerCase(), exact = targets.filter(x => x.id.toLowerCase() === t || x.label.toLowerCase() === t);
  const found = rankTargets(targets, t), biomeNamed = found.filter(x => x.kind === "biome" && x.label.split(":")[0].toLowerCase() === t); // "desert" is the desert land, not the first place with Desert in its name
  const ranked = exact.length === 1 ? [exact[0], ...found.filter(x => x !== exact[0])] : biomeNamed.length ? [...biomeNamed, ...found.filter(x => !biomeNamed.includes(x))] : found;
  return ranked.length ? {target: ranked[0], others: ranked.slice(1)} : null;
}
