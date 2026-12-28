/**
 * Surface biomes: ids, names, map colours, music moods and which creatures live there.
 * A biome is the look and life of a region (see regions.js for how regions of very different sizes are laid out).
 */
import {AGES} from "./ages/catalog.js";
import {LIMINAL_BIOME, YELLOW_ROOMS} from "./liminal/catalog.js";
import {TARDIS_BIOME, TARDIS_AGE} from "./tardis/catalog.js";
import {LOWTIDE_BIOMES} from "./worlds/lowtide/age.js";
import {CINDER_BIOMES} from "./worlds/cinder/age.js";
import {FRONT_BIOMES} from "./front/age.js";
import {AMATERIA_BIOMES} from "./worlds/amateria/age.js";
import {SPACE_BIOMES} from "./space/worlds.js";

export const BIOME = {
  BAY: 0, FLATS: 1, WOODS: 2, NEEDLE: 3, FROST: 4, MESA: 5, DUNES: 6, BOG: 7, HOLLOW: 8, PEAKS: 9,
  SAVANNA: 10, TAIGA: 11, BLOOM: 12, WEALD: 13, DELL: 14, OASIS: 15, SINKHOLE: 16, CRATER: 17, GLADE: 18,
  MOONSPORE: 32, // biomes2: ids 32..39 (see changes2.md)
};

/**
 * @type {Array<{key: string, name: string, color: string, music: string, nouns: string[], fauna: Array<[string, number]>, night: Array<[string, number]>, water: Array<[string, number]>}>}
 * fauna: [creature, weight] for daytime spawns on land; night: extra night spawns; water: spawns in lakes and sea; nouns: words a region name may end with.
 */
