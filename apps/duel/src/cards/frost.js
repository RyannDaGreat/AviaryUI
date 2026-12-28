/**
 * Frost (F): the Rimeguard wardens. Go-wide Penguins and Chick tokens, anthems, lifegain (Warmth), stalling
 * defence (Steady, Lance, Anchor, Permafrost, Veil, Shield), freeze and tap effects, and a few big finishers.
 */

const CHICK = {name: 'Chick', pow: 1, tou: 1, colors: ['F'], subtypes: ['Penguin']};
const CHICK_OP = (n) => ({op: 'token', who: 'you', n, token: CHICK});
const MY_PENGUINS = {type: 'creature', sub: 'Penguin', controller: 'you'};
const MY_CREATURES = {type: 'creature', controller: 'you'};
const OPP_CREATURES = {type: 'creature', controller: 'opp'};
const OPP_CREATURE_SPEC = {what: 'creature', filter: {controller: 'opp'}};
const MY_CREATURE_SPEC = {what: 'creature', filter: {controller: 'you'}};
/** Equip ability shared by all Frost Gear: pay the cost at sorcery speed to attach to a creature you control. */
const equip = (mana) => ({type: 'activated', timing: 'sorcery', cost: {mana}, targets: [MY_CREATURE_SPEC], effect: [{op: 'attach', sel: 'self', to: 't0'}]});

/** Flavor lines for cards that do not carry their own, by short id. */
const FLAVOR = {
  needle_beak: 'Sharp enough to prove a point.',
  ice_fisher: 'A hole in the ice, a line in the water, and no hurry.',
  frost_shell: 'Ice is a good friend in a bad week.',
  frozen_solid: 'It tried to run. The ice was faster.',
  hearth_stone: 'Warm hands, warm heart, cold floor.',
};

/**
 * Pure function. A Frost card of any type, with the `frost_` id prefix.
 *
 * @param {string} type - card type
 * @param {string} id - short id, without prefix
 * @param {string} name
 * @param {string} cost - cost string such as '1F'
 * @param {string} rarity
 * @param {object} [rest] - any other card fields
 * @returns {object} card data
 * @example card('instant', 'rime_grip', 'Rime Grip', 'F', 'common').id // 'frost_rime_grip'
 */
const card = (type, id, name, cost, rarity, rest = {}) => ({id: 'frost_' + id, name, faction: 'F', type, cost, rarity, ...(FLAVOR[id] ? {flavor: FLAVOR[id]} : {}), ...rest});

/**
 * Pure function. A Frost creature card.
 *
 * @example creature('fluffling', 'Fluffling', 'F', 1, 2, 'common', ['Penguin']).tou // 2
 */
const creature = (id, name, cost, pow, tou, rarity, subtypes, rest = {}) => card('creature', id, name, cost, rarity, {pow, tou, subtypes, ...rest});

