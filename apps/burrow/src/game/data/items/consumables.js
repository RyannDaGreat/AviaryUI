/**
 * Consumables: potions, food, crystals, buckets, boss and event summons, treasure bags.
 * Fields beyond SCHEMA.md: buckets carry `use: "bucket"` and `liquid` (null when empty); event items use `use: "event"` with `event`;
 * a summon that is thrown into a liquid carries `via: "lava"`; `amount` on hearts and stars is the stat gain.
 */
import {make} from "./kit.js";

const BOTTLE = {bottle: 1};
const BREW_SECONDS = 480; // standard buff potion length (8 minutes)
const LONG_BREW_SECONDS = 600;

/** Healing and mana potion rows: [key, name, tier, palette, desc, stats, ingredients]. All share the potion sickness cooldown. */
const restore = [
  ["lesser_heal", "Dewdrop Tonic", 1, "gel", "A sip of sweet recovery", {heal: 60, cooldown: 45}, {sunpetal: 2, dew_gel: 1}],
  ["heal_potion", "Sunpetal Draught", 2, "sun", "Warm and golden", {heal: 110, cooldown: 50}, {sunpetal: 3, gloomshade: 1}],
  ["greater_heal", "Heartbloom Elixir", 4, "blood", "Closes wounds before you feel them", {heal: 180, cooldown: 55}, {sunpetal: 3, royal_jelly: 1, ruby_gem: 1}],
  ["super_heal", "Phoenix Tonic", 7, "fire", "Take it hot", {heal: 300, cooldown: 60}, {sunpetal: 4, emberbud: 2, wraith_wisp: 1}],
  ["lesser_mana", "Moonbloom Drip", 1, "frost", "A few drops of blue", {mana: 40}, {moonbloom: 2}],
  ["mana_potion", "Starwater", 2, "comet", "Tastes of cold light", {mana: 80}, {moonbloom: 3, sprite_dust: 1}],
  ["greater_mana", "Nebula Draught", 4, "night", "A swirl in the glass", {mana: 130}, {moonbloom: 3, glowcap: 2, sapphire_gem: 1}],
  ["super_mana", "Void Nectar", 6, "void", "Do not look into it", {mana: 200}, {moonbloom: 4, sprite_dust: 3, witch_veil: 1}],
].map(([key, name, tier, m, desc, stats, ing]) => make("potion", key, name, tier, desc, {m, ...stats}, ["alchemy", {...BOTTLE, ...ing}, 2]));

