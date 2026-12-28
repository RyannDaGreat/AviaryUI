/**
 * Marrow Swarm (shade; swarm). Aggro: many cheap bodies, Calls from the deck, offers that pay back,
 * and ATK that grows with the swarm on the field and in the crypt.
 * Vault: two stack creatures (level 3) and one chord creature.
 */
import {archetype, self, callUp, canCall, plain} from './lib/kit-b.js';

const ARCH = 'marrow-swarm';
const {mon, rite, ambush} = archetype(ARCH);
const isSwarm = i => i.arch === ARCH && i.type === 'creature' && i.kind === 'swarm';
const isSmall = i => isSwarm(i) && i.level <= 2;
const isLevel3Or = i => isSwarm(i) && i.level <= 3;
const isMarrowRite = i => i.arch === ARCH && i.type === 'rite';
const ATK_PER_SWARM = 200;  // each Marrow Swarm card counted by a growing creature
const byOpp = (g, x) => x.ev.p !== x.me;
const fieldSwarm = (g, x) => g.count(x.me, 'mon', i => i.face && isSwarm(i) && i.uid !== x.uid);
const crypticSwarm = (g, x) => g.count(x.me, 'crypt', isSwarm);
const mySwarm = (g, x, c) => c.ctrl === x.me && isSwarm(c);
const summonedKind = kind => (g, x) => self(g, x) && x.ev.kind === kind;

// ---------- creatures ----------
mon('Ossuary Rat', 2, 900, 600, 'shade', 'swarm', 'It nests in the ribs of things that stopped moving.');
mon('Marrow Gnat', 1, 500, 300, 'shade', 'swarm', 'When this card is Normal Summoned: Call 1 Marrow Swarm creature of level 2 or less from your deck.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => summonedKind('normal')(g, x) && canCall(g, x, 'deck', isSmall), resolve: (g, x) => callUp(g, x, 'deck', isSmall)}]});
mon('Pallbearer Rat', 3, 1000, 700, 'shade', 'swarm', 'Lead creature. When this card is sent to the crypt as an offer: Call 1 Marrow Swarm creature of level 2 or less from your deck.', {
  lead: true,
  effects: [{kind: 'trigger', on: 'toCrypt', from: 'crypt', mandatory: true, cond: (g, x) => x.ev.uid === x.uid && x.ev.reason === 'offer' && canCall(g, x, 'deck', isSmall), resolve: (g, x) => callUp(g, x, 'deck', isSmall)}]});
mon('Tithe Collector', 3, 1100, 900, 'shade', 'swarm', 'Once per turn, when a creature you control is sent to the crypt as an offer: draw 1 card.', {
  effects: [{kind: 'trigger', on: 'toCrypt', once: 'turn', mandatory: true, cond: (g, x) => x.ev.reason === 'offer' && x.ev.p === x.me && x.ev.from === 'mon', resolve: (g, x) => g.draw(x.me, 1)}]});
mon('Gravecrawler', 3, 1300, 700, 'shade', 'swarm', 'Lead creature. It drags itself along the floor of every tomb.', {lead: true});
mon('Marrow Gleaner', 2, 700, 700, 'shade', 'swarm', 'When this card is Normal Summoned: add 1 Marrow Swarm rite from your deck to your hand.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: summonedKind('normal'), resolve: (g, x) => g.search(x.me, isMarrowRite, {src: x.uid, title: 'Choose a Marrow Swarm rite'})}]});
mon('Horde Marcher', 4, 1300, 1000, 'shade', 'swarm', 'Lead creature. This card gains 200 ATK for each other face-up Marrow Swarm creature you control.', {
  lead: true,
  effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, atk: (g, x) => ATK_PER_SWARM * fieldSwarm(g, x)}]});
mon('Charnel Brood', 4, 1000, 900, 'shade', 'swarm', 'This card gains 200 ATK for each Marrow Swarm creature in your crypt.', {
  effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, atk: (g, x) => ATK_PER_SWARM * crypticSwarm(g, x)}]});
mon('Marrow Matron', 5, 2000, 1500, 'shade', 'swarm', 'When this card is summoned: you may Call up to 2 Marrow Swarm creatures of level 2 or less from your crypt.', {
  effects: [{kind: 'trigger', on: 'summoned', cond: (g, x) => self(g, x) && canCall(g, x, 'crypt', isSmall),
    target: {who: 'me', zones: ['crypt'], filter: isSmall, min: 1, max: 2, title: 'Choose up to 2 creatures to Call'},
    resolve: (g, x) => x.targets.forEach(uid => g.call(uid, {p: x.me, by: x.uid}))}]});
