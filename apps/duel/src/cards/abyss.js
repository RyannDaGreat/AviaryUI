/**
 * Abyss (A): the Hollow. Attrition and control: removal (destroy, edict, -1/-1 counters), discard, drain,
 * Venom and Dread creatures, sacrifice engines and payoffs, graveyard recursion, mill, big late bombs, and
 * life-payment costs.
 */

const OPP_CREATURES = {type: 'creature', controller: 'opp'};
const ANY_CREATURES = {type: 'creature'};
const OPP_CREATURE_SPEC = {what: 'creature', filter: {controller: 'opp'}};
const MY_CREATURE_SPEC = {what: 'creature', filter: {controller: 'you'}};
const ANY_CREATURE_SPEC = {what: 'creature'};
/** Target spec for a creature card in your own graveyard. */
const MY_GRAVE_CREATURE_SPEC = {what: 'gy', filter: {type: 'creature'}, owner: 'you'};
const OPP_DISCARD_CHOSEN = {op: 'discard', who: 'opp', n: 1, chooser: 'you'};
const DRAIN = (n) => [{op: 'lose', who: 'opp', n}, {op: 'gain', who: 'you', n}];
const SAC_OTHER_CREATURE = {sac: {filter: {type: 'creature', other: true}}};
/** Equip ability shared by all Abyss Gear: pay the cost at sorcery speed to attach to a creature you control. */
const equip = (mana) => ({type: 'activated', timing: 'sorcery', cost: {mana}, targets: [MY_CREATURE_SPEC], effect: [{op: 'attach', sel: 'self', to: 't0'}]});

/** Flavor lines for cards that do not carry their own, by short id. */
const FLAVOR = {
  dregling: 'Even crumbs bite.',
  venomfang_eel: 'One bite, no argument.',
  cutpurse_imp: 'It takes what you were saving for later.',
  dread_eel: 'You never see it from the front.',
  grave_caller: 'Ask politely. They answer.',
  mourning_wraith: 'It weeps for everyone, loudly, at the worst time.',
  silt_crab: 'It sifts the mud for what the sea kept.',
  sudden_chasm: 'The floor was fine a moment ago.',
  withering_touch: 'A cold hand on a warm neck.',
  drink_deep: 'The Hollow is always thirsty.',
  black_barb: 'The point is the poison.',
  hollow_urn: 'Ashes with a grudge.',
};

/**
 * Pure function. An Abyss card of any type, with the `abyss_` id prefix.
 *
 * @param {string} type - card type
 * @param {string} id - short id, without prefix
 * @param {string} name
 * @param {string} cost - cost string such as '1A'
 * @param {string} rarity
 * @param {object} [rest] - any other card fields
 * @returns {object} card data
 * @example card('instant', 'venom_coat', 'Venom Coat', 'A', 'common').id // 'abyss_venom_coat'
 */
const card = (type, id, name, cost, rarity, rest = {}) => ({id: 'abyss_' + id, name, faction: 'A', type, cost, rarity, ...(FLAVOR[id] ? {flavor: FLAVOR[id]} : {}), ...rest});

/**
 * Pure function. An Abyss creature card.
 *
 * @example creature('hollow_imp', 'Hollow Imp', 'A', 1, 1, 'common', ['Imp']).subtypes // ['Imp']
 */
const creature = (id, name, cost, pow, tou, rarity, subtypes, rest = {}) => card('creature', id, name, cost, rarity, {pow, tou, subtypes, ...rest});

