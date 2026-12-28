/** Neutral staples (author B): a search rite, a mass removal rite, a generic attack-negate ambush and a level 5 creature with a small effect. */
import {defineCard} from '../engine/registry.js';
import {self} from './lib/kit-b.js';

const ARCH = 'neutral';
const SEARCH_LEVEL = 4;  // Traveler's Ledger finds creatures up to this level

defineCard({
  name: 'Traveler\'s Ledger', type: 'rite', sub: 'normal', arch: ARCH,
  text: `Add 1 creature of level ${SEARCH_LEVEL} or lower from your deck to your hand.`,
  flavor: 'Every name in it owes the writer a favor.',
  effects: [{kind: 'activate', resolve: (g, x) => g.search(x.me, i => i.type === 'creature' && i.level <= SEARCH_LEVEL, {src: x.uid, title: 'Choose a creature'})}],
});

defineCard({
  name: 'Avalanche Writ', type: 'rite', sub: 'normal', arch: ARCH,
  text: 'Destroy all creatures on the field, yours and your opponent\'s.',
  flavor: 'Signed by the mountain. No appeals.',
  effects: [{kind: 'activate', cond: g => g.mons(0).length + g.mons(1).length > 0, resolve: (g, x) => g.destroy([...g.mons(x.me), ...g.mons(x.opp)], {by: x.uid})}],
});

defineCard({
  name: 'Sudden Fog', type: 'ambush', sub: 'normal', arch: ARCH,
  text: 'When your opponent declares an attack: negate that attack.',
  flavor: 'The road was clear a moment ago.',
  effects: [{kind: 'activate', on: 'attackDeclared', cond: (g, x) => x.ev.p !== x.me, resolve: g => g.negateAttack()}],
});

defineCard({
  name: 'Dustroad Hauler', type: 'creature', sub: 'effect', arch: ARCH, element: 'stone', kind: 'golem', level: 5, atk: 2200, def: 1800,
  text: 'When this card is summoned: draw 1 card, then discard 1 card.',
  flavor: 'It carries everyone\'s luggage and keeps a few things for itself.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: (g, x) => {
    g.draw(x.me, 1);
    const hand = [...g.z(x.me, 'hand')];
    if (hand.length) g.discard(g.pick(x.me, hand, {title: 'Discard 1 card', src: x.uid}));
  }}],
});
