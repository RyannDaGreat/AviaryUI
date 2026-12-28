/**
 * Hollow Court (shade; wraith and knight). Plan: graveyard.
 * Mill and discard fill the crypt, revival brings creatures back, banishing crypt cards pays for the strongest effects,
 * and some creatures grow with the size of the crypt.
 */
import {defineCard} from '../engine/registry.js';

const ARCH = 'hollow-court';
const isHollow = info => info.arch === ARCH;
const isHollowCreature = info => info.type === 'creature' && isHollow(info);
/** A creature that can be Called back by a plain effect: Hollow Court, not a Vault creature (those need their own summon). */
const isReviveTarget = info => isHollowCreature(info) && !info.d.vault;
const self = (g, x) => x.ev.uid === x.uid;
const theirs = (g, x) => x.ev.p !== x.me;
const selfOnly = (g, x, c) => c.uid === x.uid;
const cryptSize = (g, p) => g.z(p, 'crypt').length;
const cryptCreatures = (g, p) => g.count(p, 'crypt', i => i.type === 'creature');
const leftFieldToCrypt = (g, x) => self(g, x) && x.ev.from === 'mon';
const banishCost = n => ({banish: {zones: ['crypt'], n}});

const creature = (name, level, atk, def, kind, extra) => defineCard({name, type: 'creature', sub: extra.effects ? 'effect' : 'normal', arch: ARCH, element: 'shade', kind, level, atk, def, ...extra});
const rite = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'rite', sub, arch: ARCH, text, effects, ...extra});
const ambush = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'ambush', sub, arch: ARCH, text, effects, ...extra});

// ---------------- creatures ----------------
creature('Cairn Wisp', 1, 600, 300, 'wraith', {text: 'No effect.', flavor: 'A pale light that follows the funeral home.'});
creature('Hollow Footman', 2, 1000, 700, 'knight', {text: 'No effect.', flavor: 'Still on duty. Nobody told him the war ended.'});
creature('Pale Reaver', 4, 1800, 900, 'knight', {text: 'No effect.', flavor: 'His blade is real. The rest of him is a rumor.'});

creature('Dirge Acolyte', 2, 800, 600, 'wraith', {
  text: 'When this card is Normal Summoned: send the top 3 cards of your deck to the crypt.',
  flavor: 'She sings, and the books fall from the shelves.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal', resolve: (g, x) => g.mill(x.me, 3)}],
});

creature('Crypt Sexton', 2, 800, 800, 'wraith', {
  text: 'Once per turn: banish this card from your crypt. Add 1 Hollow Court rite from your deck to your hand.',
  flavor: 'He keeps the keys, and he knows every name on the stones.',
  effects: [{kind: 'ignite', from: 'crypt', once: 'turn', cost: {self: 'void'}, resolve: (g, x) => g.search(x.me, i => isHollow(i) && i.type === 'rite', {src: x.uid, title: 'Choose a Hollow Court rite'})}],
});

creature('Restless Phantom', 3, 900, 700, 'wraith', {
  text: 'When this card is sent from your hand to the crypt: Call it in guard position.',
  flavor: 'Throw it away and it comes back, offended.',
  effects: [{kind: 'trigger', on: 'toCrypt', from: 'crypt', mandatory: true, cond: (g, x) => self(g, x) && x.ev.from === 'hand' && g.freeSlot(x.me, 'mon') !== null,
    resolve: (g, x) => { g.call(x.uid, {p: x.me, pos: 'def'}); }}],
});

creature('Pallid Archivist', 3, 1000, 1000, 'wraith', {
  text: 'Once per turn, discard 1 card: draw 1 card.',
  flavor: 'He files everything under "later" and everything is later.',
  effects: [{kind: 'ignite', once: 'turn', cost: {discard: 1}, resolve: (g, x) => g.draw(x.me, 1)}],
});

creature('Gravebound Knight', 4, 1500, 1000, 'knight', {
  text: 'This card gains 100 ATK for each creature in your crypt.',
  flavor: 'Every fallen comrade lends him a little of their nerve.',
  effects: [{kind: 'static', affects: selfOnly, atk: (g, x) => 100 * cryptCreatures(g, x.me)}],
});

creature('Bell-Tolling Revenant', 5, 2200, 1500, 'wraith', {
  text: 'When this card is Normal Summoned: Call 1 Hollow Court creature of level 4 or lower from your crypt.',
  flavor: 'One toll for each one he brings along.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal',
    target: {who: 'me', zones: ['crypt'], filter: i => isReviveTarget(i) && i.level <= 4, title: 'Choose a creature to Call'}, resolve: (g, x) => { g.call(x.targets[0], {p: x.me}); }}],
});

