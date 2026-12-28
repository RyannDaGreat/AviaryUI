/**
 * Worn and carried gear: accessories, boots, wings and grappling hooks.
 * Effect keys come from the vocabulary in SCHEMA.md; accessories with the same `slotGroup` do not stack.
 * Items marked FOUND have no recipe and come from chests (see loot.js), the rest are crafted.
 *
 * Builds worth trying: mobility (Clockwork Boots + wings + a hook), thorns tank (Thorn Lace + Thornmail Brooch + a regen band),
 * crit (Falconer's Ring + Hunter's Mark), summoner (Whistle + Swarm Horn + Chitin set), mage (Starflower + Sage Ring + Spellweaver).
 */
import {make, stationFor} from "./kit.js";

/** Accessory row: [key, name, tier, art, palette, desc, effects, ingredients | null (FOUND), station, extra fields]. */
const ACCESSORY_ROWS = [
  // ---- T0 / T1 utility
  ["lucky_acorn", "Lucky Acorn", 0, "charm", ["#b0793c", "#6a4222", "#d89a58"], "Coins roll your way", {magnet: 3, coinMagnet: true}, null],
  ["pebble_pouch", "Pebble Pouch", 0, "charm", "cloth", "Pulls loose things closer", {magnet: 4}, {cloth: 6, dew_gel: 2}, "loom"],
  ["miners_band", "Miner's Band", 1, "ring", "copper", "Swing a little faster", {mine: 0.12}, {copper_bar: 6, coal: 2}, "workbench"],
  ["rail_band", "Rail Band", 1, "ring", "ferrite", "Left behind by a long-gone crew", {mine: 0.12, moveSpeed: 0.05}, null],
  ["cave_lantern", "Cave Lantern", 1, "charm", ["#ffd070", "#6a5a3a", "#fff0c0"], "A small lamp and a keen eye", {light: [0.7, 0.6, 0.35], spelunker: true}, null],
  ["snowdrift_band", "Snowdrift Band", 1, "ring", "frost", "Shrugs off the cold", {immune: ["chilled", "frostbite"], regenHp: 0.5}, null],
  ["sandglass_charm", "Sandglass Charm", 1, "charm", ["#d9c27a", "#8a6e36", "#ecdc9a"], "Time slows down a bit", {dodge: 0.06, moveSpeed: 0.04}, null],
  ["leech_locket", "Leech Locket", 1, "amulet", "moss", "Drinks back a little of every hit", {lifeSteal: 0.03, immune: ["poisoned"]}, null],
  ["gale_sash", "Gale Sash", 1, "charm", ["#d0f0f0", "#7ac0c8", "#ffffff"], "Catches the wind on the way down", {glide: true, fallImmune: true}, null],
  ["featherfoot_charm", "Featherfoot Charm", 1, "charm", ["#e8f0ff", "#9aaac4", "#ffffff"], "Land like a feather", {fallImmune: true}, {finch_feather: 4, silk: 4}, "loom"],
  ["lifeband", "Lifeband", 1, "ring", "blood", "Warm against the skin", {regenHp: 1}, {ferrite_bar: 4, sunpetal: 4}, "anvil", {slotGroup: "regen"}],
  ["owl_lens", "Owl Lens", 1, "amulet", "gold", "See in the dark", {nightVision: true}, {gnat_lantern: 3, glass: 2, copper_bar: 2}, "workbench", {slotGroup: "lens"}],
  ["prospector_lens", "Prospector's Lens", 1, "amulet", "silvane", "Ore glints through the rock", {spelunker: true}, {silvane_bar: 4, glow_dust: 4, glass: 2}, "anvil", {slotGroup: "lens"}],
  ["snorkel_shell", "Snorkel Shell", 1, "charm", ["#f4d0c8", "#d89a8a", "#ffeee8"], "Breathe underwater, within reason", {breathe: true}, {seashell: 6, silk: 2}, "workbench"],
  ["tidefins", "Tidefins", 1, "charm", "comet", "Swim like you mean it", {swim: 0.6}, {seashell: 4, cloth: 4}, "loom", {slotGroup: "swim"}],
  ["thorn_lace", "Thorn Lace", 1, "charm", "moss", "Hurts to hit you", {thorns: 0.2}, {thistle_burr: 12, silk: 4}, "loom"],
  ["guard_pin", "Guard Pin", 1, "charm", "ferrite", "A pin that holds more than a cloak", {defense: 2}, {ferrite_bar: 6}, "anvil"],
  ["springband", "Springband", 1, "ring", "leaf", "Bouncier steps", {jump: 0.15}, {finch_feather: 4, copper_bar: 4}, "workbench"],
  ["builders_belt", "Builder's Belt", 1, "charm", "hazel", "Reach one tile past comfortable", {build: 3, mine: 0.05}, {cloth: 4, copper_bar: 4}, "workbench"],
  ["falconer_ring", "Falconer's Ring", 1, "ring", "aurel", "A sharper eye for weak spots", {crit: 5}, {aurel_bar: 6, finch_feather: 4}, "anvil"],
  ["whetstone_charm", "Whetstone Charm", 1, "charm", "stone", "A sword stays sharp, and quick", {dmgMelee: 0.06, atkSpeed: 0.04}, {ferrite_bar: 6, flint: 4}, "anvil"],
  ["quickdraw_charm", "Quickdraw Charm", 1, "charm", "silvane", "Draw, fire, keep the ammo", {dmgRanged: 0.06, ammoSave: 0.08}, {silvane_bar: 5, moth_dust: 4}, "anvil"],
  ["starflower_pendant", "Starflower Pendant", 1, "amulet", "frost", "More mana, cheaper spells", {maxMana: 20, manaCost: -0.06}, {silvane_bar: 5, moonbloom: 4}, "arcane"],
  // ---- T2 (after Vigil)
  ["antidote_seal", "Antidote Seal", 2, "ring", "moss", "Poison and bleeding slide off", {immune: ["poisoned", "bleeding"]}, {gloomite_bar: 4, bog_slime: 6}, "anvil"],
  ["clearhead_charm", "Clearhead Charm", 2, "charm", "glow", "No more dizzy spells or dark blindness", {immune: ["confused", "darkness"], regenMana: 1}, {gloomite_bar: 4, glow_dust: 6, spore_dust: 4}, "anvil"],
  ["leech_fang", "Leech Fang", 2, "amulet", "bone", "Every hit gives a little back", {lifeSteal: 0.04}, {drip_fang: 6, gloomite_bar: 4}, "anvil", {slotGroup: "lifesteal"}],
  ["cairn_sigil", "Cairn Sigil", 2, "charm", "stone", "Stone-stubborn, does not move", {defense: 3, knockbackImmune: true}, {cairn_core: 2, gloomite_bar: 6}, "anvil", {slotGroup: "shield"}],
  ["lodestone", "Lodestone", 2, "charm", "dark", "Pulls loot and coins in from afar", {magnet: 8, coinMagnet: true}, {gloomite_bar: 4, ferrite_bar: 6}, "anvil", {slotGroup: "magnet"}],
  ["sage_ring", "Sage Ring", 2, "ring", "night", "Calm mind, deep well", {regenMana: 2, maxMana: 40}, {gloomite_bar: 5, moonbloom: 6}, "arcane"],
  ["summoners_whistle", "Summoner's Whistle", 2, "charm", "gold", "A shrill note, an extra friend", {minions: 1, dmgSummon: 0.05}, {gloomite_bar: 4, finch_feather: 6, vigil_lens: 1}, "arcane"],
  ["vault_sigil", "Vault Sigil", 2, "charm", ["#5a80b8", "#233a5e", "#c8d8ff"], "A seal from a sealed room", {defense: 3, dodge: 0.05, immune: ["cursed"]}, null],
  ["shrine_idol", "Shrine Idol", 2, "charm", ["#9affd8", "#3a6a5a", "#e0fff4"], "Small, smug, lucky", {maxHp: 20, regenHp: 1}, null, "hand", {slotGroup: "regen"}],
  ["buried_compass", "Buried Compass", 2, "amulet", ["#e8c050", "#8a6a2a", "#fff0a0"], "Points at the next surprise", {spelunker: true, danger: true}, null, "hand", {slotGroup: "lens"}],
  // ---- T3
  ["honeycomb_ring", "Honeycomb Ring", 3, "ring", "hive", "Sticky fingers, steady hands", {regenHp: 1.5, immune: ["honey_stuck"]}, null, "hand", {slotGroup: "regen"}],
  ["emberward_ring", "Emberward Ring", 3, "ring", "fire", "Fire does not like you", {immune: ["burning"], lavaTime: 3}, {cometite_bar: 4, emberbud: 3}, "anvil"],
  ["hunters_mark", "Hunter's Mark", 3, "amulet", "bone", "Marks the best spot to hit", {crit: 6, dmgRanged: 0.08}, {cometite_bar: 4, mirage_fang: 6}, "anvil"],
  ["berserker_band", "Berserker Band", 3, "ring", "blood", "Louder, faster, angrier", {dmgMelee: 0.1, atkSpeed: 0.1}, {cometite_bar: 5, howler_fang: 4}, "anvil"],
  ["spellweaver_ring", "Spellweaver Ring", 3, "ring", "night", "Threads of magic cost less", {dmgMagic: 0.12, manaCost: -0.1}, {cometite_bar: 5, witch_veil: 2, sprite_dust: 4}, "arcane"],
  ["bulwark_shield", "Bulwark Shield", 3, "charm", "chitin", "A wall you carry", {defense: 4, knockbackImmune: true}, {wyrm_chitin: 8, cometite_bar: 5}, "anvil", {slotGroup: "shield"}],
  ["mirage_cloak", "Mirage Cloak", 3, "charm", ["#e2c37e", "#8a6e36", "#fff0c0"], "Hard to hit, harder to see", {dodge: 0.1, moveSpeed: 0.05}, {mirage_fang: 6, dust_shroud: 8, cometite_bar: 3}, "loom"],
  ["heartbloom_locket", "Heartbloom Locket", 3, "amulet", "blood", "A little extra life", {maxHp: 40, regenHp: 0.5}, {ruby_gem: 5, cometite_bar: 4, sunpetal: 6}, "anvil", {slotGroup: "regen"}],
  // ---- T4..T8
  ["swarm_horn", "Swarm Horn", 4, "charm", "hive", "Blow once and they come", {minions: 1, dmgSummon: 0.1}, {drone_wing: 8, hivesteel_bar: 4}, "arcane"],
  ["thornmail_brooch", "Thornmail Brooch", 4, "charm", "hive", "Anything that hits you bleeds", {thorns: 0.4, defense: 3}, {guard_plate: 8, hivesteel_bar: 6}, "anvil", {slotGroup: "shield"}],
  ["glacier_charm", "Glacier Charm", 5, "charm", "rime", "Cold clarity, warm blood", {immune: ["chilled", "frostbite"], regenHp: 1.5, defense: 2}, {rimesteel_bar: 5, rime_shard: 6}, "anvil", {slotGroup: "regen"}],
  ["hoarfrost_pendant", "Hoarfrost Pendant", 5, "amulet", "rime", "White crystals on the chain", {dmgAll: 0.06, crit: 4}, {rimesteel_bar: 5, rime_shard: 6, frost_core: 1}, "anvil"],
  ["gearheart", "Gearheart", 6, "charm", "cog", "Everything works a little faster", {atkSpeed: 0.12, crit: 6}, {cogmetal_bar: 6, master_cog: 2}, "cogwright"],
  ["magmaband", "Magmaband", 6, "ring", "fire", "Lava just tickles", {lavaTime: 15, immune: ["burning"]}, {cogmetal_bar: 4, magma_scale: 6}, "cogwright"],
  ["cinder_signet", "Cinder Signet", 6, "ring", "ember", "Left behind by the ash kings", {lavaTime: 20, immune: ["burning"], defense: 3}, null],
  ["hollow_aegis", "Hollow Aegis", 7, "charm", "void", "Blocks the blow, and the echo", {defense: 6, dodge: 0.08}, {emberite_bar: 6, wraith_wisp: 8}, "ember_forge", {slotGroup: "shield"}],
  ["ember_heart", "Ember Heart", 7, "amulet", "ember", "A fire in the chest that stays lit", {lavaTime: 30, regenHp: 2, dmgAll: 0.05}, {emberite_bar: 6, warden_ember: 1}, "ember_forge", {slotGroup: "regen"}],
  ["phoenix_plume", "Phoenix Plume", 7, "charm", "fire", "Falls up as often as it falls down", {regenHp: 3, maxHp: 40}, {wraith_wisp: 6, emberite_bar: 4, warden_ember: 1}, "ember_forge", {slotGroup: "regen"}],
  ["soul_lantern", "Soul Lantern", 7, "charm", ["#c8d8ff", "#5a6a9a", "#ffffff"], "Lights the way, and what hides in it", {light: [0.7, 0.8, 1], danger: true}, {wraith_wisp: 8, emberite_bar: 4}, "ember_forge"],
  ["void_pendant", "Void Pendant", 8, "amulet", "void", "Damage on a string", {dmgAll: 0.1, crit: 6}, {nullstone_bar: 6, void_heart: 2}, "ember_forge"],
  ["null_aegis", "Null Aegis", 8, "charm", "void", "Hits fade away, and a few go back", {defense: 8, thorns: 0.5, knockbackImmune: true}, {nullstone_bar: 8, void_heart: 2}, "ember_forge", {slotGroup: "shield"}],
  ["eclipse_lens", "Eclipse Lens", 8, "amulet", "void", "Looks at the dark and learns", {lifeSteal: 0.05, crit: 8}, {nullstone_bar: 6, void_heart: 2, crystal_wing: 4}, "ember_forge", {slotGroup: "lifesteal"}],
];