export const CARDS = [
  // ---- Creatures: cost 1
  creature('fluffling', 'Fluffling', 'F', 1, 2, 'common', ['Penguin'], {flavor: 'Born cold, raised warm.'}),
  creature('needle_beak', 'Needle Beak', 'F', 1, 1, 'common', ['Penguin'], {kw: ['lance']}),
  creature('tusked_wall', 'Tusked Wall', 'F', 0, 4, 'common', ['Walrus'], {kw: ['anchor'], flavor: 'It has not moved since the last thaw.'}),

  // ---- Creatures: cost 2
  creature('brood_warden', 'Brood Warden', '1F', 1, 1, 'common', ['Penguin'], {abilities: [{type: 'trigger', on: 'etb', effect: [CHICK_OP(1)]}]}),
  creature('warm_belly', 'Warm Belly', '1F', 1, 3, 'common', ['Penguin'], {kw: ['warmth']}),
  creature('ice_fisher', 'Ice Fisher', '1F', 2, 1, 'common', ['Penguin'], {abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'gain', who: 'you', n: 2}]}]}),
  creature('rimeguard_duelist', 'Rimeguard Duelist', '1F', 2, 1, 'uncommon', ['Knight'], {kw: ['twinlance']}),
  creature('huddling_penguin', 'Huddling Penguin', '1F', 1, 1, 'common', ['Penguin'], {
    abilities: [{type: 'static', affects: 'self', pow: 1, tou: 1, cond: {gte: [{count: MY_PENGUINS}, 2]}}],
    flavor: 'Alone it shivers. In a crowd it glows.',
  }),

  // ---- Creatures: cost 3
  creature('flock_marshal', 'Flock Marshal', '2F', 2, 2, 'rare', ['Penguin'], {abilities: [{type: 'static', affects: {...MY_PENGUINS, other: true}, pow: 1, tou: 1}]}),
  creature('brood_nurse', 'Brood Nurse', '2F', 1, 3, 'uncommon', ['Penguin'], {abilities: [{type: 'activated', cost: {mana: '1F', tap: true}, effect: [CHICK_OP(1)]}]}),
  creature('frozen_sentinel', 'Frozen Sentinel', '2F', 2, 4, 'common', ['Golem'], {kw: ['steady']}),
  creature('packice_bear', 'Packice Bear', '2F', 3, 3, 'common', ['Bear'], {kw: ['pack']}),
  creature('winter_priest', 'Winter Priest', '2F', 2, 2, 'common', ['Shaman'], {abilities: [{type: 'trigger', on: 'etb', targets: [OPP_CREATURE_SPEC], effect: [{op: 'tap', sel: 't0'}]}]}),
  creature('floe_walker', 'Floe Walker', '2F', 3, 4, 'common', ['Walrus'], {flavor: 'Nothing on the ice is heavier, and nothing is calmer.'}),
  creature('frostveil_spirit', 'Frostveil Spirit', '2F', 2, 2, 'common', ['Spirit'], {kw: ['veil']}),
  creature('ashproof_penguin', 'Ashproof Penguin', '2F', 2, 3, 'uncommon', ['Penguin'], {kw: ['shield:E']}),

  // ---- Creatures: cost 4
  creature('snowbank_matron', 'Snowbank Matron', '3F', 2, 4, 'uncommon', ['Penguin'], {
    abilities: [{type: 'trigger', on: 'etb', subject: {...MY_PENGUINS, other: true}, effect: [{op: 'gain', who: 'you', n: 1}]}],
  }),
  creature('rally_drummer', 'Rally Drummer', '3F', 3, 2, 'uncommon', ['Penguin'], {kw: ['rally:1'], flavor: 'The beat carries across the whole colony.'}),
  creature('floe_lancer', 'Floe Lancer', '3F', 3, 3, 'common', ['Knight'], {kw: ['lance']}),
  creature('rimefang_wolf', 'Rimefang Wolf', '3F', 3, 3, 'rare', ['Wolf'], {
    abilities: [{type: 'trigger', on: 'attacks', targets: [OPP_CREATURE_SPEC], effect: [{op: 'tap', sel: 't0'}]}],
  }),

  // ---- Creatures: cost 5 and up
  creature('aurora_matriarch', 'Aurora Matriarch', '3FF', 4, 4, 'rare', ['Penguin', 'Elder'], {
    kw: ['warmth'],
    abilities: [{type: 'trigger', on: 'gainLife', effect: [CHICK_OP(1)]}],
    flavor: 'Where she walks, the lights above bend down to listen.',
  }),
  creature('permafrost_golem', 'Permafrost Golem', '4F', 4, 6, 'rare', ['Golem'], {kw: ['permafrost']}),
  creature('snowstorm_caller', 'Snowstorm Caller', '4F', 3, 3, 'rare', ['Spirit', 'Shaman'], {
    abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'tap', sel: {all: OPP_CREATURES}}]}],
  }),
  creature('floebound_titan', 'Floebound Titan', '5F', 5, 7, 'uncommon', ['Golem'], {kw: ['steady']}),
  creature('emperor_of_the_floe', 'Emperor of the Floe', '4FF', 5, 5, 'mythic', ['Penguin', 'Elder'], {
    abilities: [{type: 'static', affects: {...MY_PENGUINS, other: true}, pow: 2, tou: 2}],
    flavor: 'Every penguin on the shelf stands taller when he speaks.',
  }),
  creature('avalanche_wyrm', 'Avalanche Wyrm', '5FF', 7, 7, 'mythic', ['Wyrm'], {
    kw: ['overrun'],
    abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'freeze', sel: {all: OPP_CREATURES}}]}],
  }),

  // ---- Instants
  card('instant', 'rime_grip', 'Rime Grip', 'F', 'common', {targets: [{what: 'creature'}], effect: [{op: 'freeze', sel: 't0'}]}),
  card('instant', 'whiteout', 'Whiteout', '1F', 'common', {effect: [{op: 'grant', sel: {all: MY_CREATURES}, kw: ['veil']}], flavor: 'You cannot aim at what you cannot see.'}),
  card('instant', 'frost_shell', 'Frost Shell', 'F', 'common', {targets: [MY_CREATURE_SPEC], effect: [{op: 'pump', to: 't0', pow: 0, tou: 3}]}),
  card('instant', 'stand_firm', 'Stand Firm', '1F', 'uncommon', {targets: [MY_CREATURE_SPEC], effect: [{op: 'pump', to: 't0', pow: 2, tou: 2, kw: ['permafrost']}]}),
  card('instant', 'warm_huddle', 'Warm Huddle', 'F', 'common', {effect: [{op: 'gain', who: 'you', n: 3}]}),
  card('instant', 'crack_the_ice', 'Crack the Ice', '1F', 'common', {targets: [{what: 'creature', filter: {tapped: true}}], effect: [{op: 'destroy', sel: 't0'}]}),
  card('instant', 'chilling_gust', 'Chilling Gust', '2F', 'uncommon', {effect: [{op: 'tap', sel: {all: OPP_CREATURES}}]}),
  card('instant', 'flock_cry', 'Flock Cry', '2F', 'common', {effect: [{op: 'forEach', sel: {all: MY_PENGUINS}, do: [{op: 'pump', to: 'it', pow: 2, tou: 1, kw: ['steady']}]}]}),
  card('instant', 'hatch', 'Hatch', '2F', 'uncommon', {effect: [CHICK_OP(2)], flavor: 'Eggs do not wait for a better season.'}),
  card('instant', 'colour_ward', 'Colour Ward', '1F', 'uncommon', {
    modes: [['E', 'Ember'], ['T', 'Tide'], ['A', 'Abyss'], ['K', 'Kelp']].map(([letter, label]) => ({label, targets: [MY_CREATURE_SPEC], effect: [{op: 'grant', sel: 't0', kw: ['shield:' + letter]}]})),
  }),
  card('instant', 'sudden_squall', 'Sudden Squall', '3F', 'rare', {
    targets: [OPP_CREATURE_SPEC, OPP_CREATURE_SPEC],
    effect: [{op: 'freeze', sel: 't0'}, {op: 'freeze', sel: 't1'}],
  }),
  card('instant', 'kindle_warmth', 'Kindle Warmth', '1F', 'common', {targets: [MY_CREATURE_SPEC], effect: [{op: 'pump', to: 't0', pow: 2, tou: 0, kw: ['warmth']}]}),
  card('instant', 'hailstorm', 'Hailstorm', '2F', 'rare', {effect: [{op: 'damage', to: {all: {type: 'creature', attacking: true}}, n: 2}]}),
  card('instant', 'wardens_verdict', "Warden's Verdict", '2F', 'uncommon', {targets: [{what: 'creature', filter: {attacking: true}}], effect: [{op: 'destroy', sel: 't0'}]}),

  // ---- Rituals
  card('ritual', 'colony_gathering', 'Colony Gathering', '3F', 'common', {effect: [CHICK_OP(3)]}),
  card('ritual', 'huddle_feast', 'Huddle Feast', '2F', 'common', {effect: [{op: 'forEach', sel: {all: MY_CREATURES}, do: [{op: 'gain', who: 'you', n: 2}]}]}),
  card('ritual', 'hibernate', 'Hibernate', '2F', 'common', {effect: [{op: 'gain', who: 'you', n: 4}, {op: 'draw', who: 'you', n: 1}], flavor: 'A long sleep mends most things.'}),
  card('ritual', 'floe_crush', 'Floe Crush', '2F', 'common', {targets: [{what: 'creature', filter: {controller: 'opp', powMin: 4}}], effect: [{op: 'destroy', sel: 't0'}]}),
  card('ritual', 'ice_core_sample', 'Ice Core Sample', '2F', 'uncommon', {effect: [{op: 'dig', n: 5, filter: {sub: 'Penguin'}, count: 1, to: 'hand', rest: 'bottom'}]}),
  card('ritual', 'call_of_the_flock', 'Call of the Flock', '2F', 'uncommon', {effect: [{op: 'tutor', filter: {sub: 'Penguin'}, to: 'hand'}]}),
  card('ritual', 'brood_swell', 'Brood Swell', '3F', 'uncommon', {effect: [{op: 'forEach', sel: {all: MY_PENGUINS}, do: [CHICK_OP(1)]}]}),
  card('ritual', 'growing_flock', 'Growing Flock', '3F', 'uncommon', {effect: [{op: 'counters', sel: {all: MY_PENGUINS}, kind: 'p1', n: 1}]}),
  card('ritual', 'white_silence', 'White Silence', '4F', 'rare', {effect: [{op: 'destroy', sel: {all: {type: 'creature', tapped: true}}}], flavor: 'Whatever stopped moving, stays stopped.'}),
  card('ritual', 'long_night', 'Long Night', '4F', 'rare', {effect: [{op: 'freeze', sel: {all: OPP_CREATURES}}]}),
  card('ritual', 'glacier_calving', 'Glacier Calving', 'XF', 'rare', {effect: [CHICK_OP({x: 1})]}),

  // ---- Enchantments (two Auras and global effects)
  card('enchantment', 'frozen_solid', 'Frozen Solid', '1F', 'common', {
    subtypes: ['Aura'],
    attach: {what: 'creature', filter: {controller: 'opp'}},
    abilities: [{type: 'static', affects: 'attached', pow: -2, tou: 0, kw: ['anchor', 'meek']}],
  }),
  card('enchantment', 'down_coat', 'Down Coat', 'F', 'common', {
    subtypes: ['Aura'],
    attach: {what: 'creature', filter: {controller: 'you'}},
    abilities: [{type: 'static', affects: 'attached', pow: 1, tou: 2, kw: ['steady']}],
  }),
  card('enchantment', 'flock_banner', 'Flock Banner', '2F', 'uncommon', {abilities: [{type: 'static', affects: MY_PENGUINS, pow: 1, tou: 1}]}),
  card('enchantment', 'biting_wind', 'Biting Wind', '2F', 'common', {abilities: [{type: 'static', affects: OPP_CREATURES, pow: -1, tou: 0}], flavor: 'Hard to swing a sword with numb fingers.'}),
  card('enchantment', 'hearth_burrow', 'Hearth Burrow', '1F', 'common', {abilities: [{type: 'trigger', on: 'step', step: 'upkeep', whose: 'you', effect: [{op: 'gain', who: 'you', n: 1}]}]}),
  card('enchantment', 'chick_roost', 'Chick Roost', '3F', 'rare', {abilities: [{type: 'trigger', on: 'step', step: 'upkeep', whose: 'you', effect: [CHICK_OP(1)]}], flavor: 'Somebody is always hatching.'}),
  card('enchantment', 'eternal_winter', 'Eternal Winter', '3FF', 'mythic', {
    abilities: [
      {type: 'static', affects: OPP_CREATURES, pow: -1, tou: -1},
      {type: 'trigger', on: 'step', step: 'upkeep', whose: 'opp', targets: [OPP_CREATURE_SPEC], effect: [{op: 'tap', sel: 't0'}]},
    ],
    flavor: 'The ice does not melt. It only waits.',
  }),

  // ---- Relics (two Gear)
  card('relic', 'rimeguard_pike', 'Rimeguard Pike', '1F', 'common', {
    subtypes: ['Gear'],
    abilities: [{type: 'static', affects: 'attached', pow: 2, tou: 0, kw: ['lance']}, equip('1')],
  }),
  card('relic', 'plate_of_rime', 'Plate of Rime', '2F', 'uncommon', {
    subtypes: ['Gear'],
    abilities: [{type: 'static', affects: 'attached', pow: 0, tou: 3, kw: ['steady']}, equip('2')],
  }),
  card('relic', 'hearth_stone', 'Hearth Stone', '2F', 'common', {abilities: [{type: 'activated', cost: {tap: true}, effect: [{op: 'gain', who: 'you', n: 1}]}]}),
  card('relic', 'penguin_totem', 'Penguin Totem', '2F', 'uncommon', {abilities: [{type: 'static', affects: MY_PENGUINS, kw: ['steady']}]}),
  card('relic', 'glacier_heart', 'Glacier Heart', '4F', 'rare', {
    abilities: [{type: 'activated', cost: {mana: '2', tap: true}, targets: [OPP_CREATURE_SPEC], effect: [{op: 'freeze', sel: 't0'}]}],
    flavor: 'It beats once a year. Everything nearby remembers.',
  }),
];
