/**
 * Common names for the Field Guide search (owner R29: "common searchable names"). The game's own names stay what they are on screen; these words are only searched,
 * never shown. Nothing here is a new name for the player to learn: each row is a word a player would type for a thing the game calls something else.
 */

/** Item key -> words a player types for it. */
export const ITEM_WORDS = {
  miner_flashlight: "flashlight torch light beam lamp headlamp", mushroom_lamp: "lamp light lantern mushroom glow", sun_lens: "flashlight torch light beam solar sun", magma_lantern: "lantern lamp light lava fire", prism_spotlight: "flashlight spotlight light beam focus",
  gnome_coin: "coin coins money gold currency cash brass", tuft: "wool fluff sheep", hide: "leather skin", chop: "meat beef pork steak raw", grilled_chop: "steak meat cooked beef pork",
  trail_loaf: "bread loaf", jelly_pop: "candy sweet", pointer: "compass direction north", wayfarer_map: "map atlas", pail: "bucket", water_pail: "water bucket", lava_pail: "lava bucket",
  milk_pail: "milk bucket", reel_hook: "grappling hook grapple rope hook", glow_stick: "light torch glowstick", hand_lantern: "light lamp flashlight", fuse_lighter: "lighter match fire",
  flint_steel: "lighter fire starter", antidote: "cure plague medicine", potion_heal: "health potion heal medicine", potion_antidote: "cure poison potion", potion_night: "night vision potion",
  potion_swift: "speed potion fast", buddy_ball: "pokeball catch capture ball", twig_ball: "pokeball catch capture ball", copper_ball: "pokeball catch capture ball",
  iron_ball: "pokeball catch capture ball", crystal_ball: "pokeball catch capture ball", rowboat: "boat canoe row", hot_air_balloon: "balloon fly", hang_glider: "glider wings fly",
  sled: "toboggan snow ride", toboggan: "sled snow ride", portal_gun: "teleport portal gun", fishing_rod: "fish pole rod", lead: "leash rope pet", name_tag: "label rename",
  seedling: "sapling tree seed plant", wheat_seeds: "seeds farm plant", grain: "wheat farm", fertilizer: "bone meal compost farm", fiber: "string plant fibre grass", string: "thread rope",
  stick: "wood sticks", coal: "fuel charcoal", iron_ingot: "iron bar metal", copper_ingot: "copper bar metal", glass_lens: "lens glass", lens: "glass lens magnifier",
  sunstone: "gem crystal yellow", frostgem: "gem crystal ice blue", glow_dust: "glowstone light dust", spore: "mushroom spores", feather: "bird feather arrow",
  bone: "skeleton bone", egg: "chicken egg", honey: "bee honey sweet", sugar: "sweet sugar cane", paper: "page sheet", ink: "squid ink dye black", wax: "candle wax bee",
  shears: "scissors cut wool", saddle: "ride horse", backpack: "bag pack storage", umbrella: "rain shade", clock: "time watch", spyglass: "telescope binoculars zoom",
  magic_mirror: "teleport home mirror", bandage: "heal medical bandaid", medkit: "heal medical first aid", firework_rocket: "fireworks rocket celebrate", snowball: "snow throw",
  disc_brook: "music record disc", disc_lantern: "music record disc", disc_dune: "music record disc", disc_frost: "music record disc", disc_deep: "music record disc",
  disc_market: "music record disc", disc_moon: "music record disc", disc_harbour: "music record disc", field_guide: "encyclopedia guide book wiki",
  supply_credit: "credit money currency", gold_nugget: "gold ore nugget", silver_lump: "silver ore", raw_fish: "fish food raw", raw_salmon: "fish salmon food raw",
  pet_treat: "dog cat food treat", buddy_feed: "pet food", bread: "loaf food baked", cake: "cake dessert birthday", cookie: "biscuit sweet",
};

/** Words that go with every item of a kind (items.js `kind`). */
export const KIND_WORDS = {
  block: "block build place", material: "material ingredient resource", food: "food eat hunger meal", tool: "tool dig mine", weapon: "weapon fight sword melee", gun: "gun weapon shoot firearm",
  ammo: "ammo ammunition bullets rounds", gadget: "gadget tool device", armor: "armor armour wear protect clothes", book: "book read", egg: "spawn egg summon creature",
};

/** Words that go with a creature (by what it is). */
export const CREATURE_TAGS = {hostile: "monster enemy hostile mob", boss: "boss big monster", neutral: "wary neutral", fly: "flying bird air", swim: "swimming water fish sea", tame: "pet tame friend companion"};

/** Creature key -> words a player types for it that its game name does not hold. */
export const CREATURE_WORDS = {
  waddler: "penguin bird", fluffback: "sheep fluffy wool", puddlehop: "frog hopper toad", boulderback: "turtle tortoise rock", sporeling: "mushroom shroom", nightkite: "bat bird",
};