const accessories = ACCESSORY_ROWS.map(([key, name, tier, art, pal, desc, effects, ing, station, extra = {}]) =>
  make("accessory", key, name, tier, desc, {...(typeof pal === "string" ? {m: pal} : {c: pal}), art, effects, ...extra}, ing ? [station, ing] : null));

/** Boots row: [key, name, tier, palette, desc, effects, ingredients | null (FOUND), station]. Boots never stack (`slotGroup: "boots"`). */
const boots = [
  ["swiftfoot_boots", "Swiftfoot Boots", 1, "leaf", "Quick off the line", {moveSpeed: 0.12, acceleration: 0.15}, {cloth: 4, copper_bar: 6}, "workbench"],
  ["hare_boots", "Hare Boots", 1, "cloth", "Fur-lined and springy", {moveSpeed: 0.08, jump: 0.25}, {hare_pelt: 6, ferrite_bar: 3}, "anvil"],
  ["cloudstep_sandals", "Cloudstep Sandals", 1, "frost", "One more jump in the air", {doubleJump: true}, null, "hand", {slotGroup: "jump"}],
  ["clockwork_boots", "Clockwork Boots", 3, "cog", "Rockets for the soles", {rocketTime: 1.2, moveSpeed: 0.1}, {scrap_gear: 8, cometite_bar: 4, gunpowder: 6}, "anvil"],
  ["rime_skates", "Rime Skates", 5, "rime", "Fast on ice, calm on water", {moveSpeed: 0.25, waterWalk: true, acceleration: 0.3}, {rimesteel_bar: 6, rime_shard: 6, frost_core: 1}, "anvil"],
  ["stormtreads", "Stormtreads", 5, "comet", "Double jump, then a burst of flight", {moveSpeed: 0.2, rocketTime: 2, doubleJump: true}, {storm_scale: 10, rimesteel_bar: 6, clockwork_boots: 1}, "anvil"],
  ["ashwalkers", "Ashwalkers", 6, "dark", "Ash is just soft ground", {lavaTime: 8, moveSpeed: 0.12}, null],
  ["lavastriders", "Lavastriders", 7, "ember", "Walk across the lake of fire", {lavaTime: 20, moveSpeed: 0.15, waterWalk: true}, {emberite_bar: 8, magma_scale: 6, ashwalkers: 1}, "ember_forge"],
  ["voidstep_boots", "Voidstep Boots", 8, "void", "Hardly touches the ground", {moveSpeed: 0.3, rocketTime: 4, doubleJump: true, acceleration: 0.5, fallImmune: true}, {nullstone_bar: 8, void_heart: 2, stormtreads: 1}, "ember_forge"],
].map(([key, name, tier, pal, desc, effects, ing, station, extra = {}]) =>
  make("accessory", key, name, tier, desc, {m: pal, art: "boots", effects, slotGroup: "boots", ...extra}, ing ? [station, ing] : null));

