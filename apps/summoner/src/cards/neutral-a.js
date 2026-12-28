/**
 * Neutral staples (arch 'neutral'): cards any deck can use. One draw rite, one removal rite, one generic negate ambush, one level 4 creature.
 */
import {defineCard} from '../engine/registry.js';

const ARCH = 'neutral';
const theirs = (g, x) => x.ev.p !== x.me;
const HEAL_AMOUNT = 500, REMOVAL_LIFE_COST = 1000;

defineCard({
  name: 'Traveler\'s Pack', type: 'rite', sub: 'normal', arch: ARCH,
  text: 'Draw 2 cards. You cannot attack for the rest of this turn.',
  flavor: 'Two days of food and one map, folded wrong.',
  effects: [{kind: 'activate', resolve: (g, x) => { g.draw(x.me, 2); g.lock(x.me, 'noBattle'); }}],
});

defineCard({
  name: 'Writ of Removal', type: 'rite', sub: 'normal', arch: ARCH,
  text: 'Pay 1000 life: destroy 1 creature your opponent controls.',
  flavor: 'Signed in a hurry. Honored without question.',
  effects: [{kind: 'activate', cost: {life: REMOVAL_LIFE_COST}, target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to destroy'}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})}],
});

defineCard({
  name: 'Veto Seal', type: 'ambush', sub: 'counter', arch: ARCH,
  text: 'When your opponent activates a rite, an ambush or a creature effect: discard 1 card. Negate that activation.',
  flavor: 'One stamp, and the page does not count.',
  effects: [{kind: 'activate', on: 'chainLink', cond: theirs, cost: {discard: 1}, resolve: (g, x) => g.negateLink(x.ev.link)}],
});

defineCard({
  name: 'Crossroads Courier', type: 'creature', sub: 'effect', arch: ARCH, element: 'radiant', kind: 'knight', level: 4, atk: 1700, def: 1300,
  text: 'When this card is Normal Summoned: gain 500 life.',
  flavor: 'He carries good news. The pay is better than the news.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => x.ev.uid === x.uid && x.ev.kind === 'normal', resolve: (g, x) => g.heal(x.me, HEAL_AMOUNT)}],
});