export const CARDS = [
  // ---- Creatures: cost 1
  creature('hollow_imp', 'Hollow Imp', 'A', 1, 1, 'common', ['Imp'], {kw: ['venom'], flavor: 'Small teeth. Long memory.'}),
  creature('dregling', 'Dregling', 'A', 1, 1, 'common', ['Krill'], {abilities: [{type: 'trigger', on: 'dies', effect: [{op: 'lose', who: 'opp', n: 1}]}]}),
  creature('scavenger_skua', 'Scavenger Skua', 'A', 1, 1, 'uncommon', ['Skua'], {
    abilities: [{type: 'trigger', on: 'dealsDamage', toPlayer: true, effect: [{op: 'discard', who: 'opp', n: 1}]}],
  }),

  // ---- Creatures: cost 2
  creature('cutpurse_imp', 'Cutpurse Imp', '1A', 2, 1, 'common', ['Imp'], {abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'discard', who: 'opp', n: 1}]}]}),
  creature('leech_eel', 'Leech Eel', '1A', 1, 2, 'common', ['Eel'], {kw: ['siphon:1']}),
  creature('carrion_skua', 'Carrion Skua', '1A', 1, 1, 'uncommon', ['Skua'], {
    abilities: [{type: 'trigger', on: 'dies', subject: {type: 'creature', other: true}, effect: [{op: 'counters', sel: 'self', kind: 'p1', n: 1}]}],
  }),
  creature('dread_eel', 'Dread Eel', '1A', 2, 1, 'common', ['Eel'], {kw: ['dread']}),
  creature('frenzied_imp', 'Frenzied Imp', '1A', 3, 1, 'common', ['Imp'], {kw: ['reckless']}),

  // ---- Creatures: cost 3
  creature('venomfang_eel', 'Venomfang Eel', '2A', 2, 2, 'common', ['Eel'], {kw: ['venom']}),
  creature('bone_broker', 'Bone Broker', '2A', 1, 3, 'uncommon', ['Shaman'], {
    abilities: [{type: 'activated', cost: SAC_OTHER_CREATURE, effect: [{op: 'draw', who: 'you', n: 1}]}],
  }),
  creature('grave_caller', 'Grave Caller', '2A', 2, 2, 'common', ['Shaman'], {
    abilities: [{type: 'trigger', on: 'etb', targets: [MY_GRAVE_CREATURE_SPEC], effect: [{op: 'return', sel: 't0', zone: 'hand'}]}],
  }),
  creature('hollow_wolf', 'Hollow Wolf', '2A', 3, 3, 'common', ['Wolf'], {abilities: [{type: 'trigger', on: 'attacks', effect: [{op: 'lose', who: 'you', n: 1}]}]}),
  creature('hex_imp', 'Hex Imp', '2A', 2, 2, 'uncommon', ['Imp'], {kw: ['dread']}),
  creature('blood_imp', 'Blood Imp', '2A', 2, 2, 'common', ['Imp'], {abilities: [{type: 'activated', cost: {life: 2}, effect: [{op: 'pump', to: 'self', pow: 2, tou: 0}]}]}),
  creature('mourning_wraith', 'Mourning Wraith', '2A', 1, 3, 'common', ['Spirit'], {abilities: [{type: 'trigger', on: 'dies', effect: [{op: 'lose', who: 'opp', n: 2}]}]}),
  creature('silt_crab', 'Silt Crab', '2A', 2, 2, 'common', ['Crab'], {abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'mill', who: 'opp', n: 3}]}]}),

  // ---- Creatures: cost 4
  creature('crypt_elder', 'Crypt Elder', '3A', 3, 3, 'rare', ['Elder'], {
    abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'sacrifice', who: 'opp', filter: {type: 'creature'}, n: 1}]}],
    flavor: 'Take one. He is in no hurry about which.',
  }),
  creature('marrow_drinker', 'Marrow Drinker', '3A', 3, 3, 'uncommon', ['Wolf'], {kw: ['siphon:2']}),
  creature('dirge_singer', 'Dirge Singer', '3A', 2, 4, 'rare', ['Spirit'], {
    abilities: [{type: 'trigger', on: 'dies', subject: {type: 'creature', controller: 'you', other: true}, effect: [{op: 'lose', who: 'opp', n: 1}]}],
  }),
  creature('revenant_knight', 'Revenant Knight', '3A', 3, 3, 'uncommon', ['Knight'], {kw: ['revive:2A'], flavor: 'Death is a delay, not a rule.'}),
  creature('lure_angler', 'Lure Angler', '3A', 3, 3, 'uncommon', ['Eel'], {kw: ['dread'], flavor: 'The light is the only friendly thing down here.'}),

  // ---- Creatures: cost 5 and up
  creature('creeping_rot_squid', 'Creeping Rot Squid', '4A', 3, 3, 'rare', ['Squid'], {
    abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'counters', sel: {all: OPP_CREATURES}, kind: 'm1', n: 1}]}],
  }),
  creature('gravebound_titan', 'Gravebound Titan', '3AA', 5, 5, 'rare', ['Golem'], {
    abilities: [{type: 'trigger', on: 'etb', targets: [MY_GRAVE_CREATURE_SPEC], effect: [{op: 'return', sel: 't0', zone: 'battlefield'}]}],
  }),
  creature('chasm_wyrm', 'Chasm Wyrm', '5A', 6, 6, 'rare', ['Wyrm'], {kw: ['dread']}),
  creature('bloodtide_leviathan', 'Bloodtide Leviathan', '5A', 7, 7, 'rare', ['Wyrm'], {
    addCost: {life: 5},
    flavor: 'The Hollow does not give. It trades.',
  }),
  creature('sovereign_of_the_hollow', 'Sovereign of the Hollow', '4AA', 5, 5, 'mythic', ['Wyrm', 'Elder'], {
    abilities: [{type: 'trigger', on: 'dies', subject: ANY_CREATURES, effect: DRAIN(1)}],
    flavor: 'Every ending pays its toll.',
  }),

  // ---- Instants
  card('instant', 'sudden_chasm', 'Sudden Chasm', '2A', 'uncommon', {targets: [ANY_CREATURE_SPEC], effect: [{op: 'destroy', sel: 't0'}]}),
  card('instant', 'withering_touch', 'Withering Touch', '1A', 'common', {targets: [ANY_CREATURE_SPEC], effect: [{op: 'pump', to: 't0', pow: -2, tou: -2}]}),
  card('instant', 'creeping_decay', 'Creeping Decay', '1A', 'common', {targets: [ANY_CREATURE_SPEC], effect: [{op: 'counters', sel: 't0', kind: 'm1', n: 2}]}),
  card('instant', 'grim_bargain', 'Grim Bargain', 'A', 'common', {addCost: {sac: {filter: {type: 'creature'}}}, targets: [OPP_CREATURE_SPEC], effect: [{op: 'destroy', sel: 't0'}]}),
  card('instant', 'draining_touch', 'Draining Touch', '1A', 'common', {effect: DRAIN(2)}),
  card('instant', 'forced_offering', 'Forced Offering', '2A', 'uncommon', {effect: [{op: 'sacrifice', who: 'opp', filter: {type: 'creature'}, n: 1}]}),
  card('instant', 'grave_whisper', 'Grave Whisper', '1A', 'common', {targets: [MY_GRAVE_CREATURE_SPEC], effect: [{op: 'return', sel: 't0', zone: 'hand'}]}),
  card('instant', 'echoing_dread', 'Echoing Dread', '1A', 'uncommon', {effect: [OPP_DISCARD_CHOSEN], flashback: '4A'}),
  card('instant', 'venom_coat', 'Venom Coat', 'A', 'common', {targets: [MY_CREATURE_SPEC], effect: [{op: 'grant', sel: 't0', kw: ['venom']}]}),
  card('instant', 'shadow_dive', 'Shadow Dive', '1A', 'common', {targets: [MY_CREATURE_SPEC], effect: [{op: 'pump', to: 't0', pow: 1, tou: 1, kw: ['dread']}]}),
  card('instant', 'grave_dust', 'Grave Dust', '2A', 'uncommon', {effect: [{op: 'forEach', sel: {all: ANY_CREATURES}, do: [{op: 'pump', to: 'it', pow: -1, tou: -1}]}]}),
  card('instant', 'dark_wager', 'Dark Wager', 'A', 'uncommon', {addCost: {life: 3}, effect: [{op: 'draw', who: 'you', n: 2}]}),
  card('instant', 'rise_again', 'Rise Again', '3A', 'rare', {targets: [MY_GRAVE_CREATURE_SPEC], effect: [{op: 'return', sel: 't0', zone: 'battlefield'}]}),
  card('instant', 'bleed_out', 'Bleed Out', 'XA', 'rare', {effect: DRAIN({x: 1})}),

  // ---- Rituals
  card('ritual', 'hollow_tithe', 'Hollow Tithe', '1A', 'common', {effect: [OPP_DISCARD_CHOSEN]}),
  card('ritual', 'black_verdict', 'Black Verdict', '3A', 'common', {effect: [{op: 'sacrifice', who: 'opp', filter: {type: 'creature'}, n: 1}, {op: 'discard', who: 'opp', n: 1}]}),
  card('ritual', 'grave_dig', 'Grave Dig', '2A', 'common', {effect: [{op: 'dig', n: 5, filter: {type: 'creature'}, count: 1, to: 'hand', rest: 'graveyard'}]}),
  card('ritual', 'drink_deep', 'Drink Deep', '3A', 'common', {effect: DRAIN(4)}),
  card('ritual', 'silt_flood', 'Silt Flood', '2A', 'common', {effect: [{op: 'mill', who: 'opp', n: 6}]}),
  card('ritual', 'raise_the_drowned', 'Raise the Drowned', '3A', 'rare', {targets: [MY_GRAVE_CREATURE_SPEC], effect: [{op: 'return', sel: 't0', zone: 'battlefield'}]}),
  card('ritual', 'creeping_blight', 'Creeping Blight', '3A', 'uncommon', {effect: [{op: 'counters', sel: {all: ANY_CREATURES}, kind: 'm1', n: 1}]}),
  card('ritual', 'call_the_hungry', 'Call the Hungry', '2A', 'uncommon', {effect: [{op: 'tutor', filter: {type: 'creature'}, to: 'hand'}, {op: 'lose', who: 'you', n: 2}]}),
  card('ritual', 'pit_offering', 'Pit Offering', '1A', 'uncommon', {addCost: {sac: {filter: {type: 'creature'}}}, effect: [{op: 'draw', who: 'you', n: 2}]}),
  card('ritual', 'black_tide', 'Black Tide', '3AA', 'rare', {effect: [{op: 'destroy', sel: {all: ANY_CREATURES}}], flavor: 'It rises from below and leaves the floor bare.'}),
  card('ritual', 'ruin_their_hand', 'Ruin Their Hand', '4A', 'rare', {effect: [{op: 'discard', who: 'opp', n: 'all'}]}),
  card('ritual', 'the_hollow_opens', 'The Hollow Opens', '5AA', 'mythic', {
    effect: [{op: 'return', sel: {gy: {who: 'each', filter: ANY_CREATURES}}, zone: 'battlefield'}],
    flavor: 'Everything it ever swallowed walks out under new orders.',
  }),

  // ---- Enchantments (two Auras and global effects)
  card('enchantment', 'withering_brand', 'Withering Brand', '2A', 'common', {
    subtypes: ['Aura'],
    attach: {what: 'creature', filter: {controller: 'opp'}},
    abilities: [{type: 'static', affects: 'attached', pow: -3, tou: -3}],
  }),
  card('enchantment', 'fangs_of_the_pit', 'Fangs of the Pit', '2A', 'uncommon', {
    subtypes: ['Aura'],
    attach: {what: 'creature', filter: {controller: 'you'}},
    abilities: [{type: 'static', affects: 'attached', pow: 2, tou: 0, kw: ['venom']}],
  }),
  card('enchantment', 'bone_altar', 'Bone Altar', '2A', 'uncommon', {abilities: [{type: 'activated', cost: {sac: {filter: {type: 'creature'}}}, effect: DRAIN(2)}]}),
  card('enchantment', 'grave_fuel', 'Grave Fuel', '2A', 'common', {
    abilities: [{type: 'trigger', on: 'dies', subject: {type: 'creature', controller: 'you'}, targets: [MY_CREATURE_SPEC], effect: [{op: 'counters', sel: 't0', kind: 'p1', n: 1}]}],
  }),
  card('enchantment', 'slow_bleed', 'Slow Bleed', '2A', 'uncommon', {abilities: [{type: 'trigger', on: 'step', step: 'upkeep', whose: 'you', effect: DRAIN(1)}]}),
  card('enchantment', 'poisoned_water', 'Poisoned Water', '4A', 'rare', {abilities: [{type: 'static', affects: {type: 'creature', controller: 'you'}, kw: ['venom']}]}),
  card('enchantment', 'the_long_dark', 'The Long Dark', '4AA', 'mythic', {
    abilities: [{type: 'trigger', on: 'step', step: 'upkeep', whose: 'you', effect: [{op: 'draw', who: 'you', n: 1}, {op: 'lose', who: 'you', n: 1}]}],
    flavor: 'Knowledge is down here. It just costs something.',
  }),

  // ---- Relics (two Gear)
  card('relic', 'black_barb', 'Black Barb', '1A', 'common', {subtypes: ['Gear'], abilities: [{type: 'static', affects: 'attached', pow: 1, tou: 0, kw: ['venom']}, equip('2')]}),
  card('relic', 'leech_cloak', 'Leech Cloak', '2A', 'uncommon', {subtypes: ['Gear'], abilities: [{type: 'static', affects: 'attached', pow: 1, tou: 1, kw: ['warmth']}, equip('2')]}),
  card('relic', 'blood_chalice', 'Blood Chalice', '2A', 'uncommon', {abilities: [{type: 'activated', cost: {tap: true, life: 2}, effect: [{op: 'draw', who: 'you', n: 1}]}]}),
  card('relic', 'hollow_urn', 'Hollow Urn', '2A', 'common', {
    abilities: [{type: 'activated', cost: {mana: '2', tap: true}, targets: [MY_GRAVE_CREATURE_SPEC], effect: [{op: 'return', sel: 't0', zone: 'hand'}]}],
  }),
  card('relic', 'tomb_key', 'Tomb Key', '4A', 'rare', {
    abilities: [{type: 'activated', cost: {mana: '3', tap: true}, targets: [MY_GRAVE_CREATURE_SPEC], effect: [{op: 'return', sel: 't0', zone: 'battlefield'}]}],
    flavor: 'Some doors are locked from the outside for a reason.',
  }),
];