/** Buff potion rows: [key, name, tier, palette, desc, buff, seconds, ingredients]. */
const brews = [
  ["regen_potion", "Mossmend Brew", 1, "leaf", "You knit slowly while you walk", "regeneration", BREW_SECONDS, {sunpetal: 2, bogcap: 1}],
  ["swift_potion", "Hare's Leap", 1, "gel", "Feet that forget to stop", "swiftness", BREW_SECONDS, {moonbloom: 1, puff_down: 2}],
  ["ironskin_potion", "Ironskin Brew", 1, "ferrite", "Tastes like a nail", "ironskin", BREW_SECONDS, {ferrite_ore: 2, sunpetal: 1}],
  ["mining_potion", "Digger's Draught", 1, "stone", "Hands that do not tire", "mining", BREW_SECONDS, {glow_dust: 2, coal: 1}],
  ["spelunker_potion", "Gleaming Brew", 1, "gold", "Ore glints through stone", "spelunker", BREW_SECONDS, {topaz_gem: 1, moonbloom: 1}],
  ["night_vision_potion", "Owl's Eye", 1, "glow", "The dark turns grey and clear", "night_vision", BREW_SECONDS, {gnat_lantern: 2, moonbloom: 1}],
  ["archery_potion", "Quiver Brew", 1, "sun", "Arrows fly truer and harder", "archery", BREW_SECONDS, {finch_feather: 1, sunpetal: 1}],
  ["magic_power_potion", "Arcane Draught", 1, "gloom", "Spells hit harder", "magic_power", BREW_SECONDS, {moonbloom: 2, amethyst_gem: 1}],
  ["battle_potion", "Warcry Brew", 1, "blood", "Louder fights, richer fights", "battle", BREW_SECONDS, {thistle_burr: 2, bogcap: 1}],
  ["featherfall_potion", "Featherfall Drops", 1, "frost", "Gravity loses interest", "featherfall", LONG_BREW_SECONDS, {finch_feather: 2, puff_down: 1}],
  ["gills_potion", "Gillwater", 1, "comet", "Breathe in the deep end", "gills", BREW_SECONDS, {seashell: 2, bogcap: 1}],
  ["heartreach_potion", "Heartreach Tonic", 1, "blood", "Pickups hurry toward you", "heartreach", BREW_SECONDS, {sunpetal: 1, glow_dust: 2}],
  ["lifeforce_potion", "Lifeforce Brew", 2, "blood", "More of you to go around", "lifeforce", LONG_BREW_SECONDS, {sunpetal: 3, gloomshade: 1, ruby_gem: 1}],
  ["shine_potion", "Shine Drops", 1, "glow", "You light up the tunnel", "shine", LONG_BREW_SECONDS, {glowcap: 2, glow_dust: 1}],
  ["hunter_potion", "Hunter's Brew", 2, "gold", "Every monster glows", "hunter", LONG_BREW_SECONDS, {gloomshade: 1, gnat_lantern: 2}],
  ["endurance_potion", "Stoneblood Tonic", 2, "stone", "Blows land softer", "endurance", BREW_SECONDS, {cairn_core: 1, sunpetal: 2}],
  ["thornskin_potion", "Thornskin Brew", 1, "moss", "Prickly all over", "thornskin", BREW_SECONDS, {thistle_burr: 4, bogcap: 1}],
  ["clarity_potion", "Clarity Drops", 2, "frost", "Mana comes back quicker", "clarity", BREW_SECONDS, {moonbloom: 2, sprite_dust: 1}],
  ["builder_potion", "Builder's Tea", 1, "hazel", "Arms feel two tiles longer", "builder", LONG_BREW_SECONDS, {sunpetal: 2, acorn: 2}],
  ["leaping_potion", "Leaping Drops", 1, "leaf", "Jump higher than you should", "leaping", BREW_SECONDS, {puff_down: 2, dew_gel: 2}],
  ["frostward_potion", "Frostward Brew", 1, "frost", "A mug of warmth in a bottle", "frostward", LONG_BREW_SECONDS, {frostbell: 2, sunpetal: 1}],
  ["purity_potion", "Purity Draught", 2, "glow", "Poison, fire and bleeding all rinse off", "purity", BREW_SECONDS, {bog_slime: 2, sunpetal: 2, spore_dust: 1}],
  ["lavaproof_potion", "Cinderskin Potion", 3, "fire", "Lava becomes a hot bath", "lavaproof", 300, {emberbud: 2, basalt: 2}],
  ["rage_potion", "Rage Brew", 3, "blood", "Hit where it hurts", "rage", 300, {emberbud: 1, howler_fang: 1}],
  ["tidewalk_potion", "Tidewalker Brew", 3, "comet", "Stand on the water, if you dare", "tidewalk", 300, {seashell: 3, frostbell: 1, storm_scale: 1}],
  ["skyfuel_potion", "Skyfuel Brew", 3, "frost", "Wings last a little longer", "skyfuel", BREW_SECONDS, {gale_essence: 2, finch_feather: 2}],
  ["wrath_potion", "Wrath Draught", 4, "fire", "Everything hurts a bit more", "wrath", 300, {royal_jelly: 1, emberbud: 2}],
].map(([key, name, tier, m, desc, buff, duration, ing]) => make("potion", key, name, tier, desc, {m, buff, duration}, ["alchemy", {...BOTTLE, ...ing}]));