/** Wing row: [key, name, tier, palette, desc, flight seconds, speed px/s, glide, ingredients]. */
const wings = [
  ["finch_wings", "Finch Wings", 2, "silvane", "Short hops through the air", 1.5, 150, false, {finch_feather: 15, silk: 6, gloomite_bar: 4}],
  ["galewings", "Galewings", 3, "frost", "Catch a draft and glide", 2, 175, true, {gale_essence: 8, finch_feather: 10, cometite_bar: 6}],
  ["honeycomb_wings", "Honeycomb Wings", 4, "hive", "Buzz up and over", 2.5, 190, false, {drone_wing: 12, hivesteel_bar: 8, royal_jelly: 2}],
  ["rimeplume_wings", "Rimeplume Wings", 5, "rime", "Steady in a blizzard", 3, 210, false, {frostbat_wing: 12, rimesteel_bar: 8, frost_core: 2}],
  ["clockwork_wings", "Clockwork Wings", 6, "cog", "Wound tight, flies far", 3.5, 230, false, {scrap_gear: 12, cogmetal_bar: 10, master_cog: 2}],
  ["phoenix_wings", "Phoenix Wings", 7, "ember", "Rise on the heat", 4.5, 260, false, {wraith_wisp: 10, emberite_bar: 10, warden_ember: 2}],
  ["voidpinions", "Voidpinions", 8, "void", "Wings made of absence", 6, 300, true, {crystal_wing: 12, nullstone_bar: 10, void_heart: 3}],
].map(([key, name, tier, m, desc, wingTime, wingSpeed, glide, ing]) =>
  make("wings", key, name, tier, desc, {m, art: "wings", effects: {wingTime, wingSpeed, ...(glide ? {glide: true} : {})}, slotGroup: "wings"}, [stationFor(tier), ing]));

