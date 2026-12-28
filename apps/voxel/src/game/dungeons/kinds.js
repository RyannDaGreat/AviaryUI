/**
 * The six dungeon kinds (agents/plans/dungeons.md section 3): where each stands, how dangerous it is, its palette (PALETTE DISCIPLINE: a
 * kind's blocks are painted only from its own colours), its light tint, its traps by level and its relics. Plain data, no imports, so the
 * block registry, the tile painters, the generator and the runtime all read the same table.
 *
 * Inspiration, synthesis: buried temples of adventure serials in general. Every name, glyph, relic and story here is our own.
 */

/** Biome ids the kinds stand in (copied from biomes.js BIOME so this table imports nothing; tests/dungeons.mjs checks they match). */
export const B = {BAY: 0, FLATS: 1, WOODS: 2, NEEDLE: 3, FROST: 4, MESA: 5, DUNES: 6, BOG: 7, HOLLOW: 8, PEAKS: 9, SAVANNA: 10, TAIGA: 11, WEALD: 13, OASIS: 15, SINKHOLE: 16, CRATER: 17, GLADE: 18};

/**
 * A kind: {id, name, short (block key prefix), biomes, minGround (lowest entrance ground, or 0), danger (level 1), levels, traps (the new
 * trap of each level, teach then test), setPiece, tint ([r, g, b] block light colour inside), deepTint, ambience (sound name), pal (colours),
 * relics ([key, name, story])}.
 * Palette roles: stone (walls), brick (second wall), dark (shadow and mortar), floor, accent (inlay), metal (trim and hardware), glow (lamps),
 * green (plants on the walls, or null).
 */