/** Food rows: [key, name, tier, desc, buff, seconds, heal, ingredients, station]. */
const food = [
  ["roast_acorns", "Roast Acorns", 0, "Crunchy, a bit smoky", "well_fed", 300, 10, {acorn: 4}],
  ["sunpetal_tea", "Sunpetal Tea", 0, "Hot, sweet, golden", "well_fed", 420, 20, {sunpetal: 2, bottle: 1}],
  ["roast_haunch", "Roast Haunch", 0, "Crispy edges", "well_fed", 600, 30, {hare_haunch: 1, torch: 1}],
  ["shell_chowder", "Shell Chowder", 1, "Thick and briny", "well_fed", 600, 30, {seashell: 3, sunpetal: 1, clay: 1}],
  ["bogcap_skewers", "Bogcap Skewers", 1, "Smoky and strange", "well_fed", 600, 30, {bogcap: 3, "tag:wood": 1}],
  ["glowcap_soup", "Glowcap Soup", 1, "Glows a little as it goes down", "well_fed", 600, 40, {glowcap: 3, clay: 1}],
  ["ray_steak", "Stormray Steak", 1, "Sizzles on its own", "well_fed", 720, 40, {ray_fillet: 1, torch: 1}],
  ["frostbell_sorbet", "Frostbell Sorbet", 1, "Brain freeze included", "well_fed", 600, 30, {frostbell: 2, snow: 4}],
  ["moonbloom_cake", "Moonbloom Cake", 2, "Pale, soft, faintly sparkling", "plenty_satisfied", 900, 60, {moonbloom: 4, sunpetal: 4, puff_down: 2}],
  ["ember_stew", "Ember Stew", 3, "Spicy enough to be a warning", "plenty_satisfied", 900, 80, {emberbud: 3, hare_haunch: 2, clay: 1}],
  ["honeyed_loaf", "Honeyed Loaf", 4, "Sweet enough to sting", "plenty_satisfied", 900, 100, {royal_jelly: 1, sunpetal: 4, acorn: 4}],
  ["hearty_feast", "Hearty Feast", 5, "Enough for a whole crew", "plenty_satisfied", 1200, 150, {hare_haunch: 4, sunpetal: 4, royal_jelly: 2, clay: 1}],
].map(([key, name, tier, desc, buff, duration, heal, ing]) =>
  make("food", key, name, tier, desc, {c: ["#c8844a", "#7a4a22", "#e8b078"], buff, duration, heal}, ["workbench", ing]));

/** Crystals, seeds and buckets. Buckets filled with a liquid are made by using an empty bucket on it (no recipe). */
const misc = [
  make("consumable", "acorn", "Acorn", 0, "Plant it and wait", {c: ["#b0793c", "#6a4222", "#d89a58"], art: "orb", use: "seed", plant: "sapling"}),
  make("consumable", "heart_crystal", "Heart Crystal", 1, "Use it for 20 more health", {c: ["#e8424a", "#a82028", "#ff9aa0"], art: "heart", use: "heart", amount: 20, rare: 1, stack: 99}),
  make("consumable", "star_crystal", "Star Crystal", 1, "Use it for 20 more mana", {c: ["#5ab0ff", "#2a6ab8", "#b0dcff"], art: "star", use: "star", amount: 20, rare: 1, stack: 99}),
  make("consumable", "recall_potion", "Recall Potion", 1, "Takes you back to your bed", {c: ["#d8f0ff", "#5a8aa8", "#ffffff"], art: "potion", use: "recall", stack: 30}, ["alchemy", {...BOTTLE, sunpetal: 1, moonbloom: 1, gale_essence: 1}]),
  make("consumable", "empty_bucket", "Empty Bucket", 1, "Scoop up a liquid", {c: ["#b9b2a6", "#8a8378", "#d8d2c8"], art: "lump", use: "bucket", liquid: null}, ["anvil", {ferrite_bar: 3}]),
  make("consumable", "water_bucket", "Water Bucket", 1, "Pour it where you need it", {c: ["#4a8cf0", "#2a5ab8", "#a0c8ff"], art: "lump", use: "bucket", liquid: "water"}),
  make("consumable", "lava_bucket", "Lava Bucket", 1, "Do not trip", {c: ["#ff7a3a", "#a8402a", "#ffd070"], art: "lump", use: "bucket", liquid: "lava"}),
  make("consumable", "sunsap_bucket", "Sunsap Bucket", 1, "Slow and heavy and golden", {c: ["#f2c04a", "#b8861a", "#ffe890"], art: "lump", use: "bucket", liquid: "sunsap"}),
];

