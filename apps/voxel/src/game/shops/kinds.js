/**
 * The shop kinds (owner msg 278): what each shop is called, wears and sells. Plain data, no imports, so a town plan can read it in a worker.
 * A shop sells `sells` ([item key, pack size]); it also buys everything it sells, plus `buys` (the fair set: item keys). Coins never appear here:
 * every price comes from the one table (shops/value.js).
 *
 * Fields: key, name (the sign), tunic (the keeper's colour), emblem (item whose icon is on the sign), tier (the smallest settlement that has it:
 * 1 hamlet, 2 town, 3 large town, 4 city only), size ("small" 5 wide, "wide" 7 wide, "grand" the whole block), stall (a market stall may sell it),
 * look (awning colours, counter blocks, shelf block, floor block), act (what the keeper does behind the counter: shops/acts.js), say (a line for the
 * keeper), `always` (a settlement of this tier or above always has one: pets/, the Vet), and for the two special kinds `rotate` (a stock that changes by day) and `pawn` (buys anything in the pack).
 */

/** Pure function. Shorthand for a look: awning colours, counter blocks, shelf block, floor block. */
const look = (awning, counter, shelf, floor) => ({awning, counter, shelf, floor});

/** The linking books the Linking Book Shop can stock: one per destination (items `book_<age>`). */
export const LINK_BOOKS = ["home", "kettle", "bough", "noonwatch", "gloam", "moor", "kilnglass", "hushbell", "ropeway", "mirrormere", "saltcellar", "moon", "garden", "tide", "ember", "frost", "lowtide", "dust", "glow", "titan", "amateria"];
/** How many linking books the shop shows on one day. */
export const LINK_PER_DAY = 5;

