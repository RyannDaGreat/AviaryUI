/**
 * Clockwork (spark and stone; machine). Combo: a merge engine. Cheap machines search and recycle each other,
 * different rites merge from different places (field and hand, hand only, field and deck), and the merge
 * creatures take flexible materials (a kind, a count, an element or a name).
 */
import {archetype, self, callUp, canCall, plain} from './lib/kit-b.js';

const ARCH = 'clockwork';
const {mon, rite, ambush} = archetype(ARCH);
const isClock = i => i.arch === ARCH;
const isMachine = i => i.arch === ARCH && i.kind === 'machine';
const isSmall = i => isMachine(i) && plain(i) && i.level <= 2;
const isEasy = i => isMachine(i) && plain(i) && i.level <= 3;
const isMid = i => isMachine(i) && plain(i) && i.level <= 4;
const isClockRite = i => i.arch === ARCH && i.type === 'rite';
const isGear = i => i.arch === ARCH && i.type === 'rite' && i.sub === 'gear';
const FOUNDRY_LIFE = 1000;  // price of merging from the deck
const byOpp = (g, x) => x.ev.p !== x.me;
const mineMachine = (g, x, c) => c.ctrl === x.me && c.type === 'creature' && isMachine(c);
const equipped = (g, x, c) => c.uid === g.card(x.uid).on;
const summonedBy = (kind, o) => ({kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === kind, ...o});
const gearTarget = {who: 'me', zones: ['mon'], face: 'up', filter: isMachine, title: 'Choose a Clockwork machine'};
const equip = (g, x) => g.equip(x.uid, x.targets[0]);

// ---------- creatures ----------
mon('Spring Soldier', 3, 1400, 900, 'spark', 'machine', 'A tin soldier wound too tight to stand still.');
mon('Iron Pendulum', 4, 1700, 1500, 'stone', 'machine', 'It swings back and forth, and whatever is in the way is not there for long.');
mon('Rivet Hound', 3, 1200, 1200, 'stone', 'machine', 'Four legs, one bolt through the head, no sense of fear.');
mon('Winding Cog', 1, 500, 500, 'spark', 'machine', 'When this card is summoned: add 1 Clockwork rite from your deck to your hand.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: (g, x) => g.search(x.me, isClockRite, {src: x.uid, title: 'Choose a Clockwork rite'})}]});
mon('Tinker Apprentice', 2, 800, 700, 'stone', 'machine', 'When this card is summoned: add 1 Clockwork creature of level 3 or less from your deck to your hand.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: (g, x) => g.search(x.me, isEasy, {src: x.uid, title: 'Choose a Clockwork creature'})}]});
mon('Scrap Collector', 3, 1000, 1000, 'spark', 'machine', 'When this card is summoned: you may add 1 Clockwork creature from your crypt to your hand (not a merge creature).', {
  effects: [{kind: 'trigger', on: 'summoned', cond: self, target: {who: 'me', zones: ['crypt'], filter: i => isClock(i) && i.type === 'creature' && plain(i), title: 'Choose a creature to add'}, resolve: (g, x) => g.toHand(x.targets)}]});
mon('Flywheel Drone', 4, 1500, 1000, 'spark', 'machine', 'When this card is sent to the crypt as material for a summon: draw 1 card.', {
  effects: [{kind: 'trigger', on: 'toCrypt', from: 'crypt', mandatory: true, cond: (g, x) => x.ev.uid === x.uid && x.ev.reason === 'material', resolve: (g, x) => g.draw(x.me, 1)}]});
mon('Mainspring Smith', 4, 1600, 1400, 'stone', 'machine', 'Once per turn: Call 1 Clockwork machine of level 2 or less from your hand.', {
  effects: [{kind: 'ignite', id: 'wind', once: 'turn', cond: (g, x) => canCall(g, x, 'hand', isSmall), resolve: (g, x) => callUp(g, x, 'hand', isSmall)}]});
mon('Gearwright Sentry', 5, 2100, 1900, 'stone', 'machine', 'This card cannot be destroyed by effects.', {
  effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, grant: 'safeEffect'}]});

// ---------- merge creatures (Vault) ----------
mon('Twin-Gear Brute', 5, 2400, 2000, 'stone', 'machine', 'Merge: 2 Clockwork machines. When this card is Merge Summoned: draw 1 card.', {
  sub: 'merge', materials: [{arch: ARCH, kind: 'machine'}, {arch: ARCH, kind: 'machine'}],
  effects: [summonedBy('merge', {resolve: (g, x) => g.draw(x.me, 1)})]});
mon('Brasshaven Walker', 6, 2700, 1900, 'spark', 'machine', 'Merge: 2 or 3 spark Clockwork creatures. This card can attack twice each Battle Phase.', {
  sub: 'merge', materials: {count: [2, 3], arch: ARCH, element: 'spark'},
  effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, extraAttacks: 1}]});
mon('Orrery Sovereign', 7, 3000, 2400, 'spark', 'machine',
  'Merge: Twin-Gear Brute and 1 other Clockwork machine. Your other Clockwork machines gain 300 ATK. When this card is Merge Summoned: add 1 Clockwork gear rite from your deck to your hand.', {
    sub: 'merge', materials: [{name: 'Twin-Gear Brute'}, {arch: ARCH, kind: 'machine'}],
    effects: [
      {kind: 'static', affects: (g, x, c) => mineMachine(g, x, c) && c.uid !== x.uid, atk: 300},
      summonedBy('merge', {resolve: (g, x) => g.search(x.me, isGear, {src: x.uid, title: 'Choose a gear rite'})}),
    ]});
