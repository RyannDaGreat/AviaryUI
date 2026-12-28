/**
 * Drakehall (ember and gale; drake). Combo: big drakes wait in the hand and come out through invoke rites.
 * Cheap enablers are good offers (they pay off when they go to the crypt), searchers find the rites,
 * and each invoked drake hits as it arrives. One merge creature adds a second route.
 */
import {archetype, self} from './lib/kit-b.js';

const ARCH = 'drakehall';
const {mon, rite, ambush} = archetype(ARCH);
const isDrakehall = i => i.arch === ARCH;
const isRite = i => i.arch === ARCH && i.type === 'rite';
const isInvokeRite = i => ['roost-rite', 'cinder-rite', 'storm-rite'].includes(i.id);
const isInvokeDrake = i => i.arch === ARCH && i.sub === 'invoke';
const POOL = ['hand', 'mon'];  // where invoke offers come from
const byOpp = (g, x) => x.ev.p !== x.me;

/** Trigger effect: this card goes from hand or field to the crypt as material for a summon. */
const asMaterial = resolve => ({kind: 'trigger', on: 'toCrypt', from: 'crypt', mandatory: true, cond: (g, x) => x.ev.uid === x.uid && x.ev.reason === 'material', resolve});
/** Trigger effect: this card was summoned by the given method. */
const summonedBy = (kind, o) => ({kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === kind, ...o});

// ---------- creatures ----------
mon('Smolder Hatchling', 1, 700, 400, 'ember', 'drake', 'A hatchling that smokes when it sneezes.');
mon('Ash Hatchling', 3, 1300, 900, 'ember', 'drake', 'It sleeps in the cold ash of the old furnace.');
mon('Gale Courier', 4, 1700, 1100, 'gale', 'drake', 'It carries messages between the roosts, and bites anyone who reads them.');
mon('Cinder Whelp', 2, 700, 500, 'ember', 'drake',
  'When this card is sent to the crypt as material for a summon: your opponent takes 400 damage.', {
    effects: [asMaterial((g, x) => g.damage(x.opp, 400))]});
mon('Gale Fledgling', 3, 1000, 1100, 'gale', 'drake',
  'When this card is sent to the crypt as material for a summon: draw 1 card.', {
    effects: [asMaterial((g, x) => g.draw(x.me, 1))]});
mon('Ember Dragonet', 4, 1400, 1400, 'ember', 'drake',
  'When this card is sent to the crypt as material for a summon: add 1 Drakehall invoke creature from your deck to your hand.', {
    effects: [asMaterial((g, x) => g.search(x.me, isInvokeDrake, {src: x.uid, title: 'Choose an invoke drake'}))]});
mon('Hall Kindler', 4, 1500, 1000, 'ember', 'drake',
  'When this card is Normal Summoned: add 1 Drakehall rite from your deck to your hand.', {
    effects: [summonedBy('normal', {resolve: (g, x) => g.search(x.me, isRite, {src: x.uid, title: 'Choose a Drakehall rite'})})]});
mon('Roost Keeper', 2, 900, 600, 'gale', 'drake',
  'When this card is Normal Summoned: add 1 invoke rite (Roost Rite, Cinder Rite or Storm Rite) from your deck to your hand.', {
    effects: [summonedBy('normal', {resolve: (g, x) => g.search(x.me, isInvokeRite, {src: x.uid, title: 'Choose an invoke rite'})})]});

// ---------- invoke creatures (they stay in the main deck) ----------
mon('Cindermaw Tyrant', 6, 2600, 1900, 'ember', 'drake',
  'Invoke creature. When this card is Invoke Summoned: your opponent takes 800 damage.', {
    sub: 'invoke', effects: [summonedBy('invoke', {resolve: (g, x) => g.damage(x.opp, 800)})]});
mon('Stormroost Matriarch', 7, 2700, 2300, 'gale', 'drake',
  'Invoke creature. When this card is Invoke Summoned: add 1 Drakehall card from your deck to your hand.', {
    sub: 'invoke', effects: [summonedBy('invoke', {resolve: (g, x) => g.search(x.me, isDrakehall, {src: x.uid, title: 'Choose a Drakehall card'})})]});
mon('Pyrecrown Wyrm', 8, 3200, 2500, 'ember', 'drake',
  'Invoke creature. When this card is Invoke Summoned: destroy up to 2 creatures your opponent controls.', {
    sub: 'invoke', effects: [summonedBy('invoke', {target: {who: 'opp', zones: ['mon'], min: 1, max: 2, title: 'Choose up to 2 creatures'}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})})]});
mon('Skyfire Overlord', 10, 3800, 3000, 'gale', 'drake',
  'Invoke creature. This card can attack directly. When this card is Invoke Summoned: your opponent takes 1500 damage.', {
    sub: 'invoke', effects: [
      {kind: 'static', affects: (g, x, c) => c.uid === x.uid, grant: 'direct'},
      summonedBy('invoke', {resolve: (g, x) => g.damage(x.opp, 1500)})]});

