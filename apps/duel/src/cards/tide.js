/**
 * Tide (T): the Currents. Tempo and control: evasive Glide creatures, bounce, counterspells, card draw, Peer,
 * looting, cost reduction, Snap creatures, temporary theft, copying, and "whenever you cast" payoffs.
 */

const OPP_CREATURES = {type: 'creature', controller: 'opp'};
const SPELLS_THAT_MATTER = {types: ['instant', 'ritual']};
const ANY_CREATURE_SPEC = {what: 'creature'};
const OPP_CREATURE_SPEC = {what: 'creature', filter: {controller: 'opp'}};
const MY_CREATURE_SPEC = {what: 'creature', filter: {controller: 'you'}};
const SPELL_SPEC = {what: 'spell'};
const DRAW = (n) => ({op: 'draw', who: 'you', n});
const LOOT = [DRAW(1), {op: 'discard', who: 'you', n: 1}];
/** Effect ops of a temporary theft: control until end of turn, untap, and give Rush. */
const BORROW = [{op: 'control', sel: 't0', until: 'eot'}, {op: 'untap', sel: 't0'}, {op: 'continuous', sel: 't0', kw: ['rush'], until: 'eot'}];
/** Equip ability shared by all Tide Gear: pay the cost at sorcery speed to attach to a creature you control. */
const equip = (mana) => ({type: 'activated', timing: 'sorcery', cost: {mana}, targets: [MY_CREATURE_SPEC], effect: [{op: 'attach', sel: 'self', to: 't0'}]});

/** Flavor lines for cards that do not carry their own, by short id. */
const FLAVOR = {
  spindrift_skua: 'The gulls call it a thief. The gulls are right.',
  tidepool_crab: 'Small house, thick walls.',
  wave_shaman: 'He asks the sea for a favour and the sea obliges.',
  glide_rider: 'Light as foam, twice as rude.',
  undertow_orca: 'It pulls the fleet apart one boat at a time.',
  reef_whale: 'The reef grew on her back, not the other way around.',
  wave_back: 'The tide never says no. It says later.',
  deep_study: 'Down there the questions are older than the answers.',
  sapped: 'Strong arms mean little when the water is in them.',
  tide_lamp: 'It burns blue and never needs oil.',
  gale_sail: 'A scrap of sail and a good wind.',
  sky_current: 'Small things ride the high air for free.',
};

/**
 * Pure function. A Tide card of any type, with the `tide_` id prefix.
 *
 * @param {string} type - card type
 * @param {string} id - short id, without prefix
 * @param {string} name
 * @param {string} cost - cost string such as '1T'
 * @param {string} rarity
 * @param {object} [rest] - any other card fields
 * @returns {object} card data
 * @example card('instant', 'wave_back', 'Wave Back', 'T', 'common').id // 'tide_wave_back'
 */
const card = (type, id, name, cost, rarity, rest = {}) => ({id: 'tide_' + id, name, faction: 'T', type, cost, rarity, ...(FLAVOR[id] ? {flavor: FLAVOR[id]} : {}), ...rest});

/**
 * Pure function. A Tide creature card.
 *
 * @example creature('reef_skua', 'Reef Skua', '1T', 2, 1, 'common', ['Skua']).pow // 2
 */
const creature = (id, name, cost, pow, tou, rarity, subtypes, rest = {}) => card('creature', id, name, cost, rarity, {pow, tou, subtypes, ...rest});