creature('Dread Marshal Ashgrave', 6, 2400, 1800, 'knight', {
  text: 'Once per turn, banish 2 cards from your crypt: destroy 1 creature your opponent controls.',
  flavor: 'He reviews the dead every dawn and always finds more of them.',
  effects: [{kind: 'ignite', once: 'turn', cost: banishCost(2), target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to destroy'}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})}],
});

creature('Ossuary King', 7, 2900, 2100, 'wraith', {
  text: 'You can Call this card from your hand by banishing 4 cards from your crypt (once per turn). This card gains 100 ATK for every 2 cards in your crypt.',
  flavor: 'His crown is made of everyone who disagreed.',
  effects: [
    {kind: 'ignite', id: 'crown', from: 'hand', once: 'turn', cost: banishCost(4), cond: (g, x) => g.freeSlot(x.me, 'mon') !== null, resolve: (g, x) => { g.call(x.uid, {p: x.me}); }},
    {kind: 'static', affects: selfOnly, atk: (g, x) => 100 * Math.floor(cryptSize(g, x.me) / 2)},
  ],
});

creature('Wraithcrown Regent', 7, 3000, 2400, 'wraith', {
  sub: 'merge', materials: [{name: 'Gravebound Knight'}, {kind: 'wraith', filter: isHollowCreature}],
  text: 'Merge materials: Gravebound Knight + 1 Hollow Court wraith. When this card is Merge Summoned: Call up to 2 Hollow Court creatures of level 4 or lower from your crypt.',
  flavor: 'The court rises and the throne is already warm.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'merge',
    target: {who: 'me', zones: ['crypt'], min: 1, max: 2, filter: i => isReviveTarget(i) && i.level <= 4, title: 'Choose up to 2 creatures to Call'},
    resolve: (g, x) => { for (const uid of x.targets) g.call(uid, {p: x.me}); }}],
});

creature('Dirgemaster Vorn', 6, 2800, 2000, 'knight', {
  sub: 'merge', materials: {count: [2, 3], filter: isHollowCreature},
  text: 'Merge materials: 2 or 3 Hollow Court creatures. Once per turn, banish 1 card from your crypt: this card gains 600 ATK until the end of this turn. When this card is sent from the field to the crypt: add 1 Hollow Court creature of level 4 or lower from your crypt to your hand.',
  flavor: 'His last order was to be remembered. It worked.',
  effects: [
    {kind: 'ignite', id: 'march', once: 'turn', cost: banishCost(1), resolve: (g, x) => g.boost(x.uid, {atk: 600}, 'end')},
    {kind: 'trigger', id: 'legacy', on: 'toCrypt', from: 'crypt', mandatory: true, cond: leftFieldToCrypt,
      resolve: (g, x) => g.search(x.me, i => isReviveTarget(i) && i.level <= 4, {from: 'crypt', src: x.uid, title: 'Choose a creature to add to your hand'})},
  ],
});

// ---------------- rites ----------------
const isHollowMerge = i => isHollow(i) && i.d.sub === 'merge';
rite('Deathless Bargain', 'normal', 'Merge Summon 1 Hollow Court merge creature from your Vault. Send its materials from your field or hand to the crypt.', [
  {kind: 'activate', cond: (g, x) => g.canMerge(x.me, {filter: isHollowMerge}), resolve: (g, x) => { g.mergeSummon(x.me, {src: x.uid, filter: isHollowMerge}); }},
], {flavor: 'The terms are generous. The term is forever.'});

rite('Open the Ossuary', 'normal', 'Send the top 3 cards of your deck to the crypt. Then add 1 Hollow Court creature (not a Vault creature) from your crypt to your hand.', [
  {kind: 'activate', resolve: (g, x) => { g.mill(x.me, 3); g.search(x.me, isReviveTarget, {from: 'crypt', src: x.uid, title: 'Choose a creature to add to your hand'}); }},
], {flavor: 'Dust falls. Something stands up inside it.'});

rite('Grave Recall', 'normal', 'Banish 1 other card from your crypt: target 1 Hollow Court creature in your crypt (not a Vault creature) and Call it.', [
  {kind: 'activate', cond: (g, x) => cryptSize(g, x.me) >= 2, cost: banishCost(1),
    target: {who: 'me', zones: ['crypt'], filter: isReviveTarget, title: 'Choose a creature to Call'}, resolve: (g, x) => { g.call(x.targets[0], {p: x.me}); }},
], {flavor: 'The price of a second chance is somebody else\'s.'});

