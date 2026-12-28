/**
 * Building blocks shared by the Ember, Kelp, gold and neutral card files: target specs, filters, small effect
 * builders, the equip ability and the per-file card factory. Not a card file: it exports no `CARDS`.
 */

export const MY_CREATURES = {type: 'creature', controller: 'you'};
export const OPP_CREATURES = {type: 'creature', controller: 'opp'};
export const MY_CREATURE_SPEC = {what: 'creature', filter: {controller: 'you'}};
export const OPP_CREATURE_SPEC = {what: 'creature', filter: {controller: 'opp'}};
export const ANY_CREATURE_SPEC = {what: 'creature'};
/** Creature or player. */
export const ANY_TARGET_SPEC = {what: 'any'};
export const OPP_PLAYER_SPEC = {what: 'player', who: 'opp'};
/** Filter for the spells that trigger "spells matter" abilities. */
export const INSTANT_OR_RITUAL = {types: ['instant', 'ritual']};
/** The five colours, for "any colour" mana abilities. */
export const ALL_COLOURS = ['F', 'T', 'A', 'E', 'K'];

/**
 * Pure function. Deals `n` damage to a selector (a target by default).
 *
 * @param {number|object} n - amount or value expression
 * @param {string|object} [to] - selector
 * @returns {object} effect op
 * @example damage(2) // {op: 'damage', to: 't0', n: 2}
 */
export const damage = (n, to = 't0') => ({op: 'damage', to, n});

/**
 * Pure function. You draw `n` cards.
 *
 * @example draw(2) // {op: 'draw', who: 'you', n: 2}
 */
export const draw = (n) => ({op: 'draw', who: 'you', n});

/**
 * Pure function. You gain `n` life.
 *
 * @example gain(3) // {op: 'gain', who: 'you', n: 3}
 */
export const gain = (n) => ({op: 'gain', who: 'you', n});

/**
 * Pure function. Puts `n` +1/+1 counters on a selector.
 *
 * @param {string|object} sel - selector
 * @param {number|object} [n]
 * @example growth('t0', 2) // {op: 'counters', sel: 't0', kind: 'p1', n: 2}
 */
export const growth = (sel, n = 1) => ({op: 'counters', sel, kind: 'p1', n});

/**
 * Pure function. Token creature definition.
 *
 * @param {string} name
 * @param {number} pow
 * @param {number} tou
 * @param {string[]} colors
 * @param {string[]} subtypes
 * @param {string[]} [kw]
 * @returns {object} token definition for the `token` op
 * @example tokenDef('Imp', 1, 1, ['E'], ['Imp'], ['rush']).kw // ['rush']
 */
export const tokenDef = (name, pow, tou, colors, subtypes, kw = []) => ({name, pow, tou, colors, subtypes, kw});

/**
 * Pure function. Effect op that creates `n` of a token for you.
 *
 * @example makeTokens(tokenDef('Imp', 1, 1, ['E'], ['Imp']), 2).n // 2
 */
export const makeTokens = (token, n = 1) => ({op: 'token', who: 'you', n, token});

/**
 * Pure function. Equip ability shared by all Gear: pay the cost at sorcery speed to attach to a creature you control.
 *
 * @param {string} mana - equip cost, e.g. '2'
 * @returns {object} activated ability
 * @example equip('1').cost // {mana: '1'}
 */
export const equip = (mana) => ({type: 'activated', timing: 'sorcery', cost: {mana}, targets: [MY_CREATURE_SPEC], effect: [{op: 'attach', sel: 'self', to: 't0'}]});

/**
 * Pure function. Static ability of an Aura or Gear: bonus stats and keywords for the attached creature.
 *
 * @param {number} pow - 0 leaves power out of the ability
 * @param {number} tou - 0 leaves toughness out of the ability
 * @param {string[]} [kw]
 * @example attachedBonus(2, 0, ['rush']) // {type: 'static', affects: 'attached', pow: 2, kw: ['rush']}
 */
export const attachedBonus = (pow, tou, kw) => ({type: 'static', affects: 'attached', ...(pow ? {pow} : {}), ...(tou ? {tou} : {}), ...(kw ? {kw} : {})});

/**
 * Pure function. Card builders for one file: every id gets `prefix`, every card gets `faction`.
 *
 * @param {string} prefix - id prefix, e.g. 'ember_'
 * @param {string} faction - faction code, e.g. 'E'
 * @returns {{card: Function, creature: Function}}
 * @example cardFactory('ember_', 'E').card('instant', 'zap', 'Zap', 'E', 'common').id // 'ember_zap'
 * @example cardFactory('ember_', 'E').creature('pup', 'Pup', 'E', 1, 1, 'common', ['Fox']).tou // 1
 */
export function cardFactory(prefix, faction) {
  const card = (type, id, name, cost, rarity, rest = {}) => ({id: prefix + id, name, faction, type, cost, rarity, ...rest});
  const creature = (id, name, cost, pow, tou, rarity, subtypes, rest = {}) => card('creature', id, name, cost, rarity, {pow, tou, subtypes, ...rest});
  return {card, creature};
}
