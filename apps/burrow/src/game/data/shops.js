/**
 * NPC shops. `stock` rows are `{item, price?, needs?: {tier, flag}}`; the price defaults to the item's value * 4.
 * `needs.tier` is the progression tier the player must have reached (T2 after Vigil, and so on) and `needs.flag` a world flag:
 * `beat_<boss>`, `night_seen`, `npc_count_2`, `npc_count_4` (that many NPCs live in town). A shop never sells an item of a higher tier than its gate.
 *
 * `unlock` says when the NPC moves in (the engine checks every key that is present): `tier`, `coins` (carried), `carry` (any of these items in the inventory),
 * `maxHp`, `npcs` (townspeople already living in town), `flag`.
 * The nurse heals for coins through the engine, so her stock stays empty.
 */

/** Stock row shorthand. */
const s = (item, needs) => (needs ? {item, needs} : {item});
const tier = n => ({tier: n});
const flag = f => ({flag: f});
const both = (n, f) => ({tier: n, flag: f});

export const SHOPS = {
  tinker: {
    unlock: {tier: 1, coins: 50},
    stock: [
      s("torch"), s("rope"), s("bomb"), s("empty_bucket"), s("copper_pick"), s("copper_axe"), s("copper_hammer"), s("miners_band"),
      s("ferrite_pick", flag("npc_count_2")), s("ferrite_axe", flag("npc_count_2")), s("silvane_pick", tier(2)), s("silvane_axe", tier(2)),
      s("sticky_bomb", tier(2)), s("dynamite", tier(2)), s("lodestone", tier(2)), s("aurel_pick", both(1, "night_seen")),
      s("builders_belt", flag("night_seen")),
    ],
  },
  herbalist: {
    unlock: {tier: 1, carry: ["sunpetal", "moonbloom", "bogcap", "frostbell", "glowcap"]},
    stock: [
      s("sunpetal"), s("moonbloom"), s("acorn"), s("bottle"), s("lesser_heal"), s("lesser_mana"), s("regen_potion"), s("swift_potion"),
      s("bogcap", flag("night_seen")), s("frostbell", flag("night_seen")), s("glowcap", flag("night_seen")), s("night_vision_potion", flag("night_seen")),
      s("heal_potion", tier(2)), s("mana_potion", tier(2)), s("gloomshade", tier(2)), s("endurance_potion", tier(2)),
      s("emberbud", tier(3)), s("greater_heal", tier(4)),
    ],
  },
  smith: {
    unlock: {tier: 1, carry: ["ferrite_bar"]},
    stock: [
      s("hazel_blade"), s("hazel_bow"), s("wood_arrow"), s("copper_sword"), s("copper_helm"), s("copper_body"), s("copper_greaves"), s("copper_bar"),
      s("ferrite_sabre", flag("npc_count_2")), s("ferrite_helm", flag("npc_count_2")), s("ferrite_body", flag("npc_count_2")), s("ferrite_greaves", flag("npc_count_2")),
      s("ferrite_arrow", flag("npc_count_2")), s("ferrite_bar", flag("npc_count_2")), s("silvane_rapier", flag("night_seen")), s("aurel_claymore", flag("night_seen")),
      s("gloom_blade", tier(2)), s("gloom_helm", tier(2)), s("gloom_body", tier(2)), s("gloom_greaves", tier(2)),
    ],
  },
  nurse: {unlock: {tier: 1, maxHp: 120}, stock: []},
  trader: {
    unlock: {tier: 1, npcs: 4},
    stock: [
      s("torch"), s("wood_platform"), s("stone_platform"), s("glass"), s("stone_brick"), s("clay_brick"), s("chest"), s("door"), s("chair"), s("table"), s("bed"),
      s("candle"), s("lantern"), s("hazel_wall"), s("stone_brick_wall"), s("banner"), s("painting"),
      s("frost_torch", flag("night_seen")), s("mire_torch", flag("night_seen")), s("crystal_torch", tier(2)),
    ],
  },
  wanderer: {
    unlock: {tier: 2, flag: "beat_vigil"},
    stock: [
      s("silvane_grapple", tier(2)), s("gloom_twinhook", tier(2)), s("finch_wings", tier(2)), s("swiftfoot_boots", tier(2)), s("cloudstep_sandals", tier(2)),
      s("recall_potion", tier(2)), s("featherfoot_charm", tier(2)), s("springband", tier(2)),
      s("comet_anchor", both(3, "beat_tunnelmaw")), s("galewings", both(3, "beat_tunnelmaw")), s("clockwork_boots", both(3, "beat_tunnelmaw")),
      s("stinger_hook", both(4, "beat_amberwing")), s("honeycomb_wings", both(4, "beat_amberwing")),
      s("rimeclaw", both(5, "beat_rimeheart")), s("rimeplume_wings", both(5, "beat_rimeheart")), s("rime_skates", both(5, "beat_rimeheart")),
      s("cog_grapnel", both(6, "beat_gearwright")), s("clockwork_wings", both(6, "beat_gearwright")),
      s("ember_chain", both(7, "beat_pyrrhos")), s("phoenix_wings", both(7, "beat_pyrrhos")),
    ],
  },
  gunner: {
    unlock: {tier: 3, flag: "beat_tunnelmaw"},
    stock: [
      s("flintlock", tier(3)), s("dusk_pistol", tier(3)), s("blunderbuss", tier(3)), s("flint_pellet", tier(3)), s("ferrite_shot", tier(3)), s("gloom_shot", tier(3)),
      s("gunpowder", tier(3)), s("cometlance_rifle", tier(3)), s("chitin_repeater", tier(3)), s("comet_round", tier(3)), s("blast_round", tier(3)),
      s("hornet_smg", tier(4)), s("queens_scatter", tier(4)), s("honey_round", tier(4)),
      s("rime_carbine", tier(5)), s("icicle_scatter", tier(5)), s("rime_round", tier(5)),
      s("rivet_gun", tier(6)), s("cog_round", tier(6)), s("ember_revolver", tier(7)),
    ],
  },
  wizard: {
    unlock: {tier: 4, flag: "beat_amberwing"},
    stock: [
      s("spark_wand", tier(4)), s("amethyst_staff", tier(4)), s("sapphire_staff", tier(4)), s("ruby_staff", tier(4)), s("spark_primer", tier(4)), s("frostleaf_tome", tier(4)),
      s("gloom_staff", tier(4)), s("gloom_codex", tier(4)), s("starflower_pendant", tier(4)), s("sage_ring", tier(4)), s("greater_mana", tier(4)),
      s("cometcaller", tier(4)), s("starbound_tome", tier(4)), s("spellweaver_ring", tier(4)),
      s("waxwand", tier(4)), s("hive_grimoire", tier(4)),
      s("rimecaller", tier(5)), s("frostbound_tome", tier(5)), s("arcgear_staff", tier(6)), s("cinderstaff", tier(7)),
    ],
  },
  mechanic: {
    unlock: {tier: 6, flag: "beat_gearwright"},
    stock: [
      s("gunpowder", tier(6)), s("cog_arrow", tier(6)), s("cog_round", tier(6)), s("cogblade", tier(6)), s("sawtooth", tier(6)), s("cog_lance", tier(6)),
      s("cogsaw_top", tier(6)), s("sawstars", tier(6)), s("cogstring", tier(6)), s("gearspark_wand", tier(6)), s("gear_remote", tier(6)), s("gearheart", tier(6)),
      s("magmaband", tier(6)), s("cog_plate", tier(6)), s("cog_drill", both(6, "night_seen")),
    ],
  },
  brewer: {
    unlock: {tier: 7, flag: "beat_pyrrhos"},
    stock: [
      s("greater_heal", tier(7)), s("super_heal", tier(7)), s("greater_mana", tier(7)), s("super_mana", tier(7)), s("lavaproof_potion", tier(7)), s("wrath_potion", tier(7)),
      s("rage_potion", tier(7)), s("lifeforce_potion", tier(7)), s("endurance_potion", tier(7)), s("hunter_potion", tier(7)), s("ironskin_potion", tier(7)),
      s("regen_potion", tier(7)), s("magic_power_potion", tier(7)), s("archery_potion", tier(7)), s("thornskin_potion", tier(7)), s("skyfuel_potion", tier(7)),
      s("tidewalk_potion", tier(7)), s("purity_potion", tier(7)), s("clarity_potion", tier(7)), s("heartreach_potion", tier(7)),
    ],
  },
};