/** Boss summon row: [key, name, tier, palette, desc, boss, area, time, via, station, ingredients]. */
const summons = [
  ["lantern_lure", "Lantern Lure", 1, "gold", "Hang it out at night and something will come", "vigil", "surface", "night", null, "workbench", {moth_dust: 8, ferrite_bar: 3, torch: 5}],
  ["rumbling_lure", "Rumbling Lure", 2, "chitin", "Hums until the ground answers", "tunnelmaw", "underground", "any", null, "anvil", {gloomite_bar: 4, lurk_hide: 5, vigil_lens: 2}],
  ["royal_jelly_lure", "Royal Jelly Lure", 3, "hive", "The queen can smell it from her chamber", "amberwing", "amberhive", "any", null, "anvil", {larva_silk: 6, drone_wing: 4, cometite_bar: 3, hivecomb: 10}],
  ["frostheart_idol", "Frostheart Idol", 4, "rime", "A small cold heart. Place it on the snow", "rimeheart", "frost", "any", null, "anvil", {hivesteel_bar: 6, rime_shard: 8, frostbell: 6}],
  ["cogwork_beacon", "Cogwork Signal", 5, "cog", "A clockwork call that wakes the foreman", "gearwright", null, "night", null, "anvil", {rimesteel_bar: 8, frost_core: 2, scrap_gear: 10}],
  ["warden_brand", "Warden's Brand", 6, "ember", "Throw it into the lava and wait", "pyrrhos", "cinderdeep", "any", "lava", "cogwright", {cogmetal_bar: 8, cinder_horn: 5, emberbud: 4}],
  ["sovereign_idol", "Sovereign Idol", 7, "void", "Set it on the altar and step back", "sovereign", "vault_altar", "any", null, "ember_forge", {emberite_bar: 10, warden_ember: 3, wraith_wisp: 6}],
].map(([key, name, tier, m, desc, boss, area, time, via, station, ing]) =>
  make("consumable", key, name, tier, desc, {m, art: "idol", use: "summon_boss", boss, area, time, ...(via ? {via} : {}), rare: 1}, [station, ing]));

/** Event triggers: Gremlin Raid and Gloam Moon. */
const events = [
  make("consumable", "gremlin_banner", "Gremlin Banner", 3, "Wave it and the gremlins march", {c: ["#a0a090", "#5a5a50", "#d0d0c0"], art: "scroll", use: "event", event: "gremlin_raid", rare: 1}, ["workbench", {cloth: 6, ferrite_bar: 4, torch: 2}]),
  make("consumable", "gloam_charm", "Gloam Charm", 3, "Turns the next night violet", {c: ["#9a70e0", "#5a3a98", "#d0b0ff"], art: "charm", use: "event", event: "gloam_moon", rare: 1}, ["alchemy", {moonbloom: 6, glow_dust: 6, cometite_bar: 2}]),
];

/** Treasure bags: one per boss, opened with a right click. Tier is the tier the boss opens. */
const BAGS = [["vigil", "Vigil", 2], ["tunnelmaw", "Tunnelmaw", 3], ["amberwing", "Amberwing", 4], ["rimeheart", "Rimeheart", 5], ["gearwright", "Gearwright", 6], ["pyrrhos", "Pyrrhos", 7], ["sovereign", "Sovereign", 8]];
const bags = BAGS.map(([boss, name, tier]) =>
  make("bag", `bag_${boss}`, `${name} Bag`, tier, `Dropped by ${name}; right click to open`, {c: ["#d8b04a", "#6a4a2a", "#f6e08a"], art: "bag", loot: `bag_${boss}`, rare: 1}));

export const CONSUMABLES = [...restore, ...brews, ...food, ...misc, ...summons, ...events, ...bags];