rite('Tithe of Bones', 'normal', 'Banish 3 cards from your crypt: destroy 1 creature your opponent controls.', [
  {kind: 'activate', cond: (g, x) => cryptSize(g, x.me) >= 3, cost: banishCost(3), target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to destroy'}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})},
], {flavor: 'The court collects what it is owed.'});

rite('Hollow Study', 'normal', 'Discard 1 card: draw 2 cards.', [
  {kind: 'activate', cost: {discard: 1}, resolve: (g, x) => g.draw(x.me, 2)},
], {flavor: 'Burn the old page, read the new one.'});

rite('Necropolis of Whispers', 'terrain', 'Hollow Court creatures you control gain 200 ATK. Once per turn: send the top 2 cards of your deck to the crypt.', [
  {kind: 'activate'},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl === x.me && isHollow(c), atk: 200},
  {kind: 'ignite', once: 'turn', resolve: (g, x) => g.mill(x.me, 2)},
], {flavor: 'A city of the quiet, and the quiet keeps growing.'});

// ---------------- ambushes ----------------
ambush('Mourner\'s Toll', 'normal', 'When an opponent\'s creature declares an attack: negate the attack. Send the top 2 cards of your deck to the crypt.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: (g, x) => { g.negateAttack(); g.mill(x.me, 2); }},
], {flavor: 'The bell rings and the blow slows down to listen.'});

ambush('Unquiet Grave', 'normal', 'When an opponent\'s creature declares an attack: banish 1 card from your crypt, then Call 1 Hollow Court creature of level 4 or lower from your crypt in guard position (target it when you activate).', [
  {kind: 'activate', on: 'attackDeclared', cond: (g, x) => theirs(g, x) && cryptSize(g, x.me) >= 2, cost: banishCost(1),
    target: {who: 'me', zones: ['crypt'], filter: i => isReviveTarget(i) && i.level <= 4, title: 'Choose a creature to Call'}, resolve: (g, x) => { g.call(x.targets[0], {p: x.me, pos: 'def'}); }},
], {flavor: 'The ground opens under the attacker and something answers.'});

ambush('Curse of the Fallen', 'counter', 'When your opponent activates a rite or a creature effect: banish 2 cards from your crypt. Negate that activation.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => theirs(g, x) && x.ev.type !== 'ambush' && cryptSize(g, x.me) >= 2, cost: banishCost(2), resolve: (g, x) => g.negateLink(x.ev.link)},
], {flavor: 'Every name in the crypt says no at once.'});

ambush('Vigil of the Lost', 'lingering', 'When an opponent\'s creature declares an attack: negate the attack. While this card is face-up, once per turn, when a creature you own is destroyed: draw 1 card.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: g => g.negateAttack()},
  {kind: 'trigger', on: 'destroyed', once: 'turn', mandatory: true, cond: (g, x) => x.ev.p === x.me, resolve: (g, x) => g.draw(x.me, 1)},
], {flavor: 'A candle for each one. None of them go out.'});

// ---------------- prebuilt deck ----------------
export const deck = {
  id: ARCH, name: 'Hollow Court', plan: 'graveyard',
  blurb: 'Fill the crypt on purpose. Bring creatures back from it, banish its cards to pay for big effects, and grow with its size.',
  main: {
    'cairn-wisp': 2, 'hollow-footman': 2, 'pale-reaver': 2, 'dirge-acolyte': 3, 'crypt-sexton': 3, 'restless-phantom': 3, 'pallid-archivist': 3, 'gravebound-knight': 3,
    'bell-tolling-revenant': 2, 'dread-marshal-ashgrave': 1, 'ossuary-king': 1,
    'deathless-bargain': 2, 'open-the-ossuary': 2, 'grave-recall': 2, 'tithe-of-bones': 1, 'hollow-study': 2, 'necropolis-of-whispers': 1,
    'mourners-toll': 2, 'unquiet-grave': 1, 'curse-of-the-fallen': 1, 'vigil-of-the-lost': 1,
  },
  vault: {'wraithcrown-regent': 1, 'dirgemaster-vorn': 1},
  howToPlay: 'Turn 1: summon Dirge Acolyte to send three cards to the crypt, and discard extras to Pallid Archivist or Hollow Study so Restless Phantom comes back on its own. Turn 2 and later: Call creatures from the crypt with Bell-Tolling Revenant and Grave Recall, and banish crypt cards for Tithe of Bones, Dread Marshal Ashgrave and Ossuary King. Merge Wraithcrown Regent to return two creatures at once.',
};