const CORE_KINDS = [
  {
    id: "vine", name: "Vine Temple", short: "vine", biomes: [B.WOODS, B.BOG, B.WEALD, B.GLADE, B.SINKHOLE], minGround: 0, danger: 2, levels: [2, 3],
    traps: ["darts", "crumble", "boulder"], setPiece: "chasm", tint: [1.0, 0.86, 0.52], deepTint: [0.62, 0.78, 0.42], ambience: "dg_amb_vine",
    pal: {stone: [94, 106, 85], brick: [80, 96, 74], dark: [44, 52, 42], floor: [112, 116, 96], accent: [47, 102, 80], metal: [214, 167, 58], glow: [190, 236, 140], green: [86, 140, 58]},
    relics: [
      ["relic_jade_mask", "Jade Mask", "A green stone mask with gold eyes. Nobody could wear it."],
      ["relic_sun_idol", "Sun Idol", "A small gold figure holding a sun disc. Heavier than it looks."],
      ["relic_feather_knife", "Feather Knife", "A black glass blade in a handle of faded green feathers."],
      ["relic_seed_rattle", "Seed Rattle", "A clay gourd full of seeds. Shake it and the temple listens."],
    ],
  },
  {
    id: "sand", name: "Sand Tomb", short: "sand", biomes: [B.DUNES, B.MESA, B.OASIS], minGround: 0, danger: 2, levels: [2, 3],
    traps: ["crumble", "blade", "darts"], setPiece: "hourglass", tint: [1.0, 0.74, 0.44], deepTint: [0.9, 0.56, 0.3], ambience: "dg_amb_sand",
    pal: {stone: [214, 182, 121], brick: [196, 160, 100], dark: [120, 88, 52], floor: [204, 176, 124], accent: [45, 79, 156], metal: [222, 176, 70], glow: [255, 196, 110], green: null},
    relics: [
      ["relic_beetle_seal", "Blue Beetle Seal", "A blue stone beetle with a seal carved in its belly."],
      ["relic_sun_pendant", "Sun Disc Pendant", "A gold disc on beaded chain. It throws a square of sunlight."],
      ["relic_pen_case", "Reed Pen Case", "A painted wooden case with reed pens and dry cakes of ink."],
      ["relic_burial_mask", "Gold Burial Mask", "A calm gold face with blue bands. It watches a tomb ceiling."],
    ],
  },
  {
    id: "crypt", name: "Drowned Crypt", short: "crypt", biomes: [B.BOG, B.BAY], minGround: 0, danger: 3, levels: [2, 3],
    traps: ["spikes", "crumble", "darts"], setPiece: "flood", tint: [0.58, 0.9, 0.86], deepTint: [0.36, 0.66, 0.7], ambience: "dg_amb_crypt",
    pal: {stone: [60, 69, 81], brick: [70, 80, 90], dark: [30, 34, 42], floor: [82, 88, 96], accent: [79, 155, 135], metal: [79, 155, 135], glow: [150, 240, 220], green: [64, 104, 84]},
    relics: [
      ["relic_drowned_bell", "Drowned Bell", "A small green bell. Under water it sounds far away."],
      ["relic_verdigris_crown", "Verdigris Crown", "A thin green crown with eight points, too small for adults."],
      ["relic_bone_flute", "Bone Flute", "A five-hole flute of long bone. It plays one low note well."],
      ["relic_mourning_locket", "Mourning Locket", "A locket shaped like a closed door. Inside: a curl of hair."],
    ],
  },
  {
    id: "anvil", name: "Anvil Vault", short: "anvil", biomes: [B.PEAKS, B.NEEDLE, B.TAIGA], minGround: 64, danger: 4, levels: [3, 3],
    traps: ["grinder", "darts", "spikes"], setPiece: "levers", tint: [1.0, 0.62, 0.34], deepTint: [1.0, 0.5, 0.24], ambience: "dg_amb_anvil",
    pal: {stone: [75, 76, 84], brick: [64, 66, 74], dark: [34, 34, 40], floor: [92, 90, 94], accent: [180, 123, 59], metal: [180, 123, 59], glow: [255, 160, 70], green: null},
    relics: [
      ["relic_gear_crown", "Gear Crown", "A crown of one bronze gear, teeth up. The teeth still turn."],
      ["relic_anvil_charm", "Anvil Charm", "A thumb-sized anvil on a wire loop, carried by smiths."],
      ["relic_forge_lens", "Forge Lens", "A smoked glass disc in a bronze ring, for looking into fire."],
      ["relic_tally_stone", "Tally Stone", "A grey stone scratched with rows of nine. The last is unfinished."],
    ],
  },
  {
    id: "wind", name: "Wind Temple", short: "wind", biomes: [B.PEAKS, B.NEEDLE], minGround: 82, danger: 4, levels: [3, 3],
    traps: ["crumble", "vent", "blade"], setPiece: "updraft", tint: [0.86, 0.94, 1.0], deepTint: [0.74, 0.84, 1.0], ambience: "dg_amb_wind",
    pal: {stone: [230, 227, 218], brick: [214, 211, 204], dark: [150, 152, 160], floor: [222, 220, 214], accent: [125, 179, 223], metal: [226, 186, 84], glow: [236, 246, 255], green: null},
    relics: [
      ["relic_wind_chime", "Wind Chime", "Five marble bars on silk cords. They ring even in still air."],
      ["relic_sky_prism", "Sky Glass Prism", "A clear prism a hand long. Light through it turns sky blue."],
      ["relic_feather_crown", "Feather Crown", "A gold band set with white stone feathers, all leaning one way."],
      ["relic_star_tablet", "Star Map Tablet", "A scored marble tile. Its stars are where they will be."],
    ],
  },
  {
    id: "frost", name: "Frost Catacomb", short: "frost", biomes: [B.FROST, B.TAIGA], minGround: 0, danger: 3, levels: [2, 3],
    traps: ["icicle", "slide", "darts"], setPiece: "icefall", tint: [0.66, 0.82, 1.0], deepTint: [0.5, 0.66, 0.94], ambience: "dg_amb_frost",
    pal: {stone: [169, 209, 233], brick: [150, 190, 220], dark: [52, 62, 80], floor: [196, 222, 238], accent: [236, 232, 214], metal: [200, 214, 230], glow: [180, 220, 255], green: null},
    relics: [
      ["relic_frost_crown", "Frost Crown", "A crown of clear ice that never melts. Frost regrows overnight."],
      ["relic_ice_dagger", "Ice Dagger", "A blue ice dagger with a bone hilt. Cold even in fire."],
      ["relic_snow_owl", "Snow Owl Figure", "A white stone owl, its head turned to watch your trail."],
      ["relic_aurora_shard", "Aurora Shard", "A glass sliver with green and violet light moving inside."],
    ],
  },
];

/**
 * The kinds added with the bosses (owner msg 290): mine, fortress and sewer. They are registered apart from the first six, at the very end of
 * blocks.js and items.js (blockdefs.js registerDelveBlocks, items.js registerDelveItems), so no older id moves.
 * They reuse the trap rooms of the first six: a kind lists traps whose teach, test and mix rooms exist (rooms/index.js kindIsBuilt says so).
 * Where: only in biomes the first six leave empty, so no dungeon of an old world changes kind: the mine in hollows, savanna and craters, the fortress on high plains (flats above ground 50), the sewer on low plains.
 */
