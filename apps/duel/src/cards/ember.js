/**
 * Ember (E): the Vent Clans. Aggro and burn: cheap Rush and Reckless creatures, Rockhopper Penguins, Scorch
 * on arrival, direct damage (single target, X, sweepers), sacrifice outlets, "spells matter" payoffs, and a
 * few huge finishers.
 */
import {
  cardFactory, MY_CREATURES, MY_CREATURE_SPEC, OPP_CREATURE_SPEC, ANY_CREATURE_SPEC, ANY_TARGET_SPEC,
  INSTANT_OR_RITUAL, damage, draw, tokenDef, makeTokens, equip, attachedBonus,
} from './common.js';

const {card, creature} = cardFactory('ember_', 'E');

const ROCKHOPPER = tokenDef('Rockhopper', 2, 1, ['E'], ['Penguin'], ['rush']);
const OTHER_MY_PENGUINS = {type: 'creature', sub: 'Penguin', controller: 'you', other: true};
const ALL_CREATURES = {all: {type: 'creature'}};
/** Trigger on casting an instant or ritual. */
const ON_SPELL_CAST = {type: 'trigger', on: 'cast', subject: INSTANT_OR_RITUAL};
const ATTACKING_OR_BLOCKING = {what: 'creature', filter: {any: [{attacking: true}, {blocking: true}]}};

