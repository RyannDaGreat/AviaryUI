/**
 * Kelp (K): the Green Deep. Ramp (mana creatures, spring search, extra springs), big efficient creatures with
 * Overrun, +1/+1 counter growth (Sprout, Bloom, counter payoffs), fight and bite spells, X spells, lifegain,
 * and Skywatch creatures and spells that answer Glide attackers.
 */
import {
  cardFactory, MY_CREATURES, MY_CREATURE_SPEC, OPP_CREATURE_SPEC, damage, draw, gain, growth, equip, attachedBonus,
} from './common.js';

const {card, creature} = cardFactory('kelp_', 'K');

const KELP_MANA = {type: 'mana', produces: ['K']};
/** Search your library for a spring and put it onto the battlefield tapped. */
const FETCH_SPRING = {op: 'tutor', filter: {type: 'spring'}, to: 'battlefield', tapped: true};
const MY_SPRING = {type: 'spring', controller: 'you'};
const UPKEEP_OF_MINE = {type: 'trigger', on: 'step', step: 'upkeep', whose: 'you'};

export const CARDS = [
  // ---- Creatures: cost 1
  creature('sporeling', 'Sporeling', 'K', 1, 1, 'common', ['Urchin'], {abilities: [KELP_MANA], flavor: 'It is mostly a rumour of spores.'}),
  creature('moss_pup', 'Moss Pup', 'K', 0, 1, 'uncommon', ['Seal'], {kw: ['bloom'], flavor: 'Every morning it is a little more moss and a little less pup.'}),

  // ---- Creatures: cost 2
  creature('frond_scout', 'Frond Scout', '1K', 1, 2, 'common', ['Kelpling'], {abilities: [KELP_MANA], flavor: 'Knows every tide chart by smell.'}),
  creature('thicket_cub', 'Thicket Cub', '1K', 1, 2, 'common', ['Bear'], {kw: ['sprout:1']}),
  creature('plated_urchin', 'Plated Urchin', '1K', 1, 3, 'common', ['Urchin'], {kw: ['skywatch']}),
  creature('warm_spring_seal', 'Warm Spring Seal', '1K', 1, 2, 'common', ['Seal'], {abilities: [{type: 'trigger', on: 'etb', effect: [gain(2)]}]}),
  creature('basking_turtle', 'Basking Turtle', '1K', 1, 3, 'uncommon', ['Turtle'], {abilities: [{type: 'trigger', on: 'gainLife', effect: [growth('self')]}], flavor: 'Sunlight is its whole career.'}),
  creature('rooting_boar', 'Rooting Boar', '1K', 2, 3, 'common', ['Boar'], {flavor: 'It has dug up three treasures and eaten all of them.'}),

  // ---- Creatures: cost 3
  creature('grove_matron', 'Grove Matron', '2K', 1, 3, 'uncommon', ['Elder'], {abilities: [{...KELP_MANA, amount: 2}]}),
  creature('mossback_bear', 'Mossback Bear', '2K', 3, 4, 'common', ['Bear'], {flavor: 'Moss grows on one side. Nobody asks which.'}),
  creature('frond_stalker', 'Frond Stalker', '2K', 2, 2, 'common', ['Kelpling'], {kw: ['sprout:1']}),
  creature('spear_heron', 'Spear Heron', '2K', 2, 4, 'common', ['Heron'], {kw: ['skywatch'], flavor: 'It waits on one leg and strikes at anything that flies over.'}),
  creature('seedcaster', 'Seedcaster', '2K', 2, 2, 'uncommon', ['Druid'], {abilities: [{...UPKEEP_OF_MINE, targets: [MY_CREATURE_SPEC], effect: [growth('t0')]}]}),
  creature('lifemoss_turtle', 'Lifemoss Turtle', '2K', 1, 4, 'common', ['Turtle'], {abilities: [{type: 'trigger', on: 'etb', effect: [gain(3)]}]}),
  creature('sage_of_overgrowth', 'Sage of Overgrowth', '3K', 3, 4, 'rare', ['Druid', 'Elder'], {
    abilities: [{type: 'trigger', on: 'etb', subject: {...MY_CREATURES, powMin: 4}, effect: [draw(1)]}],
    flavor: 'Whatever grows large near her grows into her notes.',
  }),

  // ---- Creatures: cost 4
  creature('thornback_boar', 'Thornback Boar', '3K', 4, 4, 'common', ['Boar'], {kw: ['overrun'], flavor: 'Nobody has ever won an argument with its back end.'}),
  creature('canopy_elder', 'Canopy Elder', '3K', 3, 5, 'uncommon', ['Elder'], {kw: ['skywatch']}),
  creature('greedy_kelp', 'Greedy Kelp', '3K', 2, 2, 'common', ['Kelpling'], {kw: ['sprout:2']}),
  creature('wayfinder_druid', 'Wayfinder Druid', '3K', 2, 3, 'common', ['Druid'], {abilities: [{type: 'trigger', on: 'etb', effect: [FETCH_SPRING]}]}),
  creature('charging_elk', 'Charging Elk', '3K', 3, 3, 'uncommon', ['Elk'], {abilities: [{type: 'trigger', on: 'attacks', effect: [growth('self')]}]}),
  creature('territorial_bear', 'Territorial Bear', '3K', 3, 4, 'rare', ['Bear'], {
    abilities: [{type: 'trigger', on: 'etb', targets: [{...OPP_CREATURE_SPEC, min: 0}], effect: [{op: 'fight', a: 'self', b: 't0'}]}],
    flavor: 'It does not hold grudges. It holds territory.',
  }),

  // ---- Creatures: cost 5
  creature('greenhide_walrus', 'Greenhide Walrus', '4K', 5, 5, 'uncommon', ['Walrus'], {kw: ['overrun']}),
  creature('sunwell_walrus', 'Sunwell Walrus', '4K', 4, 5, 'uncommon', ['Walrus'], {abilities: [{type: 'trigger', on: 'etb', effect: [gain(4)]}]}),
  creature('gorged_hydra', 'Gorged Hydra', 'XK', 0, 0, 'rare', ['Hydra'], {enters: {xCounters: 'p1'}, flavor: 'Feed it more and it simply has more heads to complain with.'}),
  creature('mother_of_moss', 'Mother of Moss', '3KK', 4, 5, 'mythic', ['Elder'], {
    abilities: [{...UPKEEP_OF_MINE, effect: [growth({all: MY_CREATURES})]}],
    flavor: 'Everything under her shadow is a little greener by morning.',
  }),

  // ---- Creatures: cost 6 and up
  creature('verdant_leviathan', 'Verdant Leviathan', '4KK', 6, 6, 'rare', ['Leviathan'], {kw: ['overrun']}),
  creature('rootbound_colossus', 'Rootbound Colossus', '5K', 7, 6, 'common', ['Golem']),
  creature('everbloom_colossus', 'Everbloom Colossus', '5KK', 8, 8, 'mythic', ['Leviathan', 'Elder'], {
    kw: ['overrun'],
    abilities: [{type: 'trigger', on: 'etb', effect: [gain(4)]}],
    flavor: 'The reef grew around it, then grew out of it.',
  }),

  // ---- Instants
  card('instant', 'bark_skin', 'Bark Skin', 'K', 'common', {targets: [MY_CREATURE_SPEC], effect: [{op: 'pump', to: 't0', pow: 2, tou: 2}], flavor: 'Be a tree. Briefly.'}),
  card('instant', 'growth_spurt', 'Growth Spurt', 'K', 'common', {targets: [MY_CREATURE_SPEC], effect: [growth('t0')]}),
  card('instant', 'thornsnare', 'Thornsnare', '1K', 'common', {targets: [{what: 'creature', filter: {kw: 'glide'}}], effect: [{op: 'destroy', sel: 't0'}], flavor: 'The sky is only empty until something flies into it.'}),
  card('instant', 'reef_brawl', 'Reef Brawl', '1K', 'common', {targets: [MY_CREATURE_SPEC, OPP_CREATURE_SPEC], effect: [{op: 'fight', a: 't0', b: 't1'}]}),
  card('instant', 'rampaging_growth', 'Rampaging Growth', '2K', 'common', {targets: [MY_CREATURE_SPEC], effect: [{op: 'pump', to: 't0', pow: 3, tou: 3, kw: ['overrun']}]}),
  card('instant', 'rot_the_relic', 'Rot the Relic', 'K', 'uncommon', {targets: [{what: 'permanent', filter: {types: ['relic', 'enchantment']}}], effect: [{op: 'destroy', sel: 't0'}]}),
  card('instant', 'feast_of_plenty', 'Feast of Plenty', '2K', 'uncommon', {effect: [gain({sumPow: MY_CREATURES})], flavor: 'The bigger the herd, the bigger the dinner.'}),
  card('instant', 'surge_of_verdure', 'Surge of Verdure', 'K', 'common', {effect: [{op: 'mana', produce: 'KKK'}]}),

  // ---- Rituals
  card('ritual', 'seed_the_shallows', 'Seed the Shallows', '2K', 'common', {effect: [FETCH_SPRING], flavor: 'Plant it at high tide and stand well back.'}),
  card('ritual', 'pounce', 'Pounce', '1K', 'common', {targets: [MY_CREATURE_SPEC, OPP_CREATURE_SPEC], effect: [{op: 'damage', to: 't1', n: {pow: 't0'}, from: 't0'}]}),
  card('ritual', 'verdant_surge', 'Verdant Surge', '2K', 'common', {effect: [growth({all: MY_CREATURES})], flavor: 'The whole reef leans in at once.'}),
  card('ritual', 'forage_the_reef', 'Forage the Reef', '2K', 'common', {effect: [{op: 'dig', n: 5, filter: {type: 'creature'}, count: 2, to: 'hand', rest: 'bottom'}]}),
  card('ritual', 'twin_roots', 'Twin Roots', '3K', 'uncommon', {effect: [{op: 'repeat', n: 2, do: [FETCH_SPRING]}]}),
  card('ritual', 'fertile_tide', 'Fertile Tide', '1K', 'uncommon', {effect: [{op: 'extraSpring'}, {op: 'scry', n: 2}]}),
  card('ritual', 'rootburst', 'Rootburst', 'XK', 'uncommon', {targets: [MY_CREATURE_SPEC], effect: [growth('t0', {x: 1})]}),
  card('ritual', 'seek_the_elder', 'Seek the Elder', '3K', 'rare', {effect: [{op: 'tutor', filter: {type: 'creature', powMin: 4}, to: 'hand'}]}),
  card('ritual', 'pack_hunt', 'Pack Hunt', '3K', 'rare', {targets: [OPP_CREATURE_SPEC], effect: [damage({sumPow: MY_CREATURES})]}),
  card('ritual', 'tidal_stampede', 'Tidal Stampede', '3KK', 'rare', {effect: [{op: 'pump', to: {all: MY_CREATURES}, pow: 2, tou: 2, kw: ['overrun']}], flavor: 'Nothing stops it. Things only briefly slow it.'}),

  // ---- Enchantments
  card('enchantment', 'thorn_coat', 'Thorn Coat', 'K', 'common', {subtypes: ['Aura'], attach: MY_CREATURE_SPEC, abilities: [attachedBonus(0, 3, ['skywatch'])]}),
  card('enchantment', 'wildwood_blessing', 'Wildwood Blessing', '2K', 'uncommon', {subtypes: ['Aura'], attach: MY_CREATURE_SPEC, abilities: [attachedBonus(2, 2, ['overrun'])]}),
  card('enchantment', 'sunwell_grove', 'Sunwell Grove', '2K', 'common', {abilities: [{type: 'trigger', on: 'etb', subject: MY_CREATURES, effect: [gain(1)]}]}),
  card('enchantment', 'bountiful_harvest', 'Bountiful Harvest', '2K', 'uncommon', {abilities: [{...UPKEEP_OF_MINE, effect: [gain({count: MY_CREATURES})]}]}),
  card('enchantment', 'rich_soil', 'Rich Soil', '2K', 'uncommon', {abilities: [{type: 'trigger', on: 'step', step: 'main1', whose: 'you', effect: [{op: 'mana', produce: 'K'}]}]}),
  card('enchantment', 'verdant_awakening', 'Verdant Awakening', '3K', 'rare', {abilities: [{type: 'trigger', on: 'etb', subject: MY_SPRING, targets: [MY_CREATURE_SPEC], effect: [growth('t0')]}]}),
  card('enchantment', 'overgrowth_throne', 'Overgrowth Throne', '3KK', 'mythic', {
    abilities: [{type: 'trigger', on: 'etb', subject: MY_CREATURES, effect: [growth('trigger')]}],
    flavor: 'Sit anywhere near it and you will leave taller.',
  }),

  // ---- Relics
  card('relic', 'seedpod', 'Seedpod', '1K', 'common', {abilities: [{type: 'activated', cost: {mana: '1', sacSelf: true}, effect: [FETCH_SPRING]}]}),
  card('relic', 'heartwood_staff', 'Heartwood Staff', '2K', 'common', {subtypes: ['Gear'], abilities: [attachedBonus(1, 3, ['skywatch']), equip('2')]}),
  card('relic', 'gnarled_club', 'Gnarled Club', '1K', 'common', {subtypes: ['Gear'], abilities: [attachedBonus(2, 1, ['overrun']), equip('2')]}),
  card('relic', 'totem_of_growth', 'Totem of Growth', '2K', 'rare', {abilities: [{type: 'static', affects: {...MY_CREATURES, counter: 'p1'}, pow: 1, tou: 1}]}),
  card('relic', 'wellspring_bough', 'Wellspring Bough', '2K', 'uncommon', {abilities: [{type: 'activated', cost: {mana: '2', tap: true}, targets: [MY_CREATURE_SPEC], effect: [growth('t0')]}]}),
];
