/**
 * Materials: smelted bars, herbs, basic crafting stock, creature drops and boss materials.
 * Ore and gem items come from tiles.js (see tileitems.js); everything here is a plain `material`.
 */
import {make, PAL} from "./kit.js";

/** Metal ladder: key, display name, tier, ore tile key, ore count per bar, station that smelts it. */
export const METALS = [
  {id: "copper", bar: "copper_bar", name: "Copper Bar", tier: 1, ore: "copper_ore", oreN: 3, station: "furnace", desc: "Soft, orange, forgiving"},
  {id: "ferrite", bar: "ferrite_bar", name: "Ferrite Bar", tier: 1, ore: "ferrite_ore", oreN: 3, station: "furnace", desc: "Grey and dependable"},
  {id: "silvane", bar: "silvane_bar", name: "Silvane Bar", tier: 1, ore: "silvane_ore", oreN: 4, station: "furnace", desc: "Pale metal that rings like a bell"},
  {id: "aurel", bar: "aurel_bar", name: "Aurel Bar", tier: 1, ore: "aurel_ore", oreN: 4, station: "furnace", desc: "Heavy gold with a warm shine"},
  {id: "gloom", bar: "gloomite_bar", name: "Gloomite Bar", tier: 2, ore: "gloomite_ore", oreN: 4, station: "furnace", desc: "Violet metal that drinks the light"},
  {id: "comet", bar: "cometite_bar", name: "Cometite Bar", tier: 3, ore: "cometite_ore", oreN: 4, station: "furnace", desc: "Still cold from the sky"},
  {id: "hive", bar: "hivesteel_bar", name: "Hivesteel Bar", tier: 4, ore: "hivesteel_ore", oreN: 5, station: "furnace", desc: "Amber steel that hums softly"},
  {id: "rime", bar: "rimesteel_bar", name: "Rimesteel Bar", tier: 5, ore: "rimesteel_ore", oreN: 5, station: "furnace", desc: "Frost-blue steel, never warm"},
  {id: "cog", bar: "cogmetal_bar", name: "Cogmetal Bar", tier: 6, ore: "cogmetal_ore", oreN: 5, station: "furnace", desc: "Brass tough enough to gear a mountain"},
  {id: "ember", bar: "emberite_bar", name: "Emberite Bar", tier: 7, ore: "emberite_ore", oreN: 5, station: "ember_forge", desc: "Glows red from the inside"},
  {id: "void", bar: "nullstone_bar", name: "Nullstone Bar", tier: 8, ore: "nullstone_ore", oreN: 6, station: "ember_forge", desc: "Weighs nothing, hits like a wall"},
];

/** Key material (boss drop) that gear of each tier asks for: the first boss gives the T2 key, and so on. */
export const KEY_MAT = {2: "vigil_lens", 3: "wyrm_chitin", 4: "royal_jelly", 5: "frost_core", 6: "master_cog", 7: "warden_ember", 8: "void_heart"};

const bars = METALS.map(({id, bar, name, tier, ore, oreN, station, desc}) => make("material", bar, name, tier, desc, {m: id, art: "bar"}, [station, {[ore]: oreN}]));