mon('Boneyard Tyrant', 6, 2200, 1600, 'shade', 'swarm', 'This card gains 200 ATK for each Marrow Swarm creature in your crypt.', {
  effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, atk: (g, x) => ATK_PER_SWARM * crypticSwarm(g, x)}]});
mon('Ossuary Colossus', 8, 3000, 2200, 'shade', 'swarm',
  'You can Call this card from your hand by banishing 3 Marrow Swarm creatures from your crypt. When this card is summoned: destroy 1 creature your opponent controls.', {
    effects: [
      {kind: 'ignite', id: 'rise', from: 'hand', cost: {banish: {zones: ['crypt'], n: 3, filter: isSwarm}}, cond: (g, x) => g.freeSlot(x.me, 'mon') !== null, resolve: (g, x) => g.call(x.uid, {p: x.me, by: x.uid})},
      {kind: 'trigger', on: 'summoned', mandatory: true, cond: self, target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to destroy'}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})},
    ]});

// ---------- vault: two stack creatures and a chord creature ----------
mon('Heap of the Fallen', 3, 1800, 1300, 'shade', 'swarm',
  'Stack: 2 level 3 Marrow Swarm creatures. Once per turn, detach 1 charge: Call 1 Marrow Swarm creature of level 3 or less from your crypt.', {
    sub: 'stack', mats: 2, stackFilter: isSwarm,
    effects: [{kind: 'ignite', id: 'raise', once: 'turn', cost: {detach: 1}, cond: (g, x) => g.freeSlot(x.me, 'mon') !== null, resolve: (g, x) => callUp(g, x, 'crypt', isLevel3Or)}]});
mon('Skull Choir Mound', 3, 1700, 1500, 'shade', 'swarm',
  'Stack: 2 level 3 Marrow Swarm creatures. Once per turn, detach 1 charge: destroy 1 creature your opponent controls.', {
    sub: 'stack', mats: 2, stackFilter: isSwarm,
    effects: [{kind: 'ignite', id: 'toll', once: 'turn', cost: {detach: 1}, target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to destroy'}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})}]});
mon('Bonechoir Marshal', 8, 3200, 2400, 'shade', 'swarm',
  'Chord: a Marrow Swarm lead creature and 1 to 3 other Marrow Swarm creatures whose levels add up to 8. Other Marrow Swarm creatures you control gain 300 ATK. When this card is Chord Summoned: Call up to 2 Marrow Swarm creatures of level 3 or less from your crypt.', {
    sub: 'chord', chord: {lead: i => i.arch === ARCH, others: isSwarm, min: 1, max: 3},
    effects: [
      {kind: 'static', affects: (g, x, c) => mySwarm(g, x, c) && c.uid !== x.uid, atk: 300},
      {kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => summonedKind('chord')(g, x) && canCall(g, x, 'crypt', isLevel3Or), resolve: (g, x) => callUp(g, x, 'crypt', isLevel3Or, 2)},
    ]});

// ---------- rites ----------
rite('Bone Whistle', 'normal', 'Call up to 2 Marrow Swarm creatures of level 2 or less from your deck.', [
  {kind: 'activate', cond: (g, x) => canCall(g, x, 'deck', isSmall), resolve: (g, x) => callUp(g, x, 'deck', isSmall, 2)}]);
rite('Grave Harvest', 'normal', 'Choose up to 2 Marrow Swarm creatures in your crypt that are not stack or chord creatures. Add them to your hand.', [
  {kind: 'activate', target: {who: 'me', zones: ['crypt'], filter: i => isSwarm(i) && plain(i), min: 1, max: 2, title: 'Choose up to 2 creatures'}, resolve: (g, x) => g.toHand(x.targets)}]);
rite('Dirge of the Many', 'aura', 'Marrow Swarm creatures you control gain 200 ATK.', [
  {kind: 'activate'},
  {kind: 'static', affects: mySwarm, atk: 200},
]);
rite('Cull the Weak', 'normal', 'As a cost, send 1 Marrow Swarm creature you control to the crypt. Draw 2 cards.', [
  {kind: 'activate', cost: {send: {zones: ['mon'], who: 'me', n: 1, filter: isSwarm, to: 'crypt'}}, resolve: (g, x) => g.draw(x.me, 2)}]);
rite('Frenzy of Bones', 'quick', 'Marrow Swarm creatures you control gain 500 ATK until the end of this turn.', [
  {kind: 'activate', cond: (g, x) => g.count(x.me, 'mon', i => i.face && isSwarm(i)) > 0,
    resolve: (g, x) => g.find(x.me, 'mon', i => i.face && isSwarm(i)).forEach(uid => g.boost(uid, {atk: 500}, 'end'))}]);
rite('Ossuary Floor', 'terrain', 'Whenever a Marrow Swarm creature you control is sent from the field to the crypt, your opponent takes 200 damage.', [
  {kind: 'activate'},
  {kind: 'trigger', on: 'toCrypt', mandatory: true, cond: (g, x) => x.ev.from === 'mon' && x.ev.p === x.me && isSwarm(g.info(x.ev.uid)), resolve: (g, x) => g.damage(x.opp, 200)},
]);

// ---------- ambushes ----------
ambush('Ribcage Trap', 'normal', 'When your opponent declares an attack: negate that attack. Then Call 1 Marrow Swarm creature of level 2 or less from your deck.', [
  {kind: 'activate', on: 'attackDeclared', cond: byOpp, resolve: (g, x) => { g.negateAttack(); callUp(g, x, 'deck', isSmall); }}]);
ambush('Tomb Hook', 'normal', 'When your opponent summons a creature of level 5 or higher: negate the summon.', [
  {kind: 'activate', on: 'summoned', cond: (g, x) => byOpp(g, x) && g.level(x.ev.uid) >= 5, resolve: (g, x) => g.negateSummon(x.ev, {by: x.uid})}]);
ambush('Last Rattle', 'counter', 'As a cost, send 1 Marrow Swarm creature you control to the crypt. When your opponent activates a rite, ambush or effect: negate that activation.', [
  {kind: 'activate', on: 'chainLink', cost: {send: {zones: ['mon'], who: 'me', n: 1, filter: isSwarm, to: 'crypt'}}, cond: byOpp, resolve: (g, x) => g.negateLink(x.ev.link)}]);
ambush('Pack Ambush', 'normal', 'During the damage step, if a Marrow Swarm creature you control is in the battle: it gains 1000 ATK until the end of this turn.', [
  {kind: 'activate', on: 'damageStep', cond: (g, x) => [x.ev.a, x.ev.t].some(uid => uid !== null && g.card(uid).ctrl === x.me && isSwarm(g.info(uid))),
    resolve: (g, x) => [x.ev.a, x.ev.t].filter(uid => uid !== null && g.card(uid).ctrl === x.me && isSwarm(g.info(uid))).forEach(uid => g.boost(uid, {atk: 1000}, 'end'))}]);

export const deck = {
  id: ARCH, name: 'Marrow Swarm', plan: 'swarm',
  blurb: 'Fill the field with cheap shades, offer them for big creatures and swing wide while they grow with every body in your crypt.',
  main: {
    'ossuary-rat': 2, 'marrow-gnat': 3, 'pallbearer-rat': 3, 'tithe-collector': 2, 'gravecrawler': 2, 'marrow-gleaner': 2, 'horde-marcher': 3,
    'charnel-brood': 2, 'marrow-matron': 2, 'boneyard-tyrant': 2, 'ossuary-colossus': 1,
    'bone-whistle': 3, 'grave-harvest': 1, 'dirge-of-the-many': 2, 'cull-the-weak': 2, 'frenzy-of-bones': 1, 'ossuary-floor': 1,
    'ribcage-trap': 2, 'tomb-hook': 1, 'last-rattle': 1, 'pack-ambush': 2,
  },
  vault: {'heap-of-the-fallen': 2, 'skull-choir-mound': 2, 'bonechoir-marshal': 1},
  howToPlay: 'Turn 1: summon Marrow Gnat or Marrow Gleaner and use Bone Whistle to fill the field with small shades. Turn 2: offer them for Marrow Matron or Boneyard Tyrant (Pallbearer Rat and Tithe Collector replace what you offer), or stack two level 3 shades into Skull Choir Mound. Swing with the whole swarm while Charnel Brood and Boneyard Tyrant grow from your crypt.',
};