const LATE_KINDS = [
  {
    id: "mine", name: "Lost Mine", short: "mine", biomes: [B.HOLLOW, B.SAVANNA, B.CRATER], minGround: 0, danger: 3, levels: [2, 3],
    traps: ["darts", "crumble", "blade"], setPiece: "chasm", tint: [1.0, 0.76, 0.46], deepTint: [0.9, 0.6, 0.34], ambience: "dg_amb_mine",
    pal: {stone: [104, 96, 88], brick: [128, 100, 70], dark: [38, 32, 28], floor: [92, 84, 74], accent: [200, 140, 64], metal: [196, 128, 70], glow: [255, 190, 90], green: null},
    relics: [
      ["relic_miner_lamp", "Miner's Lamp", "A brass lamp with a cracked glass. It still smells of oil."],
      ["relic_ore_heart", "Heart of Ore", "A fist of grey rock with a thread of gold through it."],
    ],
  },
  {
    id: "fort", name: "Ruined Bastion", short: "fort", biomes: [B.FLATS], minGround: 50, danger: 3, levels: [2, 3],
    traps: ["darts", "grinder", "spikes"], setPiece: "levers", tint: [1.0, 0.82, 0.62], deepTint: [0.85, 0.7, 0.56], ambience: "dg_amb_fort",
    pal: {stone: [122, 118, 112], brick: [104, 100, 96], dark: [44, 42, 44], floor: [112, 108, 100], accent: [150, 40, 48], metal: [190, 160, 90], glow: [255, 170, 80], green: null},
    relics: [
      ["relic_signal_horn", "Signal Horn", "A bronze horn. One blast was meant to be heard for miles."],
      ["relic_banner_ring", "Banner Ring", "A gold flagpole ring, bent by old wind."],
    ],
  },
  {
    id: "sewer", name: "Old Sewer", short: "sewer", biomes: [B.FLATS], minGround: 0, danger: 2, levels: [2, 3],
    traps: ["crumble", "spikes", "blade"], setPiece: "flood", tint: [0.7, 0.9, 0.6], deepTint: [0.5, 0.72, 0.5], ambience: "dg_amb_sewer",
    pal: {stone: [86, 94, 82], brick: [98, 104, 90], dark: [30, 38, 30], floor: [76, 84, 72], accent: [150, 170, 60], metal: [170, 140, 70], glow: [190, 240, 120], green: [70, 120, 60]},
    relics: [
      ["relic_brass_valve", "Brass Valve", "A heavy valve wheel with letters nobody uses now."],
      ["relic_grate_key", "Grate Key", "An iron key as long as a forearm. Its grate is gone."],
    ],
  },
];

/** Every kind, the first six first. */
export const KINDS = [...CORE_KINDS, ...LATE_KINDS];
export {CORE_KINDS, LATE_KINDS};

/** The kinds by id. */
export const KIND_BY_ID = Object.fromEntries(KINDS.map(k => [k.id, k]));

/**
 * Pure function. A kind by id; throws for an unknown one.
 *
 * @param {string} id
 * @returns {object}
 * @example kindById("vine").name // "Vine Temple"
 */
export function kindById(id) {
  const k = KIND_BY_ID[id];
  if (!k) throw new Error(`dungeons: no kind "${id}"`);
  return k;
}

/** Every relic [key, name, story, kindId], in kind order. */
export const RELICS = KINDS.flatMap(k => k.relics.map(([key, name, story]) => [key, name, story, k.id]));
/** The relics of the first six kinds and of the later three (registered apart, items.js). */
export const CORE_RELICS = RELICS.filter(r => CORE_KINDS.some(k => k.id === r[3])), LATE_RELICS = RELICS.filter(r => LATE_KINDS.some(k => k.id === r[3]));

/**
 * Danger rating words, 0 to 5. The same scale and words as the region ratings (bestiary/zones.js DANGER, agents/plans/bestiary.md), so a
 * dungeon level and a region read alike. Kept here as words only so the dungeon code does not depend on the bestiary runtime.
 */
export const DANGER_WORDS = ["Safe", "Calm", "Wild", "Rough", "Perilous", "Deadly"];

/**
 * Pure function. The danger of a level of a dungeon kind: the kind's base for level 0, one more per level below, at most 5 (the top of the scale).
 *
 * @param {object} kind - a KINDS row
 * @param {number} level - 0 for the first level
 * @returns {number} 1..5
 * @example levelDanger(kindById("vine"), 0) // 2
 * @example levelDanger(kindById("anvil"), 2) // 5
 */
export const levelDanger = (kind, level) => Math.min(DANGER_WORDS.length - 1, kind.danger + level);
