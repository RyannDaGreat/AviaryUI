/**
 * The prebuilt decks of Penguin Duel: seventeen 40-card decks, at least two for each strategy (aggro, tempo, control,
 * midrange, combo, ramp) and at least two for each faction as the main colour. Lists were tuned with AI-vs-AI round
 * robins (every pair, both seats, medium AI) until every deck won between about 35% and 65% of its games.
 *
 * `STARTER` is the deck for a first game; `SPECTATE_PAIR` is two strong decks of different strategies for an AI-vs-AI match.
 * Deck data is plain: `{id, name, strategy, blurb, colors, cards}` with `cards` a flat array of card ids.
 */

/**
 * Pure function. Expands a compact deck list into a flat array of card ids with repeats.
 *
 * @param {string[]} lines - entries of the form "<count> <card id>"
 * @returns {string[]} card ids, one per copy
 *
 * @example expandDeck(['2 frost_needle_beak', '1 spring_F']) // ['frost_needle_beak', 'frost_needle_beak', 'spring_F']
 */
export function expandDeck(lines) {
  return lines.flatMap((line) => {
    const [count, id] = line.split(' ');
    return Array(+count).fill(id);
  });
}

/** The prebuilt decks, in display order. Each deck's `cards` is built with `expandDeck`. */
export const PREBUILT = [
  {
    id: 'rockhopper-raiders', name: 'Rockhopper Raiders', strategy: 'aggro', colors: ['E'], blurb: 'Cheap Penguins and burn race the opponent from the first turn. Attack every turn, keep your Rally Penguins together so each attacker hits harder, and aim burn at the opponent once they are low.',
    cards: expandDeck([
      '4 ember_rockhopper_recruit', '2 ember_tinderling', '3 ember_scorch_imp', '3 ember_rockhopper_bard', '2 ember_charging_salamander',
      '3 ember_rockhopper_captain', '1 ember_queen_crestfire', '4 ember_flick_of_flame', '2 ember_magma_lash',
      '16 spring_E',
    ]),
  },
  {
    id: 'cinderfang-pack', name: 'Cinderfang Pack', strategy: 'aggro', colors: ['A', 'E'], blurb: 'Fast Imps hit early, and Bloodfire Imp and Pyrelord of Ruin turn trades into damage. Make the opponent discard with Cutpurse Imp, trade freely, and finish with Flick of Flame and Searing Siphon.',
    cards: expandDeck([
      '4 gold_bloodfire_imp', '3 abyss_frenzied_imp', '1 abyss_dread_eel', '3 abyss_cutpurse_imp',
      '2 ember_charging_salamander', '3 ember_caldera_salamander', '2 gold_pyrelord_of_ruin', '3 ember_flick_of_flame', '2 gold_searing_siphon', '1 ember_magma_lash',
      '7 spring_A', '7 spring_E', '2 neutral_smoking_fissure',
    ]),
  },
  {
    id: 'lancers-of-the-floe', name: 'Lancers of the Floe', strategy: 'aggro', colors: ['F', 'E'], blurb: 'Lance creatures deal damage first, so most blockers die before they can hit back. Attack early, put a Rimeguard Pike on a Lance creature, and burn the last few points of life.',
    cards: expandDeck([
      '4 frost_needle_beak', '3 frost_rimeguard_duelist', '4 gold_frostfire_lancer', '3 frost_floe_lancer', '2 gold_sunrise_marshal',
      '3 frost_rimeguard_pike', '3 ember_flick_of_flame', '2 gold_hearth_flash',
      '7 spring_F', '4 spring_E', '3 neutral_steaming_floe', '2 neutral_penguin_hot_spring',
    ]),
  },
  {
    id: 'cinder-stampede', name: 'Cinder Stampede', strategy: 'aggro', colors: ['E', 'K'], blurb: 'Big, cheap Kelp and Ember creatures outmuscle the opponent from the third turn. Attack every turn, remove blockers with Flick of Flame and Magma Lash, and use Territorial Bear to win a fight when it enters.',
    cards: expandDeck([
      '4 gold_stampede_elk', '2 kelp_rooting_boar', '3 kelp_mossback_bear', '2 kelp_territorial_bear', '2 kelp_charging_elk', '3 kelp_thornback_boar',
      '3 gold_magmamoss_elemental', '2 ember_flick_of_flame', '2 ember_magma_lash', '1 gold_rend_and_roar',
      '8 spring_K', '5 spring_E', '3 neutral_cinder_thicket',
    ]),
  },
  {
    id: 'skua-squall', name: 'Skua Squall', strategy: 'tempo', colors: ['T', 'E'], blurb: 'Gliding Skuas can only be blocked by Glide or Skywatch creatures. Attack in the air every turn and use burn and bounce on the few creatures that can block them.',
    cards: expandDeck([
      '3 tide_reef_skua', '4 gold_waterspout_skua', '3 ember_dive_skua', '3 tide_gale_skua', '2 tide_mind_thief_skua',
      '2 ember_stormcrow_skua', '2 tide_wave_back', '3 ember_flick_of_flame', '2 ember_magma_lash',
      '6 spring_T', '6 spring_E', '4 neutral_boiling_lagoon',
    ]),
  },
  {
    id: 'floe-lock', name: 'Floe Lock', strategy: 'tempo', colors: ['F', 'T'], blurb: 'Frost creatures freeze blockers and Skyfloe Admiral gives your Penguins Glide. Lock down the best creature across the table with Sleet Weaver and Undertow Orca, attack past the rest, and finish with Skimming Wyrm.',
    cards: expandDeck([
      '4 gold_glacier_skater', '3 gold_sleet_weaver', '2 gold_skyfloe_admiral', '2 tide_skimming_wyrm', '3 tide_undertow_orca',
      '3 frost_packice_bear', '3 tide_glide_rider', '2 tide_gale_skua', '2 frost_floe_walker',
      '6 spring_F', '6 spring_T', '4 neutral_meltwater_shallows',
    ]),
  },
  {
    id: 'ink-and-dread', name: 'Ink and Dread', strategy: 'tempo', colors: ['T', 'A'], blurb: 'Dread creatures can only be blocked by Abyss creatures or relics, and Venom kills whatever it damages. Make the opponent discard with Ink Siphon Squid, then race with creatures they cannot block well.',
    cards: expandDeck([
      '3 abyss_dread_eel', '3 abyss_cutpurse_imp', '1 tide_silent_eel', '1 abyss_hollow_imp', '4 gold_undertow_wraith', '3 gold_ink_siphon_squid', '3 abyss_hex_imp',
      '1 abyss_venomfang_eel', '2 abyss_lure_angler', '1 abyss_crypt_elder', '2 abyss_sudden_chasm',
      '5 spring_T', '7 spring_A', '2 neutral_inkwell_deep', '2 neutral_soothsayers_shelf',
    ]),
  },
  {
    id: 'deepwater-lock', name: 'Deepwater Lock', strategy: 'control', colors: ['T'], blurb: 'Counter the spells that matter, bounce or sink what gets through, and win with big creatures once the opponent runs dry. Keep energy open for Still Water and Slow Current, and land Skimming Wyrm to close the game.',
    cards: expandDeck([
      '2 tide_tidepool_crab', '2 tide_wave_shaman', '2 tide_tide_oracle', '2 tide_reef_whale', '3 tide_skimming_wyrm', '1 tide_maelstrom_leviathan',
      '3 tide_still_water', '2 tide_slow_current', '2 tide_sink_to_the_bottom', '2 tide_deep_study', '1 tide_wave_back', '1 tide_lure_away',
      '17 spring_T',
    ]),
  },
  {
    id: 'cold-verdict', name: 'Cold Verdict', strategy: 'control', colors: ['F', 'A'], blurb: 'Walls and removal hold the ground while Mourning Matron and lifegain keep you healthy. Kill each real threat, keep your life total high, and win slowly with Crypt Elder, Gravechill Knight and Avalanche Wyrm.',
    cards: expandDeck([
      '2 frost_tusked_wall', '1 frost_permafrost_golem', '3 gold_mourning_matron', '2 abyss_crypt_elder', '1 frost_avalanche_wyrm', '2 gold_gravechill_knight', '2 frost_warm_huddle', '1 frost_frost_shell',
      '1 gold_hoarfrost_verdict', '2 abyss_sudden_chasm', '1 frost_wardens_verdict', '2 frost_frozen_sentinel', '1 frost_white_silence', '1 frost_ice_fisher', '1 frost_winter_priest',
      '8 spring_F', '5 spring_A', '4 neutral_hoarfrost_trench',
    ]),
  },
  {
    id: 'gravemoss-garden', name: 'Gravemoss Garden', strategy: 'midrange', colors: ['K', 'A'], blurb: 'Solid Kelp creatures grow and the dead come back: Gravemoss Crawler returns to your hand, and Grave Caller and Mire Titan bring back fallen creatures. Trade creatures freely, then let Corpse Garden and Rot and Renewal win the board.',
    cards: expandDeck([
      '3 kelp_frond_stalker', '3 gold_gravemoss_crawler', '3 abyss_venomfang_eel', '2 abyss_grave_caller', '3 kelp_mossback_bear',
      '2 kelp_territorial_bear', '2 gold_mire_titan', '2 gold_rot_and_renewal', '2 gold_corpse_garden', '2 abyss_sudden_chasm',
      '7 spring_K', '6 spring_A', '3 neutral_rotting_reef',
    ]),
  },
  {
    id: 'emperors-colony', name: "Emperor's Colony", strategy: 'midrange', colors: ['F'], blurb: 'A swarm of Penguins that grow together. Play a Penguin every turn, let Brood Nurse and Hatch make Chicks, and attack once Flock Marshal and Emperor of the Floe make your team bigger than their blockers.',
    cards: expandDeck([
      '3 frost_brood_warden', '2 frost_ice_fisher', '2 frost_huddling_penguin', '2 frost_warm_belly', '2 frost_flock_marshal', '2 frost_brood_nurse', '2 frost_fluffling',
      '1 frost_aurora_matriarch', '1 frost_emperor_of_the_floe', '2 frost_floe_walker', '1 frost_hatch', '1 frost_warm_huddle', '1 frost_down_coat', '1 frost_frost_shell',
      '17 spring_F',
    ]),
  },
  {
    id: 'thawing-grove', name: 'Thawing Grove', strategy: 'midrange', colors: ['K', 'F'], blurb: 'Turtles and Bears get bigger every time you gain life or reach your upkeep. Stay ahead on life, block with your big bodies, and use Winter Seed to boost the whole team for a final attack.',
    cards: expandDeck([
      '3 kelp_basking_turtle', '3 kelp_warm_spring_seal', '3 kelp_lifemoss_turtle', '3 gold_thawing_warden', '3 gold_snowbloom_bear',
      '2 kelp_sunwell_walrus', '2 kelp_mossback_bear', '2 gold_winter_seed', '2 kelp_bountiful_harvest',
      '8 spring_K', '5 spring_F', '4 neutral_frosted_kelpbed',
    ]),
  },
  {
    id: 'venom-court', name: 'Venom Court', strategy: 'midrange', colors: ['A'], blurb: 'Venom kills any creature it damages, so small Imps and Eels trade with the biggest creatures across the table. Block big attackers with Venom creatures, remove the rest with Sudden Chasm, and finish with Chasm Wyrm.',
    cards: expandDeck([
      '4 abyss_hollow_imp', '4 abyss_venomfang_eel', '3 abyss_marrow_drinker', '2 abyss_crypt_elder', '2 abyss_dirge_singer',
      '2 abyss_chasm_wyrm', '2 abyss_poisoned_water', '2 abyss_black_barb', '3 abyss_sudden_chasm',
      '16 spring_A',
    ]),
  },
  {
    id: 'drowned-crown', name: 'Drowned Crown', strategy: 'combo', colors: ['T', 'A'], blurb: 'Rummage Seal puts big creatures in your graveyard, and Raise the Drowned, Rise Again and Gravebound Titan bring them back for a fraction of the cost. Discard Chasm Wyrm and Bloodtide Leviathan on purpose, then return them as soon as you can.',
    cards: expandDeck([
      '4 tide_rummage_seal', '3 abyss_raise_the_drowned', '2 abyss_rise_again', '1 abyss_lure_angler',
      '3 abyss_gravebound_titan', '2 abyss_chasm_wyrm', '1 abyss_bloodtide_leviathan', '1 abyss_venomfang_eel', '1 tide_inkling',
      '3 abyss_grave_caller', '2 abyss_crypt_elder', '2 abyss_sudden_chasm',
      '5 spring_T', '8 spring_A', '2 neutral_inkwell_deep',
    ]),
  },
  {
    id: 'bone-choir', name: 'Bone Choir', strategy: 'combo', colors: ['A', 'E'], blurb: 'Creatures that hurt the opponent when they die turn every trade into damage. Trade early, keep Dirge Singer and Pyrelord of Ruin in play so each death counts for more, and use Revenant Knight to keep the cycle going.',
    cards: expandDeck([
      '3 abyss_mourning_wraith', '2 abyss_revenant_knight', '2 abyss_dirge_singer', '3 gold_bloodfire_imp',
      '2 gold_pyrelord_of_ruin', '3 ember_slag_golem', '2 abyss_marrow_drinker', '1 abyss_lure_angler', '1 abyss_crypt_elder', '2 ember_magma_lash', '1 gold_searing_siphon', '2 abyss_sudden_chasm',
      '8 spring_A', '5 spring_E', '3 neutral_smoking_fissure',
    ]),
  },
  {
    id: 'deep-roots', name: 'Deep Roots', strategy: 'ramp', colors: ['K'], blurb: 'Sporeling, Frond Scout and Grove Matron make extra energy so you cast five- and six-cost creatures early. Spend your first turns on mana creatures, hold small creatures back as blockers, and win with Everbloom Colossus and the other giants.',
    cards: expandDeck([
      '4 kelp_sporeling', '2 kelp_frond_scout', '2 kelp_grove_matron', '2 kelp_wayfinder_druid', '2 kelp_mossback_bear', '1 neutral_geode_hoard', '1 kelp_rooting_boar',
      '2 kelp_verdant_leviathan', '1 kelp_everbloom_colossus', '1 kelp_thornback_boar', '1 kelp_rootbound_colossus', '1 neutral_brineforged_titan', '1 kelp_greenhide_walrus',
      '3 kelp_growth_spurt', '1 kelp_bark_skin', '14 spring_K', '1 neutral_spent_geyser',
    ]),
  },
  {
    id: 'cataclysm-garden', name: 'Cataclysm Garden', strategy: 'ramp', colors: ['K', 'E'], blurb: 'Kelp mana creatures speed you toward Cataclysm Titan, Slagheap Colossus and Caldera Wyrm. Play mana creatures first, block with small creatures, and attack once a giant arrives.',
    cards: expandDeck([
      '4 kelp_sporeling', '2 kelp_frond_scout', '3 kelp_grove_matron', '1 kelp_wayfinder_druid', '1 neutral_geode_hoard', '2 kelp_mossback_bear', '3 ember_cataclysm_titan', '2 ember_caldera_wyrm',
      '2 ember_slagheap_colossus', '1 kelp_rooting_boar', '2 gold_magmamoss_elemental', '1 ember_vent_mother', '1 ember_pyroclastic_flow',
      '7 spring_K', '6 spring_E', '2 neutral_cinder_thicket',
    ]),
  },
];

/** Id of the deck recommended for a first game. */
export const STARTER = 'emperors-colony';

/** Ids of two strong decks with different strategies, for an AI-vs-AI demonstration game. */
export const SPECTATE_PAIR = ['lancers-of-the-floe', 'cold-verdict'];