mon('Colossal Clockhorse', 8, 3300, 2800, 'stone', 'machine', 'Merge: Iron Pendulum, Spring Soldier and 1 other Clockwork machine. This card cannot be destroyed by battle.', {
  sub: 'merge', materials: [{name: 'Iron Pendulum'}, {name: 'Spring Soldier'}, {arch: ARCH, kind: 'machine'}],
  effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, grant: 'safeBattle'}]});
mon('Great Mainspring Engine', 9, 3600, 3000, 'stone', 'machine',
  'Merge: 3 or 4 Clockwork machines. When this card is Merge Summoned: Call up to 2 Clockwork creatures of level 4 or less from your crypt (not merge creatures).', {
    sub: 'merge', materials: {count: [3, 4], arch: ARCH, kind: 'machine'},
    effects: [summonedBy('merge', {cond: (g, x) => self(g, x) && x.ev.kind === 'merge' && canCall(g, x, 'crypt', isMid), resolve: (g, x) => callUp(g, x, 'crypt', isMid, 2)})]});

// ---------- rites ----------
const mergeRite = (name, sub, text, pool, o = {}) => rite(name, sub, text, [{
  kind: 'activate', cost: o.cost, cond: (g, x) => g.canMerge(x.me, {pool, filter: isClock}),
  resolve: (g, x) => { if (g.mergeSummon(x.me, {pool, filter: isClock, src: x.uid}) !== null) o.after?.(g, x); }}]);
mergeRite('Assembly Line', 'normal', 'Merge Summon 1 Clockwork merge creature, using materials from your hand and field.', ['mon', 'hand']);
mergeRite('Parts Shelf', 'normal', 'Merge Summon 1 Clockwork merge creature, using materials from your hand only. If you do, draw 1 card.', ['hand'], {after: (g, x) => g.draw(x.me, 1)});
mergeRite('Foundry Pull', 'normal', 'Pay 1000 life: Merge Summon 1 Clockwork merge creature, using materials from your field and deck.', ['mon', 'deck'], {cost: {life: FOUNDRY_LIFE}});
rite('Piston Plate', 'gear', 'Attach to a Clockwork machine you control. It gains 400 ATK and 600 DEF.', [
  {kind: 'activate', target: gearTarget, resolve: equip},
  {kind: 'static', affects: equipped, atk: 400, def: 600},
]);
rite('Overclock Coil', 'gear', 'Attach to a Clockwork machine you control. It gains 300 ATK and can attack twice each Battle Phase.', [
  {kind: 'activate', target: {...gearTarget}, resolve: equip},
  {kind: 'static', affects: equipped, atk: 300, extraAttacks: 1},
]);
rite('Salvage Run', 'normal', 'Choose up to 2 Clockwork machines in your crypt that are not merge creatures. Add them to your hand.', [
  {kind: 'activate', target: {who: 'me', zones: ['crypt'], filter: i => isMachine(i) && plain(i), min: 1, max: 2, title: 'Choose up to 2 machines'}, resolve: (g, x) => g.toHand(x.targets)}]);

// ---------- ambushes ----------
ambush('Steam Vent', 'normal', 'When your opponent declares an attack: negate that attack.', [
  {kind: 'activate', on: 'attackDeclared', cond: byOpp, resolve: g => g.negateAttack()}]);
ambush('Gear Jam', 'counter', 'As a cost, discard 1 card. When your opponent activates a rite or a creature effect: negate that activation.', [
  {kind: 'activate', on: 'chainLink', cost: {discard: 1}, cond: (g, x) => byOpp(g, x) && x.ev.type !== 'ambush', resolve: (g, x) => g.negateLink(x.ev.link)}]);
ambush('Spring Trap', 'normal', 'When your opponent summons a creature of level 4 or lower: negate the summon.', [
  {kind: 'activate', on: 'summoned', cond: (g, x) => byOpp(g, x) && g.level(x.ev.uid) <= 4, resolve: (g, x) => g.negateSummon(x.ev, {by: x.uid})}]);
ambush('Short Circuit', 'lingering', 'When your opponent declares an attack: negate that attack. While this card is face-up, Clockwork machines you control gain 200 DEF.', [
  {kind: 'activate', on: 'attackDeclared', cond: byOpp, resolve: g => g.negateAttack()},
  {kind: 'static', affects: mineMachine, def: 200},
]);

export const deck = {
  id: ARCH, name: 'Clockwork', plan: 'combo',
  blurb: 'Cheap machines find rites and each other, then merge into bigger machines from your hand, your field or even your deck.',
  main: {
    'spring-soldier': 2, 'iron-pendulum': 2, 'rivet-hound': 2, 'winding-cog': 3, 'tinker-apprentice': 3, 'scrap-collector': 2, 'flywheel-drone': 3, 'mainspring-smith': 3, 'gearwright-sentry': 1,
    'assembly-line': 3, 'parts-shelf': 2, 'foundry-pull': 2, 'piston-plate': 1, 'overclock-coil': 2, 'salvage-run': 2,
    'steam-vent': 2, 'gear-jam': 2, 'spring-trap': 1, 'short-circuit': 2,
  },
  vault: {'twin-gear-brute': 2, 'brasshaven-walker': 2, 'orrery-sovereign': 1, 'colossal-clockhorse': 1, 'great-mainspring-engine': 2},
  howToPlay: 'Turn 1: summon Winding Cog or Tinker Apprentice to find a merge rite and a second machine. Turn 2: Assembly Line or Parts Shelf merges Twin-Gear Brute or Brasshaven Walker; Foundry Pull pays 1000 life to merge straight out of your deck. Flywheel Drone pays you back when it is used as material, and Great Mainspring Engine puts the materials back on the field.',
};