// ---------- merge creature (Vault) ----------
mon('Twinfire Dragonlord', 8, 3400, 2600, 'ember', 'drake',
  'Merge: 2 Drakehall drakes. This card has pierce. When this card is Merge Summoned: your opponent takes 1000 damage.', {
    sub: 'merge', materials: [{arch: ARCH, kind: 'drake'}, {arch: ARCH, kind: 'drake'}],
    effects: [
      {kind: 'static', affects: (g, x, c) => c.uid === x.uid, grant: 'pierce'},
      summonedBy('merge', {resolve: (g, x) => g.damage(x.opp, 1000)})]});

// ---------- rites ----------
const invokeRite = (name, sub, text, filter, after) => rite(name, sub, text, [{
  kind: 'activate', cond: (g, x) => g.invokeOptions(x.me, {pool: POOL, filter}).length > 0,
  resolve: (g, x) => { if (g.invokeSummon(x.me, {pool: POOL, filter, src: x.uid}) !== null) after?.(g, x); }}]);
invokeRite('Roost Rite', 'normal', 'Invoke Summon 1 Drakehall invoke creature from your hand. Offer cards from your hand and field whose levels add up to its level or more.', isInvokeDrake);
invokeRite('Cinder Rite', 'normal', 'Invoke Summon 1 ember invoke creature from your hand, offering cards from your hand and field. If you do, your opponent takes 500 damage.',
  i => isInvokeDrake(i) && i.element === 'ember', (g, x) => g.damage(x.opp, 500));
invokeRite('Storm Rite', 'quick', 'Invoke Summon 1 gale invoke creature from your hand, offering cards from your hand and field. If you do, draw 1 card.',
  i => isInvokeDrake(i) && i.element === 'gale', (g, x) => g.draw(x.me, 1));
rite('Hall Rummage', 'normal', 'Draw 2 cards, then discard 1 card.', [
  {kind: 'activate', resolve: (g, x) => {
    g.draw(x.me, 2);
    const hand = [...g.z(x.me, 'hand')];
    if (hand.length) g.discard(g.pick(x.me, hand, {title: 'Discard 1 card', src: x.uid}));
  }}]);
rite('Twinfire Pact', 'normal', 'Merge Summon 1 Drakehall merge creature, using materials from your hand and field.', [
  {kind: 'activate', cond: (g, x) => g.canMerge(x.me, {filter: isDrakehall}), resolve: (g, x) => { g.mergeSummon(x.me, {filter: isDrakehall, src: x.uid}); }}]);
rite('Cinder Return', 'normal', 'Choose 1 Drakehall invoke creature in your crypt. Add it to your hand.', [
  {kind: 'activate', target: {who: 'me', zones: ['crypt'], filter: isInvokeDrake, title: 'Choose an invoke drake'}, resolve: (g, x) => g.toHand(x.targets)}]);

// ---------- ambushes ----------
ambush('Smoke Veil', 'normal', 'When your opponent declares an attack: negate that attack.', [
  {kind: 'activate', on: 'attackDeclared', cond: byOpp, resolve: g => g.negateAttack()}]);
ambush('Flue Seal', 'counter', 'When your opponent activates a rite: negate that activation.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => byOpp(g, x) && x.ev.type === 'rite', resolve: (g, x) => g.negateLink(x.ev.link)}]);
ambush('Brazier Trap', 'normal', 'When your opponent summons a creature: your opponent takes 800 damage.', [
  {kind: 'activate', on: 'summoned', cond: byOpp, resolve: (g, x) => g.damage(x.opp, 800)}]);
ambush('Wingbeat Gust', 'normal', 'When your opponent declares an attack: banish the attacking creature until its owner\'s next turn.', [
  {kind: 'activate', on: 'attackDeclared', cond: byOpp, resolve: (g, x) => g.banish(x.ev.uid, {until: 'nextTurn'})}]);

export const deck = {
  id: ARCH, name: 'Drakehall', plan: 'combo',
  blurb: 'Keep huge drakes in your hand and drop them with invoke rites, using cheap drakes as offers that pay you back.',
  main: {
    'ash-hatchling': 1, 'gale-courier': 2, 'cinder-whelp': 3, 'gale-fledgling': 3, 'ember-dragonet': 2, 'hall-kindler': 3, 'roost-keeper': 2,
    'cindermaw-tyrant': 3, 'stormroost-matriarch': 2, 'pyrecrown-wyrm': 2, 'skyfire-overlord': 1,
    'roost-rite': 3, 'cinder-rite': 3, 'storm-rite': 2, 'hall-rummage': 2, 'twinfire-pact': 1, 'cinder-return': 1,
    'smoke-veil': 1, 'flue-seal': 1, 'brazier-trap': 1, 'wingbeat-gust': 1,
  },
  vault: {'twinfire-dragonlord': 2},
  howToPlay: 'Keep one invoke rite and one big drake in your opening hand, and use cheap drakes in your hand as the offer. Turn 1: Roost Rite into Cindermaw Tyrant. Turn 2: summon Hall Kindler or Roost Keeper to find more rites, then invoke Pyrecrown Wyrm or Skyfire Overlord. Burn from every invoke and every offered Cinder Whelp should leave your opponent in range by turn 3.',
};