/** Row: [key, name, tier, art, palette (PAL name or [main, dark, light]), desc, craft?]. */
const ROWS = [
  // ---- basic stock
  ["flint", "Flint", 0, "shard", "flint", "Sparks when struck, bites when sharpened", ["hand", {stone: 2}]],
  ["silk", "Silk Thread", 0, "lump", "cloth", "Pulled from cobwebs", ["hand", {cobweb: 3}]],
  ["cloth", "Woven Cloth", 0, "scroll", "cloth", "Tight and warm", ["loom", {silk: 3}]],
  ["bottle", "Glass Bottle", 0, "flask", "frost", "Holds a brew", ["workbench", {glass: 1}, 2]],
  ["gunpowder", "Gunpowder", 0, "lump", "dark", "Smells like a bad idea", ["workbench", {coal: 2, sand: 2}, 4]],
  ["seashell", "Seashell", 0, "shell", ["#f4d0c8", "#d89a8a", "#ffeee8"], "You can hear a tiny tide"],
  // ---- herbs
  ["sunpetal", "Sunpetal", 0, "herb", ["#ffd23a", "#4f9a3a", "#fff08a"], "Opens at noon, smells of bread"],
  ["moonbloom", "Moonbloom", 0, "herb", ["#c8d8ff", "#4f8a6a", "#ffffff"], "Blooms in the dark and glows a little"],
  ["bogcap", "Bogcap", 1, "herb", ["#a8d84a", "#5a6a3a", "#d6f08a"], "Squelches, then tingles"],
  ["frostbell", "Frostbell", 1, "herb", ["#9ee8ff", "#5a8aa8", "#d8f8ff"], "Rings when the wind turns"],
  ["glowcap", "Glowcap", 1, "herb", ["#5fd4ff", "#2a8ab8", "#b8f0ff"], "A mushroom that doubles as a lamp"],
  ["gloomshade", "Gloomshade", 2, "herb", ["#9a5ad9", "#3a4a5a", "#c9a0f0"], "Grows where nothing else will"],
  ["emberbud", "Emberbud", 3, "herb", ["#ff6a2a", "#6a4a3a", "#ffa070"], "Warm to the touch, never wilts"],
  // ---- T0 creature drops
  ["dew_gel", "Dew Gel", 0, "orb", "gel", "Sticky and faintly sweet"],
  ["thistle_burr", "Thistle Burr", 0, "lump", "moss", "Clings to everything"],
  ["puff_down", "Puff Down", 0, "feather", "bone", "Softer than it looks"],
  ["hare_pelt", "Hare Pelt", 0, "lump", "cloth", "Thick winter fur"],
  ["ray_fillet", "Ray Fillet", 1, "food", ["#e8a88a", "#a8603a", "#ffd8c0"], "Tingles when raw"],
  ["hare_haunch", "Hare Haunch", 0, "food", ["#c8604a", "#8a3a2a", "#e89a8a"], "Needs a fire and some patience"],
  // ---- T1 creature drops (surface night, deserts, frost, bog, sky, caves)
  ["moth_dust", "Moth Dust", 1, "lump", "night", "Glitters in the dark"],
  ["straw", "Scarecrow Straw", 1, "lump", "gold", "Dry and rustling"],
  ["grave_dust", "Grave Dust", 1, "lump", "bone", "Cold between the fingers"],
  ["skitter_husk", "Skitter Husk", 1, "shell", ["#d9c27a", "#a8863a", "#ecdc9a"], "A light, crunchy shell"],
  ["scarab_shell", "Scarab Shell", 1, "shell", ["#3a9a8a", "#1f5a50", "#7ad8c8"], "Polished green and gold"],
  ["dust_shroud", "Dust Shroud", 1, "scroll", ["#c9a455", "#8a6e36", "#e2c37e"], "A rag that was once a ghost"],
  ["mirage_fang", "Mirage Fang", 1, "fang", "bone", "It looks sharper than it is, then it is"],
  ["rime_core", "Rime Core", 1, "orb", "frost", "A small knot of cold"],
  ["frostbat_wing", "Frostbat Wing", 1, "feather", ["#9fb8d8", "#5a7a98", "#d0e0f4"], "Thin as a leaf"],
  ["leech_ooze", "Leech Ooze", 1, "orb", "moss", "Slick and stubborn"],
  ["bog_slime", "Bog Slime", 1, "orb", ["#7f9a3a", "#4a5a18", "#a8c45a"], "Smells like a swamp, because"],
  ["spore_cap", "Spore Cap", 1, "herb", ["#b8a0d8", "#6a5a8a", "#e0d0f4"], "Puffs when squeezed"],
  ["gnat_lantern", "Gnat Lantern", 1, "orb", ["#e8ff7a", "#8aa82a", "#ffffd0"], "A tiny lamp still burning"],
  ["finch_feather", "Finch Feather", 1, "feather", ["#e8f0ff", "#9aaac4", "#ffffff"], "Weightless"],
  ["gale_essence", "Gale Essence", 1, "orb", ["#d0f0f0", "#7ac0c8", "#ffffff"], "A breath that kept going"],
  ["storm_scale", "Storm Scale", 1, "scale", ["#6a8ad8", "#3a4a8a", "#a8c0f4"], "Crackles when you touch it"],
  ["newt_tail", "Newt Tail", 1, "lump", ["#6a9a5a", "#3a5a30", "#98c888"], "It wriggles for a while"],
  ["slug_slime", "Slug Slime", 1, "orb", ["#9aa0a8", "#5a6070", "#c8ced6"], "Slides off every glove"],
  ["gnat_wing", "Gnat Wing", 1, "feather", ["#b8c0d0", "#7a8296", "#e8eef8"], "A flicker of glass"],
  ["mimic_tooth", "Mimic Tooth", 1, "fang", ["#f0e8d0", "#a89a78", "#ffffff"], "The chest bit back"],
  ["lurk_hide", "Lurk Hide", 1, "scale", ["#8a6a5a", "#5a4236", "#b8947a"], "Tough as old boots"],
  ["drip_fang", "Drip Fang", 1, "fang", ["#c8d0e0", "#8a92a8", "#f0f4ff"], "Still wet"],
  ["glow_dust", "Glow Dust", 1, "lump", "glow", "Lights your fingers for an hour"],
  ["ice_slime", "Ice Slime", 1, "orb", ["#b8e8f8", "#6ab0d0", "#e8fbff"], "Cold enough to hurt"],
  ["spore_dust", "Spore Dust", 1, "lump", ["#9ae8d8", "#3a9a88", "#d0fff4"], "Do not sneeze"],
  // ---- T2: after Vigil
  ["vigil_lens", "Vigil Lens", 2, "lens", ["#ffe890", "#c8742a", "#fffbe0"], "Still watching you from the bench"],
  ["cairn_core", "Cairn Core", 2, "orb", ["#a0a8b8", "#5a6070", "#d0d8e8"], "A small heavy heartbeat"],
  ["fungal_hide", "Fungal Hide", 2, "scale", ["#a888c8", "#5a4a78", "#d0b8e8"], "Spongy but tough"],
  ["imp_horn", "Imp Horn", 2, "claw", ["#9ad8f0", "#4a8aa8", "#d8f4ff"], "Chilly and curved"],
  ["skulker_bone", "Skulker Bone", 2, "bone", "bone", "Hollow, light, hard"],
  ["crystal_wing", "Crystal Wing", 2, "feather", ["#c8a0f0", "#7a4ab8", "#f0d8ff"], "Chimes in a draft"],
  ["sprite_dust", "Sprite Dust", 2, "lump", ["#f0c8ff", "#a870d0", "#ffffff"], "Sparkles where it lands"],
  // ---- T3: after Tunnelmaw (hive, frost caverns, gloam moon, gremlins)
  ["wyrm_chitin", "Wyrm Chitin", 3, "shell", ["#8a6a3a", "#5a4224", "#b89258"], "Plates from the great worm"],
  ["rime_shard", "Rime Shard", 3, "shard", ["#9fd8f0", "#5f9ab8", "#d8f3ff"], "A splinter of frozen stone"],
  ["drone_wing", "Drone Wing", 3, "feather", ["#f4d878", "#b8861a", "#fff0b0"], "Buzzes faintly if you listen"],
  ["guard_plate", "Guard Plate", 3, "scale", ["#d49a28", "#97650f", "#efbf55"], "Wax-hard armour"],
  ["larva_silk", "Larva Silk", 3, "lump", ["#f0e0a0", "#b8a050", "#fff8d0"], "Sticky and strong"],
  ["gloam_shard", "Gloam Shard", 3, "shard", ["#9a70e0", "#5a3a98", "#d0b0ff"], "Cut from a violet night"],
  ["howler_fang", "Howler Fang", 3, "fang", ["#c8c0e0", "#7a70a0", "#f0ecff"], "It rings when you whistle"],
  ["witch_veil", "Witch Veil", 3, "scroll", ["#7a4ab8", "#3a2a6a", "#b890f0"], "Whispers if you hold it up"],
  ["scrap_gear", "Scrap Gear", 3, "gear", ["#a0a090", "#5a5a50", "#d0d0c0"], "Rusty, still turns"],
  ["gremlin_fuse", "Gremlin Fuse", 3, "rope", ["#d8c8a0", "#8a6a3a", "#fff0d0"], "Burns faster than it looks"],
  ["warlock_rune", "Warlock Rune", 3, "scroll", ["#ff9a4a", "#8a3a1a", "#ffd0a0"], "Chalk that does not smudge"],
  // ---- T4..T8: boss materials and deep creature drops
  ["royal_jelly", "Royal Jelly", 4, "orb", ["#ffd860", "#c8861a", "#fff4b0"], "Thick as honey, rich as gold"],
  ["frost_core", "Frost Core", 5, "orb", ["#7ad8ff", "#2a6a98", "#e0f8ff"], "The colossus's cold heart"],
  ["master_cog", "Master Cog", 6, "cog", ["#f6d18c", "#a8832e", "#fff0c8"], "Still ticking"],
  ["cinder_horn", "Cinder Horn", 6, "claw", ["#e8804a", "#7a2a1a", "#ffb888"], "Smoulders"],
  ["magma_scale", "Magma Scale", 6, "scale", ["#ff6a2a", "#8a2a10", "#ffb070"], "Hisses in water"],
  ["hound_fang", "Hound Fang", 6, "fang", ["#d8c0b0", "#7a5a4a", "#fff0e4"], "Burnt at the root"],
  ["wraith_wisp", "Wraith Wisp", 6, "orb", ["#ff9a5a", "#aa3a1a", "#ffd8b0"], "A flame without a candle"],
  ["warden_ember", "Warden Ember", 7, "orb", ["#ff7a3a", "#8a2a10", "#ffd070"], "A coal that never cools"],
  ["void_heart", "Void Heart", 8, "orb", ["#b8aef0", "#2c2a44", "#ffffff"], "A hole that looks back"],
];

const rows = ROWS.map(([key, name, tier, art, pal, desc, craft]) => make("material", key, name, tier, desc, {art, c: typeof pal === "string" ? PAL[pal] : pal}, craft));

export const MATERIALS = [...bars, ...rows];