export const CARDS = [
  // ---- Creatures: cost 1
  creature('spark_imp', 'Spark Imp', 'E', 1, 1, 'common', ['Imp'], {kw: ['rush'], flavor: 'Born mid-sneeze and already late.'}),
  creature('matchstick_fox', 'Matchstick Fox', 'E', 1, 1, 'common', ['Fox'], {abilities: [{type: 'activated', cost: {mana: 'E'}, effect: [{op: 'pump', to: 'self', pow: 1, tou: 0}]}]}),
  creature('rockhopper_recruit', 'Rockhopper Recruit', 'E', 2, 1, 'common', ['Penguin'], {kw: ['reckless'], flavor: 'Hops first, asks which way later.'}),
  creature('tinderling', 'Tinderling', 'E', 1, 1, 'common', ['Elemental'], {abilities: [{type: 'trigger', on: 'dies', targets: [ANY_TARGET_SPEC], effect: [damage(1)]}]}),

  // ---- Creatures: cost 2
  creature('scorch_imp', 'Scorch Imp', '1E', 2, 1, 'common', ['Imp'], {kw: ['scorch:1']}),
  creature('plunder_skua', 'Plunder Skua', '1E', 2, 1, 'uncommon', ['Skua'], {
    abilities: [{type: 'trigger', on: 'dealsDamage', toPlayer: true, combat: true, effect: [{op: 'may', prompt: 'Discard a card, then draw a card?', do: [{op: 'discard', who: 'you', n: 1}, draw(1)]}]}],
    flavor: 'Trades whatever is shiny for whatever is shinier.',
  }),
  creature('cinder_acolyte', 'Cinder Acolyte', '1E', 1, 3, 'uncommon', ['Shaman'], {abilities: [{...ON_SPELL_CAST, effect: [{op: 'pump', to: 'self', pow: 2, tou: 0}]}]}),
  creature('hothead_imp', 'Hothead Imp', '1E', 2, 2, 'common', ['Imp'], {kw: ['rush'], flavor: 'Looks before leaping only on alternate days.'}),
  creature('dive_skua', 'Dive Skua', '1E', 2, 1, 'common', ['Skua'], {kw: ['glide'], flavor: 'It has never once checked what was underneath.'}),
  creature('brazen_fox', 'Brazen Fox', '1E', 2, 3, 'common', ['Fox'], {flavor: 'Stole a wing of dried fish and the pan it was cooking in.'}),

  // ---- Creatures: cost 3
  creature('charging_salamander', 'Charging Salamander', '2E', 3, 2, 'common', ['Salamander'], {kw: ['frenzy:2'], flavor: 'First through the door, last to notice the door.'}),
  creature('rockhopper_bard', 'Rockhopper Bard', '2E', 2, 2, 'uncommon', ['Penguin'], {kw: ['rally:1'], flavor: 'Plays the drum with both feet.'}),
  creature('slag_golem', 'Slag Golem', '2E', 2, 4, 'common', ['Golem'], {abilities: [{type: 'trigger', on: 'dies', targets: [ANY_TARGET_SPEC], effect: [damage(2)]}]}),
  creature('pyre_shaman', 'Pyre Shaman', '2E', 2, 3, 'uncommon', ['Shaman'], {abilities: [{type: 'activated', cost: {mana: '1E', tap: true}, targets: [ANY_TARGET_SPEC], effect: [damage(1)]}]}),
  creature('brimstone_elemental', 'Brimstone Elemental', '2E', 4, 2, 'common', ['Elemental'], {kw: ['reckless'], flavor: 'It was supposed to stay in the vent.'}),
  creature('spark_collector', 'Spark Collector', '2E', 1, 3, 'uncommon', ['Imp'], {abilities: [{...ON_SPELL_CAST, effect: [damage(1, 'opp')]}]}),
  creature('bonfire_imp', 'Bonfire Imp', '2E', 2, 2, 'rare', ['Imp'], {
    abilities: [{type: 'activated', cost: {sac: {filter: {type: 'creature', other: true}}}, targets: [ANY_TARGET_SPEC], effect: [damage(2)]}],
    flavor: 'Feed it anything that burns. It is not picky about whose.',
  }),

  // ---- Creatures: cost 4
  creature('magma_brute', 'Magma Brute', '3E', 5, 3, 'common', ['Golem'], {flavor: 'Hot to the touch, cold to reason.'}),
  creature('rockhopper_captain', 'Rockhopper Captain', '3E', 3, 3, 'rare', ['Penguin'], {kw: ['rally:2'], flavor: 'The flock charges because he is already running.'}),
  creature('caldera_salamander', 'Caldera Salamander', '3E', 3, 3, 'common', ['Salamander'], {kw: ['scorch:2']}),
  creature('flameherd_shaman', 'Flameherd Shaman', '3E', 2, 3, 'uncommon', ['Shaman'], {abilities: [{type: 'trigger', on: 'etb', targets: [OPP_CREATURE_SPEC], effect: [damage(3)]}]}),

  // ---- Creatures: cost 5 and up
  creature('eruption_elemental', 'Eruption Elemental', '4E', 5, 4, 'common', ['Elemental'], {kw: ['overrun']}),
  creature('stormcrow_skua', 'Stormcrow Skua', '4E', 4, 3, 'rare', ['Skua'], {kw: ['glide', 'scorch:2']}),
  creature('queen_crestfire', 'Queen Crestfire', '3EE', 4, 4, 'mythic', ['Penguin', 'Elder'], {
    kw: ['rush'],
    abilities: [{type: 'static', affects: OTHER_MY_PENGUINS, pow: 1, tou: 0, kw: ['rush']}],
    flavor: 'Her crest is the only flag the flock has ever followed.',
  }),
  creature('caldera_wyrm', 'Caldera Wyrm', '4EE', 5, 5, 'rare', ['Wyrm'], {kw: ['scorch:3']}),
  creature('vent_mother', 'Vent Mother', '4EE', 4, 5, 'mythic', ['Elemental', 'Elder'], {
    abilities: [{...ON_SPELL_CAST, targets: [ANY_TARGET_SPEC], effect: [damage(2)]}],
    flavor: 'Every spell cast near her borrows a little of her heat.',
  }),
  creature('slagheap_colossus', 'Slagheap Colossus', '5E', 7, 6, 'uncommon', ['Golem'], {kw: ['reckless']}),
  creature('cataclysm_titan', 'Cataclysm Titan', '5EE', 8, 8, 'mythic', ['Golem'], {kw: ['rush', 'overrun'], flavor: 'The ground cracks a full turn before it arrives.'}),

  // ---- Instants
  card('instant', 'flick_of_flame', 'Flick of Flame', 'E', 'common', {targets: [ANY_TARGET_SPEC], effect: [damage(2)]}),
  card('instant', 'magma_lash', 'Magma Lash', '1E', 'common', {targets: [ANY_CREATURE_SPEC], effect: [damage(3)]}),
  card('instant', 'stoke', 'Stoke', 'E', 'common', {targets: [ANY_CREATURE_SPEC], kicker: {cost: '2'}, effect: [damage({kicked: [2, 4]})]}),
  card('instant', 'flashpoint', 'Flashpoint', 'E', 'common', {targets: [MY_CREATURE_SPEC], effect: [{op: 'pump', to: 't0', pow: 3, tou: 0}], flavor: 'Do it before you think about it.'}),
  card('instant', 'quick_singe', 'Quick Singe', 'E', 'common', {targets: [ATTACKING_OR_BLOCKING], effect: [damage(3)], flavor: 'Short fuse, shorter apology.'}),
  card('instant', 'meltdown', 'Meltdown', '1E', 'common', {targets: [{what: 'permanent', filter: {type: 'relic'}}], effect: [{op: 'destroy', sel: 't0'}]}),
  card('instant', 'spark_of_insight', 'Spark of Insight', '1E', 'uncommon', {targets: [ANY_TARGET_SPEC], effect: [damage(1), draw(1)]}),
  card('instant', 'geyser_burst', 'Geyser Burst', 'XE', 'uncommon', {targets: [ANY_TARGET_SPEC], effect: [damage({x: 1})]}),
  card('instant', 'pyre_offering', 'Pyre Offering', 'E', 'uncommon', {addCost: {sac: {filter: {type: 'creature'}}}, targets: [ANY_TARGET_SPEC], effect: [damage(4)]}),
  card('instant', 'fork_of_flame', 'Fork of Flame', '2E', 'uncommon', {
    modes: [
      {label: 'Burn a creature', targets: [ANY_CREATURE_SPEC], effect: [damage(3)]},
      {label: 'Rally the flock', effect: [{op: 'pump', to: {all: MY_CREATURES}, pow: 2, tou: 0}]},
    ],
  }),

  // ---- Rituals
  card('ritual', 'smoldering_remains', 'Smoldering Remains', '2E', 'common', {targets: [ANY_TARGET_SPEC], effect: [damage(2)], flashback: '4E'}),
  card('ritual', 'battle_frenzy', 'Battle Frenzy', '2E', 'common', {effect: [{op: 'pump', to: {all: MY_CREATURES}, pow: 2, tou: 0, kw: ['rush']}]}),
  card('ritual', 'fevered_rummage', 'Fevered Rummage', '1E', 'common', {effect: [{op: 'discard', who: 'you', n: 1}, draw(2)]}),
  card('ritual', 'lava_surge', 'Lava Surge', '3E', 'common', {targets: [ANY_TARGET_SPEC], effect: [damage(4)]}),
  card('ritual', 'ashfall', 'Ashfall', '2E', 'uncommon', {effect: [damage(2, ALL_CREATURES)], flavor: 'It snows grey for a week.'}),
  card('ritual', 'scorching_study', 'Scorching Study', '2E', 'uncommon', {targets: [OPP_CREATURE_SPEC], effect: [damage(2), draw(1)]}),
  card('ritual', 'rockhopper_rally', 'Rockhopper Rally', '3E', 'uncommon', {effect: [makeTokens(ROCKHOPPER, 2)]}),
  card('ritual', 'wildfire_sweep', 'Wildfire Sweep', 'XE', 'rare', {effect: [damage({x: 1}, ALL_CREATURES)]}),
  card('ritual', 'pyroclastic_flow', 'Pyroclastic Flow', '4E', 'rare', {effect: [damage(4, ALL_CREATURES), damage(2, 'opp')]}),
  card('ritual', 'channel_the_blaze', 'Channel the Blaze', '2E', 'rare', {
    targets: [MY_CREATURE_SPEC, ANY_TARGET_SPEC],
    effect: [{op: 'damage', to: 't1', n: {pow: 't0'}, from: 't0'}],
    flavor: 'Your creature is the spark. You only choose where it lands.',
  }),

  // ---- Enchantments
  card('enchantment', 'fanned_flames', 'Fanned Flames', '1E', 'common', {subtypes: ['Aura'], attach: MY_CREATURE_SPEC, abilities: [attachedBonus(2, 0, ['rush'])]}),
  card('enchantment', 'goad_brand', 'Goad Brand', 'E', 'common', {subtypes: ['Aura'], attach: OPP_CREATURE_SPEC, abilities: [attachedBonus(0, 0, ['reckless', 'meek'])]}),
  card('enchantment', 'war_paint', 'War Paint', '2E', 'common', {abilities: [{type: 'static', affects: MY_CREATURES, pow: 1, tou: 0}]}),
  card('enchantment', 'smoldering_coals', 'Smoldering Coals', '2E', 'uncommon', {abilities: [{type: 'trigger', on: 'step', step: 'upkeep', whose: 'you', effect: [damage(1, 'opp')]}], flavor: 'Nobody sleeps well near a banked fire.'}),
  card('enchantment', 'pyre_chorus', 'Pyre Chorus', '3E', 'uncommon', {abilities: [{type: 'trigger', on: 'dies', subject: MY_CREATURES, targets: [ANY_TARGET_SPEC], effect: [damage(1)]}]}),
  card('enchantment', 'cinder_rush', 'Cinder Rush', '3E', 'rare', {abilities: [{type: 'static', affects: MY_CREATURES, kw: ['rush']}]}),

  // ---- Relics
  card('relic', 'cinderblade', 'Cinderblade', '1E', 'common', {subtypes: ['Gear'], abilities: [attachedBonus(2, 0), equip('2')], flavor: 'Forged in a vent, quenched in a rival.'}),
  card('relic', 'forgehammer', 'Forgehammer', '2E', 'rare', {subtypes: ['Gear'], abilities: [attachedBonus(3, 1, ['reckless']), equip('3')]}),
  card('relic', 'powder_keg', 'Powder Keg', '1E', 'common', {abilities: [{type: 'activated', cost: {mana: '2', sacSelf: true}, effect: [damage(2, ALL_CREATURES)]}]}),
  card('relic', 'warhorn_of_embers', 'Warhorn of Embers', '2E', 'uncommon', {
    abilities: [{type: 'activated', cost: {mana: '1', tap: true}, targets: [MY_CREATURE_SPEC], effect: [{op: 'pump', to: 't0', pow: 2, tou: 0, kw: ['rush']}]}],
  }),
];