export const CARDS = [
  // ---- Creatures: cost 1
  creature('spindrift_skua', 'Spindrift Skua', 'T', 1, 1, 'common', ['Skua'], {kw: ['glide']}),
  creature('dock_seal', 'Dock Seal', 'T', 1, 2, 'common', ['Seal'], {kw: ['peer:1'], flavor: 'It watches the water so you do not have to.'}),
  creature('inkling', 'Inkling', 'T', 1, 1, 'uncommon', ['Squid'], {abilities: [{type: 'trigger', on: 'dies', effect: [DRAW(1)]}]}),

  // ---- Creatures: cost 2
  creature('reef_skua', 'Reef Skua', '1T', 2, 1, 'common', ['Skua'], {kw: ['glide']}),
  creature('quick_eel', 'Quick Eel', '1T', 2, 1, 'uncommon', ['Eel'], {kw: ['snap']}),
  creature('tidepool_crab', 'Tidepool Crab', '1T', 1, 3, 'common', ['Crab'], {kw: ['skywatch']}),
  creature('rummage_seal', 'Rummage Seal', '1T', 2, 1, 'common', ['Seal'], {abilities: [{type: 'trigger', on: 'etb', effect: LOOT}]}),
  creature('pearl_diver', 'Pearl Diver', '1T', 1, 1, 'common', ['Crab'], {abilities: [{type: 'trigger', on: 'etb', effect: [DRAW(1)]}]}),
  creature('silent_eel', 'Silent Eel', '1T', 1, 2, 'uncommon', ['Eel'], {kw: ['slip'], flavor: 'No one ever hears it arrive.'}),
  creature('shoal_steward', 'Shoal Steward', '1T', 2, 2, 'uncommon', ['Crab'], {abilities: [{type: 'costmod', who: 'you', filter: {type: 'creature'}, reduce: 1}]}),

  // ---- Creatures: cost 3
  creature('gale_skua', 'Gale Skua', '2T', 3, 2, 'common', ['Skua'], {kw: ['glide']}),
  creature('wave_shaman', 'Wave Shaman', '2T', 2, 2, 'common', ['Shaman'], {abilities: [{type: 'trigger', on: 'etb', targets: [ANY_CREATURE_SPEC], effect: [{op: 'bounce', sel: 't0'}]}]}),
  creature('surge_acolyte', 'Surge Acolyte', '2T', 1, 3, 'common', ['Shaman'], {
    abilities: [{type: 'trigger', on: 'cast', subject: SPELLS_THAT_MATTER, effect: [{op: 'pump', to: 'self', pow: 2, tou: 0}]}],
  }),
  creature('haze_spirit', 'Haze Spirit', '2T', 1, 2, 'uncommon', ['Spirit'], {kw: ['glide', 'veil']}),
  creature('current_rider', 'Current Rider', '2T', 2, 3, 'common', ['Seal'], {kw: ['skywatch']}),
  creature('ambush_squid', 'Ambush Squid', '2T', 2, 3, 'common', ['Squid'], {kw: ['snap'], flavor: 'Nothing was there. Then it was.'}),

  // ---- Creatures: cost 4
  creature('undertow_orca', 'Undertow Orca', '3T', 3, 3, 'uncommon', ['Orca'], {
    abilities: [{type: 'trigger', on: 'attacks', targets: [OPP_CREATURE_SPEC], effect: [{op: 'tap', sel: 't0'}]}],
  }),
  creature('mind_thief_skua', 'Mind Thief Skua', '3T', 2, 2, 'rare', ['Skua'], {
    kw: ['glide'],
    abilities: [{type: 'trigger', on: 'dealsDamage', toPlayer: true, effect: [DRAW(1)]}],
    flavor: 'It takes more than fish.',
  }),
  creature('glide_rider', 'Glide Rider', '3T', 3, 3, 'common', ['Skua'], {kw: ['glide']}),
  creature('shapeshift_squid', 'Shapeshift Squid', '3T', 1, 1, 'rare', ['Squid'], {
    abilities: [{type: 'trigger', on: 'etb', targets: [{what: 'creature', filter: {other: true}}], effect: [{op: 'becomeCopy', sel: 'self', of: 't0'}]}],
  }),
  creature('thought_eel', 'Thought Eel', '3T', 2, 3, 'common', ['Eel'], {abilities: [{type: 'trigger', on: 'draw', effect: [{op: 'pump', to: 'self', pow: 1, tou: 0}]}]}),

  // ---- Creatures: cost 5 and up
  creature('hijack_orca', 'Hijack Orca', '3TT', 4, 4, 'rare', ['Orca'], {abilities: [{type: 'trigger', on: 'etb', targets: [OPP_CREATURE_SPEC], effect: BORROW}]}),
  creature('tide_oracle', 'Tide Oracle', '3TT', 3, 5, 'rare', ['Elder'], {abilities: [{type: 'activated', cost: {mana: '1T', tap: true}, effect: LOOT}]}),
  creature('reef_whale', 'Reef Whale', '4T', 4, 5, 'uncommon', ['Whale'], {kw: ['skywatch']}),
  creature('skimming_wyrm', 'Skimming Wyrm', '4TT', 5, 5, 'rare', ['Wyrm'], {kw: ['glide'], flavor: 'Its shadow crosses the harbour before its voice does.'}),
  creature('storm_whale', 'Storm Whale', '5T', 6, 6, 'uncommon', ['Whale'], {kw: ['snap']}),
  creature('maelstrom_leviathan', 'Maelstrom Leviathan', '5TT', 7, 7, 'mythic', ['Whale', 'Elder'], {
    abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'bounce', sel: {all: {type: 'creature', other: true}}}]}],
    flavor: 'When it surfaces, the sea takes everything else back.',
  }),

  // ---- Instants
  card('instant', 'wave_back', 'Wave Back', 'T', 'common', {targets: [ANY_CREATURE_SPEC], effect: [{op: 'bounce', sel: 't0'}]}),
  card('instant', 'slow_current', 'Slow Current', 'T', 'common', {targets: [SPELL_SPEC], effect: [{op: 'counterUnless', sel: 't0', pay: 2}]}),
  card('instant', 'stalling_tide', 'Stalling Tide', '1T', 'uncommon', {targets: [SPELL_SPEC], effect: [{op: 'counterUnless', sel: 't0', pay: 3}]}),
  card('instant', 'still_water', 'Still Water', '1TT', 'uncommon', {targets: [SPELL_SPEC], effect: [{op: 'counter', sel: 't0'}], flavor: 'Not a ripple. Not a sound.'}),
  card('instant', 'lull', 'Lull', '1T', 'common', {targets: [{what: 'spell', filter: {cmcMin: 4}}], effect: [{op: 'counter', sel: 't0'}]}),
  card('instant', 'cut_short', 'Cut Short', 'T', 'common', {targets: [{what: 'spell', filter: {cmcMax: 2}}], effect: [{op: 'counter', sel: 't0'}]}),
  card('instant', 'quick_rummage', 'Quick Rummage', 'T', 'common', {effect: LOOT}),
  card('instant', 'stilling_wave', 'Stilling Wave', 'T', 'common', {targets: [ANY_CREATURE_SPEC], effect: [{op: 'tap', sel: 't0'}]}),
  card('instant', 'slip_away', 'Slip Away', '1T', 'common', {targets: [MY_CREATURE_SPEC], effect: [{op: 'bounce', sel: 't0'}, DRAW(1)]}),
  card('instant', 'three_currents', 'Three Currents', '1T', 'uncommon', {
    modes: [
      {label: 'Bounce', targets: [ANY_CREATURE_SPEC], effect: [{op: 'bounce', sel: 't0'}]},
      {label: 'Draw', effect: [DRAW(1)]},
      {label: 'Tap', targets: [OPP_CREATURE_SPEC], effect: [{op: 'tap', sel: 't0'}]},
    ],
  }),
  card('instant', 'undertow', 'Undertow', '1T', 'common', {
    kicker: {cost: '2'},
    targets: [OPP_CREATURE_SPEC],
    effect: [{op: 'bounce', sel: 't0'}, {op: 'if', cond: {kicked: true}, then: [DRAW(1)]}],
  }),
  card('instant', 'echo_shape', 'Echo Shape', '2T', 'rare', {
    targets: [MY_CREATURE_SPEC, OPP_CREATURE_SPEC],
    effect: [{op: 'becomeCopy', sel: 't0', of: 't1'}],
  }),
  card('instant', 'sink_to_the_bottom', 'Sink to the Bottom', '3T', 'rare', {targets: [{what: 'creature', filter: {token: false}}], effect: [{op: 'tuck', sel: 't0', pos: 'bottom'}]}),
  card('instant', 'mist_cloak', 'Mist Cloak', 'T', 'common', {targets: [MY_CREATURE_SPEC], effect: [{op: 'grant', sel: 't0', kw: ['veil']}], flavor: 'Gone before the hook lands.'}),

  // ---- Rituals
  card('ritual', 'deep_study', 'Deep Study', '2T', 'common', {effect: [DRAW(2)]}),
  card('ritual', 'chart_the_deep', 'Chart the Deep', '1T', 'common', {effect: [{op: 'scry', n: 3}, DRAW(1)]}),
  card('ritual', 'scout_the_deep', 'Scout the Deep', '1T', 'common', {effect: [{op: 'dig', n: 4, filter: {type: 'creature'}, count: 1, to: 'hand', rest: 'bottom'}]}),
  card('ritual', 'gather_wisdom', 'Gather Wisdom', '3T', 'uncommon', {effect: [DRAW(3), {op: 'discard', who: 'you', n: 2}]}),
  card('ritual', 'study_the_tides', 'Study the Tides', '2T', 'uncommon', {effect: [{op: 'tutor', filter: {type: 'instant'}, to: 'hand'}]}),
  card('ritual', 'sea_plunder', 'Sea Plunder', '3T', 'uncommon', {
    targets: [OPP_CREATURE_SPEC],
    effect: [...BORROW, {op: 'delayed', when: 'end', effect: [{op: 'sacrifice', sel: 't0'}]}],
    flavor: 'Take what you need. Leave nothing floating.',
  }),
  card('ritual', 'whirlpool', 'Whirlpool', '3T', 'rare', {effect: [{op: 'bounce', sel: {all: {type: 'creature'}}}]}),
  card('ritual', 'rolling_wave', 'Rolling Wave', '4T', 'rare', {effect: [{op: 'bounce', sel: {all: OPP_CREATURES}}]}),
  card('ritual', 'lure_away', 'Lure Away', '3TT', 'rare', {targets: [OPP_CREATURE_SPEC], effect: [{op: 'control', sel: 't0', until: 'forever'}]}),
  card('ritual', 'overflow', 'Overflow', 'XT', 'rare', {effect: [DRAW({x: 1})]}),
  card('ritual', 'second_tide', 'Second Tide', '4TT', 'mythic', {effect: [{op: 'extraTurn'}], flavor: 'The water comes back. So do you.'}),

  // ---- Enchantments (two Auras and global effects)
  card('enchantment', 'sapped', 'Sapped', '2T', 'common', {
    subtypes: ['Aura'],
    attach: {what: 'creature', filter: {controller: 'opp'}},
    abilities: [{type: 'static', affects: 'attached', lose: true, setPow: 1, setTou: 1}],
  }),
  card('enchantment', 'wind_mantle', 'Wind Mantle', '1T', 'common', {
    subtypes: ['Aura'],
    attach: {what: 'creature', filter: {controller: 'you'}},
    abilities: [{type: 'static', affects: 'attached', pow: 1, tou: 0, kw: ['glide']}],
  }),
  card('enchantment', 'spell_current', 'Spell Current', '2T', 'uncommon', {abilities: [{type: 'costmod', who: 'you', filter: SPELLS_THAT_MATTER, reduce: 1}]}),
  card('enchantment', 'brackish_water', 'Brackish Water', '2T', 'uncommon', {abilities: [{type: 'costmod', who: 'opp', filter: {}, add: 1}]}),
  card('enchantment', 'rummaging_shoal', 'Rummaging Shoal', '2T', 'rare', {abilities: [{type: 'trigger', on: 'cast', effect: [{op: 'may', do: LOOT}]}]}),
  card('enchantment', 'sky_current', 'Sky Current', '2T', 'uncommon', {abilities: [{type: 'static', affects: {type: 'creature', controller: 'you', powMax: 2}, kw: ['glide']}]}),
  card('enchantment', 'hush_of_the_deep', 'Hush of the Deep', '2TT', 'rare', {abilities: [{type: 'restrict', who: 'opp', what: 'cast', filter: {type: 'instant'}}]}),
  card('enchantment', 'moonlit_reservoir', 'Moonlit Reservoir', '4T', 'mythic', {
    abilities: [
      {type: 'trigger', on: 'step', step: 'upkeep', whose: 'you', effect: [DRAW(1)]},
      {type: 'costmod', who: 'you', filter: SPELLS_THAT_MATTER, reduce: 1},
    ],
    flavor: 'The moon fills it. The Currents drink.',
  }),

  // ---- Relics (two Gear)
  card('relic', 'tide_lamp', 'Tide Lamp', '1T', 'common', {abilities: [{type: 'activated', cost: {tap: true}, effect: [{op: 'scry', n: 1}]}]}),
  card('relic', 'gale_sail', 'Gale Sail', '1T', 'common', {subtypes: ['Gear'], abilities: [{type: 'static', affects: 'attached', pow: 0, tou: 1, kw: ['glide']}, equip('1')]}),
  card('relic', 'mirror_shell', 'Mirror Shell', '2T', 'uncommon', {subtypes: ['Gear'], abilities: [{type: 'static', affects: 'attached', pow: 1, tou: 1, kw: ['veil']}, equip('2')]}),
  card('relic', 'dream_pearl', 'Dream Pearl', '2T', 'uncommon', {abilities: [{type: 'activated', cost: {mana: '1', tap: true}, effect: LOOT}]}),
  card('relic', 'storm_conch', 'Storm Conch', '3T', 'rare', {
    abilities: [{type: 'trigger', on: 'cast', subject: SPELLS_THAT_MATTER, targets: [OPP_CREATURE_SPEC], effect: [{op: 'tap', sel: 't0'}]}],
  }),
];