export const BIOMES = [
  {key: "bay", name: "Gull Bay", color: "#3f76e4", music: "meadow", nouns: ["Bay", "Sound", "Shallows"],
    fauna: [["waddler", 1]], night: [["zombie", 3]], water: [["fish", 1]]},
  {key: "flats", name: "Clover Flats", color: "#78c050", music: "meadow", nouns: ["Flats", "Downs", "Fields", "Commons"],
    fauna: [["fluffback", 3], ["sheep", 3], ["horse", 1], ["gnome", 1], ["puddlehop", 1], ["butterfly", 3], ["dog", 1], ["cat", 2], ["deer", 1]], night: [["zombie", 6], ["firefly", 2]], water: [["fish", 1]]},
  {key: "woods", name: "Brindle Woods", color: "#3f8a3a", music: "forest", nouns: ["Woods", "Holt", "Timber", "Wood"],
    fauna: [["deer", 3], ["fluffback", 2], ["puddlehop", 2], ["dog", 1], ["cat", 1], ["butterfly", 1], ["finch", 2]], night: [["zombie", 6], ["firefly", 3]], water: [["fish", 1]]},
  {key: "needle", name: "Needle Ridge", color: "#2f6b46", music: "forest", nouns: ["Ridge", "Pines", "Rise"],
    fauna: [["deer", 2], ["goat", 1], ["boulderback", 1], ["gnome", 1], ["finch", 1]], night: [["zombie", 6]], water: [["fish", 1]]},
  {key: "frost", name: "Frostbite Shelf", color: "#e4f0f8", music: "snow", nouns: ["Shelf", "Waste", "Reach"],
    fauna: [["waddler", 5], ["fluffback", 1], ["goat", 1]], night: [["zombie", 6]], water: [["fish", 1]]},
  {key: "mesa", name: "Rust Mesa", color: "#c9703a", music: "desert", nouns: ["Mesa", "Buttes", "Bluffs"],
    fauna: [["goat", 3], ["boulderback", 2]], night: [["zombie", 5], ["nightkite", 2]], water: []},
  {key: "dunes", name: "Salt Dunes", color: "#e8d9a0", music: "desert", nouns: ["Dunes", "Salts", "Sands"],
    fauna: [["puddlehop", 1], ["goat", 1]], night: [["zombie", 6]], water: []},
  {key: "bog", name: "Glumbog", color: "#5a6a3a", music: "swamp", nouns: ["Bog", "Fen", "Mire"],
    fauna: [["puddlehop", 5], ["finch", 1]], night: [["zombie", 6], ["firefly", 5]], water: [["fish", 1]]},
  {key: "hollow", name: "Toadcap Hollow", color: "#8a5ac8", music: "fungus", nouns: ["Hollow", "Dell", "Cap"],
    fauna: [["sporeling", 4], ["puddlehop", 1]], night: [["zombie", 6], ["firefly", 2]], water: []},
  {key: "peaks", name: "Knuckle Peaks", color: "#aab0b8", music: "sky", nouns: ["Peaks", "Crags", "Heights"],
    fauna: [["goat", 4], ["boulderback", 2]], night: [["zombie", 5], ["nightkite", 2]], water: []},
  {key: "savanna", name: "Tawny Plains", color: "#c8b050", music: "meadow", nouns: ["Plains", "Veldt", "Steppe", "Range"],
    fauna: [["horse", 4], ["deer", 2], ["sheep", 1], ["fluffback", 1], ["finch", 2]], night: [["zombie", 6]], water: [["fish", 1]]},
  {key: "taiga", name: "Hushpine Taiga", color: "#2a5a3c", music: "forest", nouns: ["Taiga", "Pinewood", "Hush"],
    fauna: [["deer", 3], ["dog", 2], ["goat", 1], ["finch", 1]], night: [["zombie", 6]], water: [["fish", 1]]},
  {key: "bloom", name: "Bloom Meadow", color: "#e0a0d0", music: "meadow", nouns: ["Meadow", "Blooms", "Leas"],
    fauna: [["butterfly", 6], ["sheep", 2], ["fluffback", 1], ["puddlehop", 1], ["cat", 2]], night: [["zombie", 6], ["firefly", 3]], water: [["fish", 1]]},
  {key: "weald", name: "Whitebark Weald", color: "#9cb88a", music: "forest", nouns: ["Weald", "Grove", "Birchwood"],
    fauna: [["deer", 3], ["finch", 3], ["dog", 1], ["cat", 1], ["butterfly", 1]], night: [["zombie", 6], ["firefly", 3]], water: [["fish", 1]]},
  {key: "dell", name: "Blossom Dell", color: "#f0a6c8", music: "meadow", nouns: ["Dell", "Orchard", "Blossom"],
    fauna: [["butterfly", 4], ["deer", 2], ["cat", 2], ["finch", 3]], night: [["zombie", 6], ["firefly", 4]], water: [["fish", 1]]},
  {key: "oasis", name: "Oasis", color: "#3fb0a0", music: "desert", nouns: ["Oasis", "Springs", "Wells"],
    fauna: [["horse", 2], ["puddlehop", 2], ["finch", 3], ["butterfly", 1]], night: [["zombie", 3], ["firefly", 2]], water: [["fish", 1]]},
  {key: "sinkhole", name: "Sinkhole Garden", color: "#4a9a68", music: "swamp", nouns: ["Sink", "Pit", "Garden"],
    fauna: [["puddlehop", 3], ["butterfly", 2], ["finch", 1]], night: [["zombie", 6], ["firefly", 3]], water: [["fish", 1]]},
  {key: "crater", name: "Flower Crater", color: "#f0c050", music: "meadow", nouns: ["Crater", "Bowl", "Ring"],
    fauna: [["butterfly", 5], ["sheep", 1], ["goat", 1]], night: [["zombie", 6], ["firefly", 2]], water: []},
  {key: "glade", name: "Glade", color: "#8ad06a", music: "forest", nouns: ["Glade", "Clearing", "Green"],
    fauna: [["deer", 4], ["butterfly", 3], ["fluffback", 1], ["dog", 1], ["cat", 1]], night: [["zombie", 6], ["firefly", 6]], water: [["fish", 1]]},
];