export const KINDS = [
  // ---- the first eight kinds of the towns (keys kept; stock grown) ----
  {key: "bakery", name: "Bakery", tunic: "#d8883a", emblem: "bread", tier: 1, size: "small", stall: true, act: "knead", say: "Warm bread, every morning.",
    look: look(["orange", "white"], ["barrel", "crate", "kiln"], "barrel", "oak_planks"),
    sells: [["trail_loaf", 3], ["bread", 3], ["cookie", 4], ["jelly_pop", 3], ["fruit_tart", 1], ["pumpkin_pie", 1], ["cake", 1]], buys: ["wheat", "berries", "honey", "egg"]},
  {key: "lamps", name: "Chandler", tunic: "#e8c93e", emblem: "lantern", tier: 1, size: "small", act: "shelve", say: "A light for every dark corner.",
    look: look(["yellow", "white"], ["lantern", "lumen", "lantern"], "bookshelf", "polished"),
    sells: [["torch", 12], ["lantern", 2], ["glow_stick", 6], ["hand_lantern", 1], ["lamp_cap", 1], ["candle", 4], ["candle_holder", 1], ["lantern_paper_warm", 2]], buys: ["glow_dust", "coal", "wax", "string"]},
  {key: "outfitter", name: "Outfitter", tunic: "#3a6fc4", emblem: "hide_vest", tier: 1, size: "small", act: "fold", say: "Hide wears well.",
    look: look(["blue", "white"], ["crate", "cot", "crate"], "bookshelf", "oak_planks"),
    sells: [["hide_cap", 1], ["hide_vest", 1], ["hide_boots", 1], ["hide_legs", 1], ["gnome_hat", 1], ["backpack", 1], ["umbrella", 1]], buys: ["hide", "feather", "wool_white"]},
  {key: "smith", name: "Tool Smith", tunic: "#6a6a72", emblem: "copper_pickaxe", tier: 1, size: "small", act: "hammer", say: "Copper bends. Iron argues.",
    look: look(["gray", "red"], ["forge", "workbench", "barrel"], "crate", "stone_brick"),
    sells: [["copper_pickaxe", 1], ["copper_hatchet", 1], ["copper_spade", 1], ["iron_pickaxe", 1], ["iron_hatchet", 1], ["iron_spade", 1], ["shears", 1], ["rope", 6], ["flint_steel", 1], ["pebble", 24]], buys: ["copper_lump", "iron_lump", "coal", "copper_ingot", "iron_ingot"]},
  {key: "maps", name: "Map Shop", tunic: "#3aa6a0", emblem: "wayfarer_map", tier: 1, size: "small", act: "unroll", say: "Every road goes somewhere.",
    look: look(["teal", "white"], ["bookshelf", "workbench", "bookshelf"], "bookshelf", "pine_planks"),
    sells: [["wayfarer_map", 1], ["pointer", 1], ["spyglass", 1], ["clock", 1], ["depth_meter", 1], ["bridge_roll", 1], ["leaf_glider", 1], ["rope", 6]], buys: ["map_scrap", "lens_fragment"]},
  {key: "toys", name: "Toy Shop", tunic: "#e88ab8", emblem: "spring_pad", tier: 2, size: "small", stall: true, act: "wind", say: "Wind it up and let go.",
    look: look(["pink", "white"], ["spring_pad", "crate", "fluff_yellow"], "crate", "oak_planks"),
    sells: [["spring_pad", 1], ["jelly_pop", 4], ["fluff_pink", 6], ["fluff_yellow", 6], ["toy_bear", 1], ["toy_blocks", 1], ["music_box", 1], ["lollipop_red", 2]], buys: ["tuft", "jelly", "wool_white"]},
  {key: "grocer", name: "Grocer", tunic: "#58a346", emblem: "berries", tier: 1, size: "small", stall: true, act: "shelve", say: "Fresh in this morning.",
    look: look(["green", "white"], ["barrel", "hay_bale", "crate"], "barrel", "oak_planks"),
    sells: [["berries", 10], ["seedling", 6], ["trail_loaf", 2], ["fiber", 12], ["potato", 6], ["carrot", 6], ["egg", 6], ["honey", 1]], buys: ["fiber", "berries", "wheat"]},
  {key: "gadgets", name: "Gadget Shop", tunic: "#8a5ac8", emblem: "reel_hook", tier: 2, size: "small", act: "tinker", say: "It does one thing, and does it well.",
    look: look(["purple", "yellow"], ["workbench", "crate", "workbench"], "crate", "stone_brick"),
    sells: [["reel_hook", 1], ["zip_handle", 1], ["bolt", 12], ["glimmer_wand", 1], ["fuse_lighter", 1], ["jump_bottle", 1], ["umbrella", 1]], buys: ["iron_lump", "sunstone", "lens"]},

  // ---- the shops of owner msg 278 ----
  {key: "potion", name: "Potion Shop", tunic: "#6a3a9a", emblem: "potion_heal", tier: 2, size: "small", act: "stir", say: "Shake it first. Never sniff it.",
    look: look(["purple", "teal"], ["cauldron", "crate", "cauldron"], "bookshelf", "polished"),
    sells: [["potion_heal", 1], ["potion_antidote", 1], ["antidote", 1], ["potion_night", 1], ["potion_swift", 1], ["herbal_tea", 2], ["glass", 4], ["glow_stew", 2]], buys: ["glowcap", "fern", "spore", "glow_dust", "toadcap", "moon_spore"]},
  {key: "candy", name: "Candy Shop", tunic: "#e0508a", emblem: "lollipop_red", tier: 2, size: "small", stall: true, act: "wrap", say: "One for the road. Two, even.",
    look: look(["pink", "white"], ["crate", "barrel", "crate"], "barrel", "oak_planks"),
    sells: [["lollipop_red", 2], ["lollipop_lime", 2], ["lollipop_blue", 2], ["rock_candy", 3], ["honey_drop", 6], ["toffee", 4], ["cookie", 4], ["sugar", 6]], buys: ["honey", "berries", "jelly"]},
  {key: "provisions", name: "Provisions", tunic: "#a8743a", emblem: "meat_pie", tier: 1, size: "small", stall: true, act: "shelve", say: "Something warm for the road.",
    look: look(["orange", "yellow"], ["barrel", "crate", "barrel"], "barrel", "oak_planks"),
    sells: [["meat_pie", 2], ["smoked_fish", 3], ["sausage", 4], ["baked_potato", 3], ["trail_loaf", 3], ["forager_mix", 2], ["rock_salt", 4], ["dried_kelp", 4]], buys: ["potato", "chop", "raw_fish", "salt"]},
  {key: "butcher", name: "Butcher", tunic: "#b84a3a", emblem: "chop", tier: 1, size: "small", act: "chop", say: "Cut to order.",
    look: look(["red", "white"], ["crate", "barrel", "crate"], "crate", "stone_brick"),
    sells: [["chop", 3], ["grilled_chop", 3], ["sausage", 4], ["egg", 6], ["bone", 6], ["hide", 3]], buys: ["hide", "bone", "feather", "egg"]},
  {key: "fishmonger", name: "Fishmonger", tunic: "#4a86b8", emblem: "raw_fish", tier: 1, size: "small", stall: true, act: "gut", say: "Caught before breakfast.",
    look: look(["blue", "white"], ["fish_tank", "barrel", "fish_tank"], "barrel", "stone_brick"),
    sells: [["raw_fish", 4], ["raw_salmon", 3], ["cooked_fish", 3], ["cooked_salmon", 3], ["smoked_fish", 3], ["dried_kelp", 4], ["bait", 8]], buys: ["eel_skin", "seaweed", "kelp", "tide_pearl"]},
  {key: "greengrocer", name: "Greengrocer", tunic: "#4a9a3a", emblem: "apple", tier: 1, size: "small", stall: true, act: "weigh", say: "Pick your own, if you are quick.",
    look: look(["green", "yellow"], ["barrel", "hay_bale", "barrel"], "crate", "oak_planks"),
    sells: [["apple", 6], ["cherries", 6], ["blueberries", 6], ["carrot", 8], ["potato", 8], ["watermelon", 1], ["pumpkin", 1], ["cider", 3]], buys: ["acorn", "berries", "wheat", "flower_sunpoppy"]},
  {key: "weaponsmith", name: "Weapon Smith", tunic: "#7a3a3a", emblem: "iron_sword", tier: 2, size: "wide", act: "whet", say: "Mind the edge.",
    look: look(["red", "gray"], ["whetwheel", "workbench", "anvil"], "crate", "stone_brick"),
    sells: [["copper_sword", 1], ["iron_sword", 1], ["slag_sword", 1], ["pebble_pistol", 1], ["bolt_slinger", 1], ["rivet_bow", 1], ["bolt", 12], ["frost_cell", 6], ["spark_cell", 6]], buys: ["iron_ingot", "copper_ingot", "slag_chunk", "bone"]},
  {key: "armourer", name: "Armour Shop", tunic: "#5a6a7a", emblem: "iron_vest", tier: 2, size: "wide", act: "polish", say: "It only has to work once.",
    look: look(["gray", "blue"], ["armor_stand", "anvil", "armor_stand"], "crate", "stone_brick"),
    sells: [["copper_cap", 1], ["copper_vest", 1], ["copper_boots", 1], ["copper_legs", 1], ["iron_cap", 1], ["iron_vest", 1], ["iron_boots", 1], ["iron_legs", 1], ["slag_vest", 1]], buys: ["iron_ingot", "copper_ingot", "hide", "slag_steel"]},
  {key: "bookshop", name: "Book Shop", tunic: "#7a4a8a", emblem: "field_guide", tier: 2, size: "small", act: "write", say: "Read it before you buy it. Everyone does.",
    look: look(["purple", "white"], ["bookshelf", "workbench", "bookshelf"], "tome_shelf", "pine_planks"),
    sells: [["field_guide", 1], ["almanac", 1], ["songbook", 1], ["paper", 8], ["ink", 2], ["wayfarer_map", 1]], buys: ["loose_page", "paper", "feather", "map_scrap"]},
  {key: "linking", name: "Linking Book Shop", tunic: "#3a2a6a", emblem: "book_home", tier: 3, size: "grand", act: "write", say: "Each book goes to one place. Choose with care.",
    look: look(["purple", "yellow"], ["bookshelf", "workbench", "bookshelf"], "tome_shelf", "polished"), rotate: LINK_BOOKS,
    sells: [["paper", 8], ["ink", 2]], buys: ["loose_page", "lumen_pearl"]},
  {key: "pets", name: "Pet Shop", tunic: "#c89a4a", emblem: "twig_ball", tier: 2, size: "small", act: "feed", say: "He bites. A little.",
    look: look(["orange", "white"], ["hay_bale", "crate", "barrel"], "crate", "oak_planks"),
    sells: [["twig_ball", 4], ["copper_ball", 2], ["buddy_box", 1], ["name_tag", 1], ["lead", 1], ["saddle", 1], ["pet_treat", 6], ["buddy_feed", 2]], buys: ["bone", "feather", "wheat", "egg"]},
  {key: "garden", name: "Seed and Garden", tunic: "#6aa83a", emblem: "wheat_seeds", tier: 1, size: "small", stall: true, act: "pot", say: "Everything grows, if you wait.",
    look: look(["green", "yellow"], ["planter_box", "hay_bale", "compost_bin"], "crate", "oak_planks"),
    sells: [["wheat_seeds", 8], ["seedling", 6], ["sapling_oak", 2], ["sapling_cherry", 1], ["fertilizer", 4], ["watering_can", 1], ["copper_hoe", 1], ["shears", 1], ["flower_pot", 2], ["beehive", 1]], buys: ["berries", "fiber", "wheat", "flower_sunpoppy", "flower_bluebell"]},
  {key: "jeweller", name: "Jeweller", tunic: "#d8b04a", emblem: "shard_rose", tier: 3, size: "small", act: "weigh", say: "Look, but wash your hands first.",
    look: look(["yellow", "purple"], ["cabinet_glass_oak", "workbench", "cabinet_glass_oak"], "bookshelf", "polished"),
    sells: [["shard_rose", 1], ["shard_amber", 1], ["shard_jade", 1], ["shard_teal", 1], ["shard_azure", 1], ["shard_violet", 1], ["frostgem", 1], ["sunstone", 1], ["tide_pearl", 1], ["lumen_pearl", 1]], buys: ["agate_chip", "sea_glass", "prism_eye", "heart_prism", "moth_brooch", "glass_acorn", "salt_idol"]},
  {key: "tailor", name: "Tailor and Dyer", tunic: "#c85a9a", emblem: "dye_pink", tier: 2, size: "small", act: "sew", say: "Hold still. Hold still!",
    look: look(["pink", "blue"], ["loom", "crate", "loom"], "crate", "oak_planks"),
    sells: [["wool_white", 4], ["wool_cream", 4], ["wool_charcoal", 4], ["dye_red", 4], ["dye_blue", 4], ["dye_yellow", 4], ["dye_green", 4], ["curtain_red", 1], ["carpet_red", 4], ["gnome_hat", 1]], buys: ["tuft", "capwool", "flower_bluebell", "toadcap", "hide"]},
  {key: "furnishing", name: "Furniture and Decor", tunic: "#b88a5a", emblem: "chair_oak", tier: 3, size: "grand", act: "dust", say: "Sit in it. Go on.",
    look: look(["orange", "teal"], ["table_round_oak", "counter_oak", "table_round_oak"], "bookcase_oak", "parquet_oak"),
    sells: [["chair_oak", 1], ["stool_oak", 1], ["bench_oak", 1], ["table_round_oak", 1], ["wardrobe_oak", 1], ["bookcase_oak", 1], ["lamp_floor_brass", 1], ["rug_red", 1], ["picture_hills", 1], ["plant_ficus", 1], ["mirror", 1], ["clock_dark", 1]], buys: ["fiber", "oak_planks", "hide"]},
  {key: "music", name: "Music Shop", tunic: "#4a7ad8", emblem: "music_box", tier: 3, size: "small", act: "tune", say: "Listen. No, listen properly.",
    look: look(["blue", "yellow"], ["jukebox", "crate", "music_box"], "bookshelf", "polished"),
    sells: [["music_box", 1], ["jukebox", 1], ["disc_brook", 1], ["disc_lantern", 1], ["disc_dune", 1], ["disc_frost", 1], ["disc_deep", 1], ["disc_market", 1], ["disc_moon", 1], ["disc_harbour", 1], ["songbook", 1], ["bell", 1], ["chimestone", 4]], buys: ["feather", "brass_whistle"]},
  {key: "curio", name: "Curio Shop", tunic: "#6a4a7a", emblem: "old_compass", tier: 3, size: "small", act: "polish", say: "Where did you find that? Never mind.",
    look: look(["purple", "black"], ["cabinet_glass_oak", "crate", "cabinet_glass_oak"], "tome_shelf", "parquet_dark"),
    sells: [["old_compass", 1], ["glass_acorn", 1], ["brass_whistle", 1], ["salt_idol", 1], ["tide_coin", 1], ["moth_brooch", 1], ["lens_fragment", 1], ["map_scrap", 1], ["snail_shell", 4], ["ox_horn", 1]],
    buys: ["relic_jade_mask", "relic_sun_idol", "relic_feather_knife", "relic_seed_rattle", "relic_beetle_seal", "relic_sun_pendant", "relic_burial_mask", "bat_wing", "wisp_dust", "prism_eye", "lumen_pearl", "frost_fang", "glow_antler"]},
  {key: "tavern", name: "Tavern and Inn", tunic: "#9a5a2a", emblem: "cider", tier: 1, size: "grand", act: "pour", say: "A bed upstairs, a stew down here.",
    look: look(["red", "yellow"], ["barrel", "counter_oak", "barrel"], "barrel", "oak_planks"),
    sells: [["cider", 2], ["herbal_tea", 2], ["meat_pie", 2], ["glow_stew", 2], ["grilled_chop", 2], ["cooked_fish", 2], ["baked_potato", 2], ["honey", 1]], buys: ["apple", "chop", "raw_fish", "wheat", "egg"]},
  {key: "pawn", name: "Pawn Shop", tunic: "#6a6a5a", emblem: "gnome_coin", tier: 3, size: "small", act: "count", say: "Everything has a price. Even that.", pawn: true,
    look: look(["gray", "yellow"], ["trunk", "crate", "trunk"], "crate", "stone_brick"),
    sells: [["flint", 6], ["rope", 6], ["pail", 1], ["lantern", 1], ["clock", 1], ["spyglass", 1], ["iron_hatchet", 1], ["backpack", 1]], buys: []},
  {key: "spaceoutfit", name: "Space Outfitter", tunic: "#5a8ac8", emblem: "ship_thruster", tier: 4, size: "wide", act: "tinker", say: "Check the seal twice. Then check it again.",
    look: look(["white", "blue"], ["workbench", "crate", "workbench"], "crate", "lab_floor_white"),
    sells: [["diving_helm", 1], ["glow_visor", 1], ["rocket_boots", 1], ["fuel_can", 1], ["power_cell", 2], ["ship_glass", 1], ["pilot_seat", 1], ["ship_thruster", 1], ["ship_kit", 1], ["vehicle_seat", 1], ["shield_visor", 1], ["radiation_shield", 2]], buys: ["regolith", "lunar_ice", "moon_cheese", "rime_crystal", "ember_ore", "starfruit", "mt_ore"]},
  {key: "boatshop", name: "Fisher and Boat Shop", tunic: "#3a7a9a", emblem: "rowboat", tier: 2, size: "small", act: "coil", say: "She floats. Mostly.",
    look: look(["teal", "yellow"], ["fish_tank", "barrel", "crate"], "crate", "pine_planks"),
    sells: [["fishing_rod", 1], ["bait", 8], ["string", 6], ["rowboat", 1], ["rope", 6], ["pail", 1], ["water_pail", 1], ["umbrella", 1]], buys: ["raw_fish", "raw_salmon", "eel_skin", "fiber"]},
  // ---- the plague (plague/clinic.js): the doctor sells the cure and the hazmat set and takes zombie samples for its research ----
  {key: "clinic", name: "Plague Clinic", tunic: "#eef0e8", emblem: "antidote", tier: 2, size: "small", act: "stir", say: "Wash your hands. Then wash them again.",
    look: look(["white", "green"], ["cauldron", "workbench", "cauldron"], "bookshelf", "polished"),
    sells: [["antidote", 2], ["potion_antidote", 1], ["hazmat_mask", 1], ["hazmat_suit", 1], ["hazmat_legs", 1], ["hazmat_boots", 1], ["potion_heal", 1], ["glass", 4]],
    buys: ["glow_dust", "jelly", "toadcap", "sample_zombie", "sample_runner", "sample_brute", "sample_spitter", "sample_bloater", "sample_armored"]},
  // ---- the vet (pets/): every large town and city has one; it heals the pets that went down, and sells the medicine for them (offers: shops/runtime.js) ----
  {key: "vet", name: "Vet", tunic: "#f4f6ee", emblem: "bandage", tier: 3, size: "small", always: true, act: "fold", say: "Bring them in. Gently.",
    look: look(["white", "green"], ["workbench", "crate", "cauldron"], "bookshelf", "polished"),
    sells: [["bandage", 4], ["pet_treat", 6], ["herbal_tea", 2], ["potion_heal", 1], ["bone", 6], ["lead", 1], ["name_tag", 1]],
    buys: ["bone", "fern", "glowcap", "honey"]},
];

/** Kinds by key. @example KIND.potion.name // "Potion Shop" */
export const KIND = Object.fromEntries(KINDS.map(k => [k.key, k]));

/** Pure function. Whether a key is a shop kind of this file. @example isKind("potion") // true */
export const isKind = key => key in KIND;
