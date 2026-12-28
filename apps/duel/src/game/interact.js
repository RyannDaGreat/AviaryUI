/**
 * What a person can do with a card or permanent right now, and why not. Built on the engine's action search.
 */
import {castActions, actActions, sorceryTiming, spellCost, canBlock} from '../engine/rules.js';
import {chars, defOf} from '../engine/chars.js';
import {canPay} from '../engine/payment.js';
import {hasKeyword} from '../engine/cards.js';
import {abilityText} from '../engine/text.js';
import {manaSources} from '../engine/payment.js';

/** More combinations than this are not offered to a person (the search stops there). Not a technical limit: the combinations are a cartesian product
 * that can explode, so some cap is needed while they are listed up front; choosing targets one by one would let it go (flagged). */
export const OPTION_CAP = 400;

/**
 * Query. Every legal way to cast a card from hand (or flashback from the graveyard).
 *
 * @param {object} state
 * @param {number} p
 * @param {number} oid
 * @returns {object[]} cast actions
 */
export function castCandidates(state, p, oid) {
  return castActions(state, p, oid, OPTION_CAP, Infinity);  // any X from 0
}

/**
 * Query. Every legal activation of any ability on a permanent (or a card in hand or graveyard with a zone ability).
 *
 * @param {object} state
 * @param {number} p
 * @param {number} oid
 * @returns {object[]} act actions
 */
export function activateCandidates(state, p, oid) {
  const o = state.objs[oid];
  const abilities = o.zone === 'battlefield' ? chars(state, oid).abilities : defOf(o).abilities;
  return abilities.filter((ab) => ab.type === 'activated').flatMap((ab) => actActions(state, p, oid, ab, OPTION_CAP, Infinity));
}

/**
 * Query. Text of the ability with index `i` on an object, for choosing between abilities.
 *
 * @param {object} state
 * @param {number} oid
 * @param {number} i - ability index
 * @returns {string}
 */
export function abilityLabel(state, oid, i) {
  const o = state.objs[oid];
  const abilities = o.zone === 'battlefield' ? chars(state, oid).abilities : defOf(o).abilities;
  const ab = abilities.find((a) => a.i === i);
  return ab ? abilityText(ab, {selfName: defOf(o).name}) : 'Ability ' + (i + 1);
}

/**
 * Query. A sentence saying why a card cannot be played now.
 *
 * @param {object} state
 * @param {number} p
 * @param {number} oid
 * @returns {string}
 */
export function whyNot(state, p, oid) {
  const o = state.objs[oid];
  const def = defOf(o);
  if (!state.pending || state.pending.type !== 'priority' || state.pending.player !== p) return 'You can only play cards when you have priority.';
  const sorcery = sorceryTiming(state, p);
  if (def.type === 'spring') {
    return sorcery ? 'You already played a spring this turn.' : 'Springs can be played only in your own main phase, with the stack empty.';
  }
  const quick = def.type === 'instant' || hasKeyword(chars(state, oid).kw, 'snap');
  if (!quick && !sorcery) return `${def.name} can be cast only in your own main phase, with the stack empty.`;
  if (!canPay(state, p, spellCost(state, p, oid))) {
    const have = manaSources(state, p).length;
    return `You cannot pay for ${def.name}: it costs ${def.cmc}${def.cost && /[FTAEK]/.test(def.cost) ? ' with the colours shown' : ''} and you have ${have} energy source${have === 1 ? '' : 's'} untapped.`;
  }
  return `${def.name} has no legal target or choice right now.`;
}

/**
 * Query. Attackers a blocker may legally block.
 *
 * @param {object} state
 * @param {{attackers: number[]}} pend - the blockers decision
 * @param {number} blocker
 * @returns {number[]}
 */
export function blockableBy(state, pend, blocker) {
  return pend.attackers.filter((at) => canBlock(state, blocker, at));
}
