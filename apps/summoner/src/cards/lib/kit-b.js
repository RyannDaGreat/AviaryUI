/**
 * Small helpers shared by the card files of author B (lumen-order, drakehall, marrow-swarm, mirrorglass, clockwork,
 * dreamers, thornwood, neutral-b). Not a card file: it defines no cards.
 */
import {defineCard} from '../../engine/registry.js';

/**
 * Pure function. Trigger condition: the event is about this very card.
 * @example self(g, {uid: 4, ev: {uid: 4}}) // true
 */
export const self = (g, x) => x.ev.uid === x.uid;

/**
 * Pure function. Creature info that can be Called from anywhere (no Vault method needed).
 * @example plain({type: 'creature', sub: 'effect'}) // true
 * @example plain({type: 'creature', sub: 'merge'}) // false
 */
export const plain = i => i.type === 'creature' && (i.sub === 'normal' || i.sub === 'effect');

/**
 * Command. Builds the three card makers of an archetype. A creature with `effects` is an effect creature unless `sub` is given.
 * @param {string} arch Archetype id.
 * @returns {{mon: Function, rite: Function, ambush: Function}}
 */
export function archetype(arch) {
  const mon = (name, level, atk, def, element, kind, text, o = {}) =>
    defineCard({name, type: 'creature', sub: o.effects ? 'effect' : 'normal', arch, element, kind, level, atk, def, text, ...o});
  const rite = (name, sub, text, effects, o = {}) => defineCard({name, type: 'rite', sub, arch, text, effects, ...o});
  const ambush = (name, sub, text, effects, o = {}) => defineCard({name, type: 'ambush', sub, arch, text, effects, ...o});
  return {mon, rite, ambush};
}

/**
 * Command (may ask which cards). Calls up to n creatures that match `filter` from a zone of the effect's controller.
 * Shuffles the deck afterwards when calling from the deck.
 * @param {object} g The game.
 * @param {object} x Effect context.
 * @param {string} zone 'deck', 'crypt' or 'hand'.
 * @param {(info: object, g: object) => boolean} filter
 * @param {number} [n]
 * @returns {number[]} uids that were Called.
 */
export function callUp(g, x, zone, filter, n = 1) {
  const options = g.find(x.me, zone, (i, game) => plain(i) && filter(i, game));
  const max = Math.min(n, options.length, g.freeSlots(x.me, 'mon').length);
  if (!max) return [];
  const chosen = g.pick(x.me, options, {min: 1, max, title: 'Choose creatures to Call', src: x.uid});
  const called = chosen.filter(uid => g.call(uid, {p: x.me, by: x.uid}));
  if (zone === 'deck') g.shuffle(x.me);
  return called;
}

/**
 * Query. Whether a Call of up to one creature matching `filter` from `zone` is possible for the effect's controller.
 * @returns {boolean}
 */
export const canCall = (g, x, zone, filter) => g.freeSlot(x.me, 'mon') !== null && g.count(x.me, zone, (i, game) => plain(i) && filter(i, game)) > 0;

/** Pure function. Life lead of the effect's controller. @example lead(g, x) // g.life(me) - g.life(opp) */
export const lead = (g, x) => g.life(x.me) - g.life(x.opp);
