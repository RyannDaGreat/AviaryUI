/**
 * Neutral cards: the five basic springs, dual and utility springs, mana relics, colourless creatures and relics.
 */
import {
  cardFactory, OPP_CREATURE_SPEC, ALL_COLOURS, damage, draw, gain, equip, attachedBonus,
} from './common.js';

const {card, creature} = cardFactory('neutral_', 'N');

/** The five basic springs (any number of copies fit in a deck). */
const BASICS = [
  {id: 'spring_F', name: 'Ice Shelf', faction: 'F', produces: ['F']},
  {id: 'spring_T', name: 'Deep Lagoon', faction: 'T', produces: ['T']},
  {id: 'spring_A', name: 'Black Trench', faction: 'A', produces: ['A']},
  {id: 'spring_E', name: 'Vent Field', faction: 'E', produces: ['E']},
  {id: 'spring_K', name: 'Kelp Forest', faction: 'K', produces: ['K']},
].map((c) => ({...c, type: 'spring', rarity: 'common', basic: true}));

const ENTERS_TAPPED = {tapped: true};
const COLOURLESS_MANA = {type: 'mana', produces: ['C']};
const ANY_COLOUR_MANA = {type: 'mana', produces: ALL_COLOURS};

/**
 * Pure function. A spring that enters tapped and taps for either of two colours.
 *
 * @param {string} id - short id, without prefix
 * @param {string} name
 * @param {string} pair - two colour letters, e.g. 'FT'
 * @param {object} [rest] - extra card fields
 * @returns {object} spring card data
 * @example dualSpring('meltwater', 'Meltwater Shallows', 'FT').produces // ['F', 'T']
 */
const dualSpring = (id, name, pair, rest = {}) => card('spring', id, name, undefined, 'common', {produces: [...pair], enters: ENTERS_TAPPED, ...rest});

/**
 * Pure function. A colourless creature (digits-only cost) with the given stats.
 *
 * @example colourless('clay_pup', 'Clay Pup', 2, 2, 2, 'common', ['Golem']).cost // '2'
 */
const colourless = (id, name, cost, pow, tou, rarity, subtypes, rest = {}) => creature(id, name, String(cost), pow, tou, rarity, subtypes, rest);

const DUAL_SPRINGS = [
  dualSpring('meltwater_shallows', 'Meltwater Shallows', 'FT'),
  dualSpring('hoarfrost_trench', 'Hoarfrost Trench', 'FA'),
  dualSpring('steaming_floe', 'Steaming Floe', 'FE'),
  dualSpring('frosted_kelpbed', 'Frosted Kelpbed', 'FK'),
  dualSpring('inkwell_deep', 'Inkwell Deep', 'TA'),
  dualSpring('boiling_lagoon', 'Boiling Lagoon', 'TE'),
  dualSpring('tidal_meadow', 'Tidal Meadow', 'TK'),
  dualSpring('smoking_fissure', 'Smoking Fissure', 'AE'),
  dualSpring('rotting_reef', 'Rotting Reef', 'AK'),
  dualSpring('cinder_thicket', 'Cinder Thicket', 'EK'),
];

