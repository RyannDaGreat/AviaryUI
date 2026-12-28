/**
 * Mirrorglass (radiant and frost; mage). Control: fight at speed 2 and 3 with quick rites and counter ambushes,
 * draw when rites are used, and let mages grow with the rites in the crypt. Recycling brings the rites back.
 */
import {archetype, self} from './lib/kit-b.js';

const ARCH = 'mirrorglass';
const {mon, rite, ambush} = archetype(ARCH);
const isMirror = i => i.arch === ARCH;
const isMage = i => i.arch === ARCH && i.kind === 'mage';
const isRite = i => i.type === 'rite';
const rites = (g, p) => g.count(p, 'crypt', isRite);
const ATK_PER_RITE = 200;     // Glimmer Adept, Glasskeeper Sovereign
const ALLY_PER_RITE = 100;    // Scryglass Sage
const CURTAIN_ATK = 300;      // Stillwater Pane
const byOpp = (g, x) => x.ev.p !== x.me;
const oppRiteLink = (g, x) => byOpp(g, x) && x.ev.type === 'rite';
const mages = (g, x, c) => c.ctrl === x.me && isMage(c);
const mineSelf = (g, x, c) => c.uid === x.uid;
const crypticRites = (g, x) => rites(g, x.me);

// ---------- creatures ----------
mon('Prism Apprentice', 2, 900, 700, 'frost', 'mage', 'He bends light into small shapes and calls it study.');
mon('Pane Sentinel', 4, 1500, 1700, 'radiant', 'mage', 'A guard made of one tall pane of glass, and he never blinks.');
mon('Frostglass Duelist', 4, 1800, 1100, 'frost', 'mage', 'Her wand is an icicle and she has never let it melt.');
mon('Lens Grinder', 3, 1000, 1000, 'radiant', 'mage', 'When this card is summoned: add 1 Mirrorglass quick rite from your deck to your hand.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: (g, x) => g.search(x.me, i => isMirror(i) && i.type === 'rite' && i.sub === 'quick', {src: x.uid, title: 'Choose a quick rite'})}]});
mon('Shard Archivist', 3, 900, 1100, 'frost', 'mage', 'When this card is summoned: you may add 1 rite from your crypt to your hand.', {
  effects: [{kind: 'trigger', on: 'summoned', cond: self, target: {who: 'me', zones: ['crypt'], filter: isRite, title: 'Choose a rite to add'}, resolve: (g, x) => g.toHand(x.targets)}]});
mon('Prism Scribe', 3, 1100, 900, 'radiant', 'mage', 'Once per turn, when you activate a rite: draw 1 card.', {
  effects: [{kind: 'trigger', on: 'activated', once: 'turn', mandatory: true, cond: (g, x) => x.ev.p === x.me && x.ev.type === 'rite', resolve: (g, x) => g.draw(x.me, 1)}]});
mon('Glimmer Adept', 3, 1000, 1000, 'radiant', 'mage', 'This card gains 200 ATK for each rite in your crypt.', {
  effects: [{kind: 'static', affects: mineSelf, atk: (g, x) => ATK_PER_RITE * crypticRites(g, x)}]});
mon('Rune Reflector', 4, 1400, 1600, 'frost', 'mage', 'Once per turn, when your opponent activates a rite: discard 1 card to negate that activation.', {
  effects: [{kind: 'quick', id: 'reflect', on: 'chainLink', once: 'turn', cost: {discard: 1}, cond: oppRiteLink, resolve: (g, x) => g.negateLink(x.ev.link)}]});
mon('Rimeveil Enchantress', 4, 1500, 1300, 'frost', 'mage', 'Your opponent cannot activate quick rites.', {
  effects: [{kind: 'static', lock: 'noRite', who: 'opp', blocks: (g, x, info) => info.sub === 'quick'}]});
mon('Scryglass Sage', 5, 1900, 1800, 'radiant', 'mage', 'Your other Mirrorglass mages gain 100 ATK for each rite in your crypt.', {
  effects: [{kind: 'static', affects: (g, x, c) => mages(g, x, c) && c.uid !== x.uid, atk: (g, x) => ALLY_PER_RITE * crypticRites(g, x)}]});
mon('Winterlight Oracle', 6, 2300, 2100, 'frost', 'mage', 'Once per turn, banish 2 rites from your crypt: your opponent takes 1000 damage.', {
  effects: [{kind: 'ignite', id: 'prophecy', once: 'turn', cost: {banish: {zones: ['crypt'], n: 2, filter: isRite}}, resolve: (g, x) => g.damage(x.opp, 1000)}]});

// ---------- merge creatures (Vault) ----------
mon('Archmage of Twin Reflections', 7, 2800, 2400, 'radiant', 'mage',
  'Merge: 2 Mirrorglass mages. Once per turn, when your opponent activates a rite, ambush or effect: discard 1 card to negate that activation.', {
    sub: 'merge', materials: [{arch: ARCH, kind: 'mage'}, {arch: ARCH, kind: 'mage'}],
    effects: [{kind: 'counter', id: 'veto', on: 'chainLink', once: 'turn', cost: {discard: 1}, cond: byOpp, resolve: (g, x) => g.negateLink(x.ev.link)}]});
mon('Glasskeeper Sovereign', 8, 3000, 2600, 'frost', 'mage',
  'Merge: 2 or 3 Mirrorglass mages. This card gains 200 ATK for each rite in your crypt. When this card is Merge Summoned: you may add up to 2 rites from your crypt to your hand.', {
    sub: 'merge', materials: {count: [2, 3], arch: ARCH, kind: 'mage'},
    effects: [
      {kind: 'static', affects: mineSelf, atk: (g, x) => ATK_PER_RITE * crypticRites(g, x)},
      {kind: 'trigger', on: 'summoned', cond: (g, x) => self(g, x) && x.ev.kind === 'merge', target: {who: 'me', zones: ['crypt'], filter: isRite, min: 1, max: 2, title: 'Choose up to 2 rites'}, resolve: (g, x) => g.toHand(x.targets)},
    ]});

// ---------- rites ----------
rite('Glacial Hold', 'quick', 'Choose a face-up creature your opponent controls. It cannot attack this turn and loses 500 ATK until the end of the turn.', [
  {kind: 'activate', target: {who: 'opp', zones: ['mon'], face: 'up', title: 'Choose a creature to freeze'}, resolve: (g, x) => { g.grant(x.targets[0], 'cantAttack', 'end'); g.boost(x.targets[0], {atk: -500}, 'end'); }}]);
rite('Second Sight', 'quick', 'Draw 2 cards, then discard 1 card.', [
  {kind: 'activate', resolve: (g, x) => {
    g.draw(x.me, 2);
    const hand = [...g.z(x.me, 'hand')];
    if (hand.length) g.discard(g.pick(x.me, hand, {title: 'Discard 1 card', src: x.uid}));
  }}]);
rite('Archive Retrieval', 'normal', 'Choose up to 2 rites in your crypt. Add them to your hand.', [
  {kind: 'activate', target: {who: 'me', zones: ['crypt'], filter: isRite, min: 1, max: 2, title: 'Choose up to 2 rites'}, resolve: (g, x) => g.toHand(x.targets)}]);
rite('Erase the Rune', 'quick', 'When your opponent activates a rite: negate that activation.', [
  {kind: 'activate', on: 'chainLink', cond: oppRiteLink, resolve: (g, x) => g.negateLink(x.ev.link)}]);
rite('Prismatic Convergence', 'normal', 'Merge Summon 1 Mirrorglass merge creature, using materials from your hand and field.', [
  {kind: 'activate', cond: (g, x) => g.canMerge(x.me, {filter: isMirror}), resolve: (g, x) => { g.mergeSummon(x.me, {filter: isMirror, src: x.uid}); }}]);
rite('Frozen Atrium', 'terrain', 'Mirrorglass mages you control gain 300 ATK. Whenever you activate a quick rite, your opponent takes 300 damage.', [
  {kind: 'activate'},
  {kind: 'static', affects: mages, atk: 300},
  {kind: 'trigger', on: 'activated', mandatory: true, cond: (g, x) => x.ev.p === x.me && x.ev.type === 'rite' && x.ev.sub === 'quick', resolve: (g, x) => g.damage(x.opp, 300)},
]);

// ---------- ambushes ----------
ambush('Shatterlight', 'counter', 'As a cost, banish 1 rite from your crypt. When your opponent activates a rite, ambush or effect: negate that activation. If the activating card is on the field, destroy it.', [
  {kind: 'activate', on: 'chainLink', cost: {banish: {zones: ['crypt'], n: 1, filter: isRite}}, cond: byOpp, resolve: (g, x) => g.negateLink(x.ev.link, {destroy: true, by: x.uid})}]);
ambush('Cold Reading', 'counter', 'When your opponent activates a rite: negate that activation, then draw 1 card.', [
  {kind: 'activate', on: 'chainLink', cond: oppRiteLink, resolve: (g, x) => { g.negateLink(x.ev.link); g.draw(x.me, 1); }}]);
ambush('Icefall Shroud', 'normal', 'When your opponent declares an attack: negate that attack. Then, if you have 3 or more rites in your crypt, draw 1 card.', [
  {kind: 'activate', on: 'attackDeclared', cond: byOpp, resolve: (g, x) => { g.negateAttack(); if (rites(g, x.me) >= 3) g.draw(x.me, 1); }}]);
ambush('Stillwater Pane', 'lingering', 'When your opponent summons a creature: negate the summon. While this card is face-up, creatures your opponent controls lose 300 ATK.', [
  {kind: 'activate', on: 'summoned', cond: byOpp, resolve: (g, x) => g.negateSummon(x.ev, {by: x.uid})},
  {kind: 'static', affects: (g, x, c) => c.ctrl === x.opp && c.type === 'creature', atk: -CURTAIN_ATK},
]);
ambush('Crystal Veto', 'counter', 'When your opponent activates a creature effect: negate that activation and destroy that creature.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => byOpp(g, x) && x.ev.type === 'creature', resolve: (g, x) => g.negateLink(x.ev.link, {destroy: true, by: x.uid})}]);

export const deck = {
  id: ARCH, name: 'Mirrorglass', plan: 'control',
  blurb: 'Answer everything at speed 2 and 3, draw off your own rites and win with mages that grow from the rites in your crypt.',
  main: {
    'prism-apprentice': 2, 'pane-sentinel': 1, 'frostglass-duelist': 2, 'lens-grinder': 3, 'shard-archivist': 3, 'prism-scribe': 3, 'glimmer-adept': 3,
    'rune-reflector': 2, 'rimeveil-enchantress': 1, 'scryglass-sage': 2, 'winterlight-oracle': 1,
    'glacial-hold': 2, 'second-sight': 3, 'archive-retrieval': 2, 'erase-the-rune': 2, 'prismatic-convergence': 2, 'frozen-atrium': 1,
    'shatterlight': 1, 'cold-reading': 1, 'icefall-shroud': 1, 'stillwater-pane': 1, 'crystal-veto': 1,
  },
  vault: {'archmage-of-twin-reflections': 2, 'glasskeeper-sovereign': 2},
  howToPlay: 'Play slowly. Summon Prism Scribe and Lens Grinder, set your counter ambushes, and hold quick rites so you can answer on your opponent\'s turn. Every rite you use draws a card and fills the crypt, which makes Glimmer Adept and Scryglass Sage hit harder. Merge two mages into the Archmage or the Sovereign to close the game.',
};