/** The glowing mushroom biome (biomes2). Blue-violet ground, giant glowing mushrooms; creatures of biomes2/enemies. */
BIOMES[BIOME.MOONSPORE] = {key: "moonspore", name: "Moonspore Fen", color: "#5a5ae0", music: "fungus", nouns: ["Fen", "Glow", "Spores", "Hollows"],
  fauna: [["glowsnail", 4], ["puffcap", 3], ["glowmoth", 2]], night: [["zombie", 1], ["mycelid", 3], ["sporedrifter", 2], ["glowmoth", 3], ["firefly", 2]], water: [["fish", 1]]};

/**
 * The Ages (ages/catalog.js) each own one biome row at id AGE_BIOME_BASE + index. The array is indexed by id, so the ids between the
 * land biomes and these stay empty (every use is a lookup by id, never a loop). Ids 32..63 stay free for the other biome agents.
 */
export const AGE_BIOME_BASE = 64;
AGES.forEach((a, i) => { BIOMES[AGE_BIOME_BASE + i] = {key: `age_${a.id}`, name: a.name, color: a.cover, music: a.music, nouns: [a.name], fauna: a.fauna, night: [], water: []}; });
/** The Yellow Rooms (liminal/): no creatures, no music of its own (its sound is the hum, liminal/runtime.js). */
BIOMES[LIMINAL_BIOME] = {key: "yellowrooms", name: YELLOW_ROOMS.name, color: YELLOW_ROOMS.cover, music: null, nouns: [YELLOW_ROOMS.name], fauna: [], night: [], water: []};
/** The inside of the Tardis (tardis/): no creatures of its own, no music. */
BIOMES[TARDIS_BIOME] = {key: "tardis", name: TARDIS_AGE.name, color: TARDIS_AGE.cover, music: null, nouns: [TARDIS_AGE.name], fauna: [], night: [], water: []};
/** Low Tide (worlds/lowtide/age.js) owns ids 240..248; each borrows the look of a land biome and brings its own music and few creatures. */
for (const r of LOWTIDE_BIOMES) BIOMES[r.id] = {...BIOMES.find(b => b?.key === r.like), key: r.key, name: r.name, color: r.color, music: r.music, nouns: [r.name], fauna: r.fauna, night: [], water: r.water};
/** The Cinderlands (worlds/cinder/age.js) owns ids 150..156: the same shape as Low Tide's rows; an id that is taken is a mistake, so it throws. */
for (const r of [...CINDER_BIOMES, ...FRONT_BIOMES, ...AMATERIA_BIOMES]) { // FRONT_BIOMES: the Front owns ids 160..165 (front/age.js); AMATERIA_BIOMES: id 190 (worlds/amateria/age.js)
  if (BIOMES[r.id]) throw new Error(`biomes.js: biome id ${r.id} (${r.key}) is already ${BIOMES[r.id].key}`);
  BIOMES[r.id] = {...BIOMES.find(b => b?.key === r.like), key: r.key, name: r.name, color: r.color, music: r.music, nouns: [r.name], fauna: r.fauna, night: [], water: r.water};
}
/** The faces of the cube worlds (space/worlds.js) own ids from SPACE_BIOME_BASE (96) up; each borrows music and creatures from a land biome (none where there is no air). */
for (const r of SPACE_BIOMES) { const like = BIOMES.find(b => b?.key === r.like); BIOMES[r.id] = {...like, key: r.key, name: r.name, color: r.color, nouns: [r.name], ...(r.airless ? {fauna: [], night: [], water: []} : {})}; }

/** Pure function. Whether a biome id is a micro region (tiny, hand-shaped: glade, sinkhole, oasis, crater). @example isMicro(BIOME.GLADE) // true */
export const isMicro = id => id === BIOME.OASIS || id === BIOME.SINKHOLE || id === BIOME.CRATER || id === BIOME.GLADE;