export const CARDS = [
  ...BASICS,

  // ---- Springs
  ...DUAL_SPRINGS,
  dualSpring('penguin_hot_spring', 'Penguin Hot Spring', 'FE', {abilities: [{type: 'trigger', on: 'etb', effect: [gain(1)]}], flavor: 'The penguins queue for it politely.'}),
  dualSpring('soothsayers_shelf', "Soothsayer's Shelf", 'TA', {abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'scry', n: 1}]}]}),
  card('spring', 'spent_geyser', 'Spent Geyser', undefined, 'common', {
    produces: ['C'],
    abilities: [{type: 'activated', cost: {tap: true, sacSelf: true}, effect: [{op: 'mana', produce: 'CCC'}]}],
    flavor: 'It has one great eruption left in it.',
  }),
  card('spring', 'cairn_of_wanderers', 'Cairn of Wanderers', undefined, 'uncommon', {
    produces: ['C'],
    abilities: [{type: 'activated', cost: {mana: '2', sacSelf: true}, effect: [draw(1)]}],
  }),

  // ---- Mana relics
  card('relic', 'nesting_stone', 'Nesting Stone', '1', 'common', {enters: ENTERS_TAPPED, abilities: [ANY_COLOUR_MANA]}),
  card('relic', 'driftwood_charm', 'Driftwood Charm', '2', 'common', {abilities: [COLOURLESS_MANA]}),
  card('relic', 'pebble_compass', 'Pebble Compass', '2', 'uncommon', {abilities: [ANY_COLOUR_MANA], flavor: 'It points at whatever you are short of.'}),
  card('relic', 'tidal_lantern', 'Tidal Lantern', '3', 'uncommon', {abilities: [ANY_COLOUR_MANA, {type: 'trigger', on: 'etb', effect: [{op: 'scry', n: 1}]}]}),
  card('relic', 'seawatch_idol', 'Seawatch Idol', '3', 'uncommon', {abilities: [ANY_COLOUR_MANA, {type: 'trigger', on: 'etb', effect: [gain(3)]}]}),
  card('relic', 'salvage_engine', 'Salvage Engine', '3', 'uncommon', {abilities: [COLOURLESS_MANA, {type: 'activated', cost: {mana: '2', sacSelf: true}, effect: [draw(2)]}]}),
  card('relic', 'geode_hoard', 'Geode Hoard', '4', 'uncommon', {abilities: [{...COLOURLESS_MANA, amount: 2}]}),
  card('relic', 'elder_coral', 'Elder Coral', '4', 'rare', {abilities: [ANY_COLOUR_MANA, {type: 'trigger', on: 'step', step: 'upkeep', whose: 'you', effect: [{op: 'scry', n: 1}]}]}),

  // ---- Colourless creatures
  colourless('windup_penguin', 'Windup Penguin', 1, 1, 1, 'common', ['Penguin', 'Golem'], {abilities: [{type: 'activated', cost: {mana: '1'}, effect: [{op: 'pump', to: 'self', pow: 1, tou: 0}]}]}),
  colourless('clay_pup', 'Clay Pup', 2, 2, 2, 'common', ['Golem'], {flavor: 'Fired in the sun, loyal in the shade.'}),
  colourless('scrap_sentry', 'Scrap Sentry', 2, 1, 3, 'common', ['Golem'], {kw: ['skywatch']}),
  colourless('needle_urchin', 'Needle Urchin', 2, 1, 1, 'uncommon', ['Urchin'], {kw: ['venom'], flavor: 'Step on one once.'}),
  colourless('beachcomber', 'Beachcomber', 3, 2, 2, 'common', ['Crab'], {abilities: [{type: 'trigger', on: 'etb', effect: [draw(1)]}], flavor: 'Always finds something. Rarely the same thing twice.'}),
  colourless('spring_dowser', 'Spring Dowser', 3, 2, 3, 'common', ['Seal'], {abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'dig', n: 4, filter: {type: 'spring'}, count: 1, to: 'hand', rest: 'bottom'}]}]}),
  colourless('coral_chorister', 'Coral Chorister', 3, 2, 2, 'common', ['Crab'], {abilities: [{type: 'trigger', on: 'etb', effect: [gain(3)]}]}),
  colourless('driftwood_golem', 'Driftwood Golem', 3, 3, 3, 'common', ['Golem']),
  colourless('tidewrack_hulk', 'Tidewrack Hulk', 4, 4, 4, 'common', ['Golem'], {flavor: 'Washed up. Got up.'}),
  colourless('wandering_walrus', 'Wandering Walrus', 4, 3, 5, 'common', ['Walrus'], {flavor: 'Belongs to no colony and is welcome in all of them.'}),
  colourless('sentinel_colossus', 'Sentinel Colossus', 5, 5, 5, 'uncommon', ['Golem'], {kw: ['steady']}),
  colourless('brineforged_titan', 'Brineforged Titan', 6, 6, 6, 'rare', ['Golem'], {kw: ['overrun']}),

  // ---- Colourless relics
  card('relic', 'whalebone_cutlass', 'Whalebone Cutlass', '1', 'common', {subtypes: ['Gear'], abilities: [attachedBonus(1, 1), equip('1')]}),
  card('relic', 'driftplate', 'Driftplate', '2', 'common', {subtypes: ['Gear'], abilities: [attachedBonus(0, 3, ['steady']), equip('2')]}),
  card('relic', 'sealskin_cloak', 'Sealskin Cloak', '2', 'uncommon', {subtypes: ['Gear'], abilities: [attachedBonus(1, 1, ['veil']), equip('3')]}),
  card('relic', 'splitting_harpoon', 'Splitting Harpoon', '3', 'uncommon', {subtypes: ['Gear'], abilities: [attachedBonus(2, 0, ['lance']), equip('2')]}),
  card('relic', 'trappers_net', "Trapper's Net", '2', 'common', {abilities: [{type: 'activated', cost: {mana: '2', sacSelf: true}, targets: [OPP_CREATURE_SPEC], effect: [{op: 'freeze', sel: 't0'}]}]}),
  card('relic', 'harpoon_gun', 'Harpoon Gun', '3', 'common', {abilities: [{type: 'activated', cost: {mana: '3', sacSelf: true}, targets: [{what: 'creature'}], effect: [damage(4)]}], flavor: 'Loud, expensive and worth it.'}),
  card('relic', 'tide_cannon', 'Tide Cannon', '4', 'rare', {abilities: [{type: 'activated', cost: {mana: '2', tap: true}, targets: [OPP_CREATURE_SPEC], effect: [damage(2)]}]}),
  card('relic', 'ledger_of_tides', 'Ledger of Tides', '3', 'uncommon', {abilities: [{type: 'activated', cost: {mana: '2', tap: true}, effect: [draw(1)]}]}),
  card('relic', 'foremans_whistle', "Foreman's Whistle", '3', 'uncommon', {abilities: [{type: 'costmod', who: 'you', filter: {type: 'creature'}, reduce: 1}]}),
  card('relic', 'lifebuoy', 'Lifebuoy', '2', 'common', {abilities: [{type: 'activated', cost: {mana: '1', sacSelf: true}, effect: [gain(5)]}], flavor: 'Throw it before you need it.'}),
];