/** Hook row: [key, name, tier, palette, desc, reach px, speed px/s, count, projectile, ingredients | null (FOUND)]. More reach, more speed, more hooks out at once. */
const hooks = [
  ["ferrite_grapple", "Ferrite Grapple", 1, "ferrite", "Throw, hang, climb", 176, 560, 1, "hook_claw", {ferrite_bar: 8, silk: 4}],
  ["silvane_grapple", "Silvane Grapple", 1, "silvane", "Longer, lighter, quicker", 208, 640, 1, "hook_claw", {silvane_bar: 8, silk: 4}],
  ["warden_hook", "Warden Hook", 2, "comet", "Still holds on", 240, 700, 1, "hook_gloom", null],
  ["gloom_twinhook", "Twin Gloomhook", 2, "gloom", "Two hooks, two anchors", 224, 700, 2, "hook_gloom", {gloomite_bar: 8, vigil_lens: 1, silk: 4}],
  ["comet_anchor", "Comet Anchor", 3, "comet", "Sticks to anything", 272, 800, 1, "hook_comet", {cometite_bar: 8, wyrm_chitin: 1, silk: 4}],
  ["stinger_hook", "Stinger Hook", 4, "hive", "Barbed and eager", 288, 860, 2, "hook_comet", {hivesteel_bar: 8, drone_wing: 4, larva_silk: 4}],
  ["rimeclaw", "Rimeclaw", 5, "rime", "Bites into ice and stone alike", 304, 900, 2, "hook_comet", {rimesteel_bar: 8, rime_shard: 4, frost_core: 1}],
  ["cog_grapnel", "Cog Grapnel", 6, "cog", "A spool of chain and ambition", 336, 1000, 3, "hook_comet", {cogmetal_bar: 10, master_cog: 2}],
  ["ember_chain", "Ember Chain", 7, "ember", "The chain glows as you swing", 368, 1100, 3, "hook_ember", {emberite_bar: 10, warden_ember: 2}],
  ["voidtether", "Voidtether", 8, "void", "Connects you to nothing, firmly", 420, 1300, 4, "hook_void", {nullstone_bar: 10, void_heart: 2}],
].map(([key, name, tier, m, desc, reach, speed, count, proj, ing]) =>
  make("hook", key, name, tier, desc, {m, reach, speed, count, proj}, ing ? [tier === 1 ? "anvil" : stationFor(tier), ing] : null));

export const GEAR = [...accessories, ...boots, ...wings, ...hooks];
