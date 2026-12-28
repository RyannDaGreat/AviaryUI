/**
 * Gold (M): two-colour cards, three or four for each of the ten colour pairs. Faction `M`; the colours come from the
 * cost. Each pair has its own plan: FT freeze-tempo, FA lifedrain, FE lance aggro, FK growth and lifegain, TA
 * hand attack, TE spells matter, TK ramp and draw, AE sacrifice burn, AK graveyard rot, EK big and reckless.
 */
import {
  cardFactory, MY_CREATURES, OPP_CREATURES, MY_CREATURE_SPEC, OPP_CREATURE_SPEC, ANY_TARGET_SPEC,
  INSTANT_OR_RITUAL, damage, draw, gain, growth,
} from './common.js';

const {card, creature} = cardFactory('gold_', 'M');

const MY_PENGUINS_OTHER = {type: 'creature', sub: 'Penguin', controller: 'you', other: true};
const OTHER_MY_CREATURES = {...MY_CREATURES, other: true};
const MY_GRAVE_CREATURE_SPEC = {what: 'gy', filter: {type: 'creature'}, owner: 'you'};
const SPELL_CAST = {type: 'trigger', on: 'cast', subject: INSTANT_OR_RITUAL};

export const CARDS = [
  // ---- Frost + Tide (FT): freeze and tempo
  creature('sleet_weaver', 'Sleet Weaver', '1FT', 2, 3, 'uncommon', ['Penguin'], {abilities: [{type: 'trigger', on: 'etb', targets: [OPP_CREATURE_SPEC], effect: [{op: 'freeze', sel: 't0'}]}]}),
  creature('glacier_skater', 'Glacier Skater', 'FT', 2, 2, 'uncommon', ['Penguin'], {kw: ['glide'], flavor: 'It crosses the harbour in one long slide and calls that a commute.'}),
  card('instant', 'deep_freeze', 'Deep Freeze', 'FT', 'uncommon', {targets: [OPP_CREATURE_SPEC], effect: [{op: 'freeze', sel: 't0'}, draw(1)], flavor: 'Hold that thought. Hold that breath.'}),
  creature('skyfloe_admiral', 'Skyfloe Admiral', '3FT', 4, 4, 'mythic', ['Penguin', 'Elder'], {
    abilities: [{type: 'static', affects: MY_PENGUINS_OTHER, pow: 1, tou: 1, kw: ['glide']}],
    flavor: 'His fleet never touches the water. It only reflects in it.',
  }),

  // ---- Frost + Abyss (FA): lifedrain and attrition
  creature('gravechill_knight', 'Gravechill Knight', '1FA', 2, 3, 'uncommon', ['Knight'], {kw: ['venom'], flavor: 'Cold hands. Colder verdicts.'}),
  creature('mourning_matron', 'Mourning Matron', '2FA', 3, 4, 'rare', ['Penguin', 'Elder'], {abilities: [{type: 'trigger', on: 'dies', subject: OTHER_MY_CREATURES, effect: [gain(2)]}]}),
  card('ritual', 'hoarfrost_verdict', 'Hoarfrost Verdict', '2FA', 'rare', {
    targets: [{what: 'creature'}],
    effect: [gain({tou: 't0'}), {op: 'destroy', sel: 't0'}],
    flavor: 'The cold takes the body. The warmth goes to whoever signed.',
  }),

  // ---- Frost + Ember (FE): lance aggro
  creature('frostfire_lancer', 'Frostfire Lancer', '1FE', 3, 2, 'uncommon', ['Knight'], {kw: ['lance'], flavor: 'It charges with steam and ice in the same breath.'}),
  creature('sunrise_marshal', 'Sunrise Marshal', '2FE', 3, 3, 'rare', ['Penguin'], {kw: ['rally:1', 'warmth']}),
  card('instant', 'hearth_flash', 'Hearth Flash', 'FE', 'uncommon', {targets: [ANY_TARGET_SPEC], effect: [damage(2), gain(2)]}),

  // ---- Frost + Kelp (FK): growth and lifegain
  creature('snowbloom_bear', 'Snowbloom Bear', '1FK', 2, 2, 'uncommon', ['Bear'], {kw: ['bloom']}),
  creature('thawing_warden', 'Thawing Warden', '2FK', 3, 5, 'uncommon', ['Walrus'], {kw: ['steady'], abilities: [{type: 'trigger', on: 'etb', effect: [gain(2)]}]}),
  card('ritual', 'winter_seed', 'Winter Seed', '2FK', 'uncommon', {effect: [growth({all: MY_CREATURES}), gain(3)]}),

  // ---- Tide + Abyss (TA): hand attack and counters
  creature('undertow_wraith', 'Undertow Wraith', '1TA', 2, 2, 'uncommon', ['Spirit'], {kw: ['dread'], flavor: 'It pulls you down so gently you thank it.'}),
  creature('ink_siphon_squid', 'Ink Siphon Squid', '2TA', 2, 2, 'uncommon', ['Squid'], {abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'discard', who: 'opp', n: 1, chooser: 'you'}, draw(1)]}]}),
  card('instant', 'drown_the_spell', 'Drown the Spell', '1TA', 'rare', {
    targets: [{what: 'spell'}],
    effect: [{op: 'counter', sel: 't0'}, {op: 'mill', who: 'opp', n: 2}],
  }),

  // ---- Tide + Ember (TE): spells matter
  creature('steamsinger', 'Steamsinger', '1TE', 1, 3, 'uncommon', ['Shaman'], {abilities: [{...SPELL_CAST, effect: [{op: 'may', prompt: 'Draw a card, then discard a card?', do: [draw(1), {op: 'discard', who: 'you', n: 1}]}]}]}),
  creature('waterspout_skua', 'Waterspout Skua', '1TE', 2, 1, 'uncommon', ['Skua'], {kw: ['glide', 'rush']}),
  card('ritual', 'boiling_tide', 'Boiling Tide', '2TE', 'rare', {effect: [damage(2, {all: OPP_CREATURES}), draw(1)], flavor: 'The harbour went from cold to scalding in a single breath.'}),

  // ---- Tide + Kelp (TK): ramp and draw
  creature('tidal_druid', 'Tidal Druid', '1TK', 1, 3, 'uncommon', ['Druid'], {abilities: [{type: 'mana', produces: ['T', 'K']}]}),
  creature('deepgrove_leviathan', 'Deepgrove Leviathan', '3TK', 5, 5, 'rare', ['Leviathan'], {abilities: [{type: 'trigger', on: 'etb', effect: [draw(1)]}]}),
  card('ritual', 'tidal_surge', 'Tidal Surge', '1TK', 'uncommon', {effect: [{op: 'extraSpring'}, draw(1)]}),

  // ---- Abyss + Ember (AE): sacrifice and burn
  creature('bloodfire_imp', 'Bloodfire Imp', 'AE', 2, 1, 'uncommon', ['Imp'], {kw: ['rush'], abilities: [{type: 'trigger', on: 'dies', targets: [ANY_TARGET_SPEC], effect: [damage(2)]}]}),
  creature('pyrelord_of_ruin', 'Pyrelord of Ruin', '2AE', 4, 3, 'rare', ['Imp', 'Elder'], {abilities: [{type: 'trigger', on: 'dies', subject: OTHER_MY_CREATURES, effect: [damage(1, 'opp')]}]}),
  card('instant', 'searing_siphon', 'Searing Siphon', '1AE', 'uncommon', {targets: [ANY_TARGET_SPEC], effect: [damage(3), gain(3)], flavor: 'The heat goes out of them and into you.'}),

  // ---- Abyss + Kelp (AK): graveyard and rot
  creature('gravemoss_crawler', 'Gravemoss Crawler', '1AK', 2, 3, 'uncommon', ['Crab'], {kw: ['revive:2K'], flavor: 'Buried twice. Annoyed both times.'}),
  creature('mire_titan', 'Mire Titan', '3AK', 4, 5, 'rare', ['Golem'], {abilities: [{type: 'trigger', on: 'etb', targets: [MY_GRAVE_CREATURE_SPEC], effect: [{op: 'return', sel: 't0', zone: 'hand'}]}]}),
  card('ritual', 'rot_and_renewal', 'Rot and Renewal', '2AK', 'rare', {effect: [{op: 'counters', sel: {all: OPP_CREATURES}, kind: 'm1', n: 1}, growth({all: MY_CREATURES})]}),
  card('enchantment', 'corpse_garden', 'Corpse Garden', 'AK', 'uncommon', {abilities: [{type: 'trigger', on: 'dies', subject: MY_CREATURES, targets: [MY_CREATURE_SPEC], effect: [growth('t0')]}]}),

  // ---- Ember + Kelp (EK): big and reckless
  creature('stampede_elk', 'Stampede Elk', '1EK', 4, 3, 'uncommon', ['Elk'], {kw: ['reckless'], flavor: 'Moves like it has somewhere to be and nothing in its way.'}),
  creature('magmamoss_elemental', 'Magmamoss Elemental', '2EK', 4, 4, 'rare', ['Elemental'], {kw: ['rush']}),
  card('ritual', 'rend_and_roar', 'Rend and Roar', '1EK', 'uncommon', {
    targets: [MY_CREATURE_SPEC, OPP_CREATURE_SPEC],
    effect: [{op: 'damage', to: 't1', n: {pow: 't0'}, from: 't0'}, growth('t0')],
  }),
];
