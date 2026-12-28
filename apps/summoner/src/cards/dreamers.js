/**
 * Dreamers (shade and frost; spirit). Stall and mill: send cards from the top of the opponent's deck to their crypt
 * every turn, lock their draws and attacks, protect your life, and win by decking them or with a late boss.
 * Milling is the main plan, not a side effect; the deck does not hide behind high DEF.
 */
import {archetype, self} from './lib/kit-b.js';

const ARCH = 'dreamers';
const {mon, rite, ambush} = archetype(ARCH);
const isDream = i => i.arch === ARCH;
const isSpirit = i => i.arch === ARCH && i.kind === 'spirit';
const byOpp = (g, x) => x.ev.p !== x.me;
const millText = n => `send the top ${n} cards of your opponent's deck to the crypt`;
const cap = text => text[0].toUpperCase() + text.slice(1);
/** Effect resolver: mills the opponent of the effect's controller. */
const mill = n => (g, x) => g.mill(x.opp, n);
const WAKE_AT = 15;          // Nightmare Reaper can be Called when the opponent's crypt is this big
const REAPER_STEP = 3;       // Nightmare Reaper gains 100 ATK per this many cards in their crypt
const SMALL_LEVEL = 4;       // Insomnia Colossus stops creatures up to this level from attacking
const atEndOfMyTurn = (g, x) => x.ev.p === x.me;

// ---------- creatures ----------
mon('Dozing Sprite', 2, 800, 900, 'frost', 'spirit', 'It nods off in the middle of every sentence.');
mon('Moonlit Sleeper', 3, 1300, 900, 'shade', 'spirit', 'He walks in his sleep and hits whatever he walks into.');
mon('Midnight Walker', 4, 1700, 1200, 'shade', 'spirit', 'It crosses the dark hours and does not look back.');
mon('Drowsy Wisp', 1, 500, 500, 'frost', 'spirit', `When this card is summoned: ${millText(3)}.`, {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: mill(3)}]});
mon('Lullaby Singer', 3, 900, 1000, 'frost', 'spirit', `Once per turn: ${millText(3)}.`, {
  effects: [{kind: 'ignite', id: 'lullaby', once: 'turn', resolve: mill(3)}]});
mon('Hourglass Specter', 3, 800, 1000, 'shade', 'spirit', `At the end of your turn: ${millText(3)}.`, {
  effects: [{kind: 'trigger', on: 'turnEnd', mandatory: true, cond: atEndOfMyTurn, resolve: mill(3)}]});
mon('Dream Weaver', 3, 1000, 900, 'frost', 'spirit', 'When this card is summoned: draw 2 cards, then put 1 card from your hand on top of your deck.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: (g, x) => {
    g.draw(x.me, 2);
    const hand = [...g.z(x.me, 'hand')];
    if (hand.length) g.toDeck(g.pick(x.me, hand, {title: 'Put 1 card on top of your deck', src: x.uid}));
  }}]});
mon('Sandman', 4, 1300, 1300, 'shade', 'spirit', 'When this card is summoned: your opponent cannot draw cards during their next turn.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: (g, x) => g.lock(x.opp, 'noDraw', 1)}]});
mon('Dream Shield Warden', 4, 1300, 1700, 'frost', 'spirit', 'While this card is in guard position, you take no battle damage.', {
  effects: [{kind: 'static', lock: 'noBattleDamage', who: 'me', active: (g, x) => g.card(x.uid).pos === 'def'}]});
mon('Insomnia Colossus', 6, 2200, 2200, 'shade', 'spirit', `Creatures your opponent controls with level ${SMALL_LEVEL} or lower cannot attack.`, {
  effects: [{kind: 'static', affects: (g, x, c) => c.ctrl === x.opp && c.type === 'creature' && c.level <= SMALL_LEVEL, grant: 'cantAttack'}]});
mon('Nightmare Reaper', 6, 2000, 1700, 'shade', 'spirit',
  `This card gains 100 ATK for every ${REAPER_STEP} cards in your opponent's crypt. If your opponent has ${WAKE_AT} or more cards in their crypt, you can Call this card from your hand.`, {
    effects: [
      {kind: 'static', affects: (g, x, c) => c.uid === x.uid, atk: (g, x) => 100 * Math.floor(g.count(x.opp, 'crypt') / REAPER_STEP)},
      {kind: 'ignite', id: 'wake', from: 'hand', cond: (g, x) => g.count(x.opp, 'crypt') >= WAKE_AT && g.freeSlot(x.me, 'mon') !== null && !g.locked(x.me, 'noSpecial', g.info(x.uid)),  // a special-summon lock makes the Call fail, so it must not be offered (it would repeat for ever)
      resolve: (g, x) => g.call(x.uid, {p: x.me, by: x.uid})},
    ]});

// ---------- merge creatures (Vault) ----------
mon('Sovereign of the Long Night', 8, 3000, 2600, 'shade', 'spirit',
  `Merge: 2 or 3 Dreamers spirits. When this card is Merge Summoned: ${millText(8)}. Once per turn: ${millText(4)}.`, {
    sub: 'merge', materials: {count: [2, 3], arch: ARCH, kind: 'spirit'},
    effects: [
      {kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'merge', resolve: mill(8)},
      {kind: 'ignite', id: 'long-night', once: 'turn', resolve: mill(4)},
    ]});
mon('Pale Moon Oracle', 6, 2300, 2000, 'frost', 'spirit',
  `Merge: Lullaby Singer and 1 other Dreamers spirit. When this card is Merge Summoned: your opponent cannot declare attacks during their next turn. Once per turn: ${millText(3)}.`, {
    sub: 'merge', materials: [{name: 'Lullaby Singer'}, {arch: ARCH, kind: 'spirit'}],
    effects: [
      {kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'merge', resolve: (g, x) => g.lock(x.opp, 'noBattle', 1)},
      {kind: 'ignite', id: 'moonrise', once: 'turn', resolve: mill(3)},
    ]});

// ---------- rites ----------
rite('Drift Off', 'normal', `${cap(millText(5))}.`, [{kind: 'activate', resolve: mill(5)}]);
rite('Heavy Eyelids', 'quick', 'Choose a face-up creature your opponent controls. It cannot attack this turn.', [
  {kind: 'activate', target: {who: 'opp', zones: ['mon'], face: 'up', title: 'Choose a creature'}, resolve: (g, x) => g.grant(x.targets[0], 'cantAttack', 'end')}]);
rite('Dream Tide', 'aura', `At the end of your turn: ${millText(3)}.`, [
  {kind: 'activate'},
  {kind: 'trigger', on: 'turnEnd', mandatory: true, cond: atEndOfMyTurn, resolve: mill(3)},
]);
rite('Insomnia Spell', 'normal', `Your opponent cannot draw cards during their next turn. ${cap(millText(3))}.`, [
  {kind: 'activate', resolve: (g, x) => { g.lock(x.opp, 'noDraw', 1); g.mill(x.opp, 3); }}]);
rite('Pillow of Mercy', 'quick', 'Until the end of this turn, you take no battle damage.', [
  {kind: 'activate', resolve: (g, x) => g.lock(x.me, 'noBattleDamage')}]);
rite('Dreamweave', 'normal', 'Merge Summon 1 Dreamers merge creature, using materials from your hand and field.', [
  {kind: 'activate', cond: (g, x) => g.canMerge(x.me, {filter: isDream}), resolve: (g, x) => { g.mergeSummon(x.me, {filter: isDream, src: x.uid}); }}]);

// ---------- ambushes ----------
ambush('Cold Quilt', 'normal', 'When your opponent declares an attack: negate that attack. Your opponent cannot declare any more attacks this turn.', [
  {kind: 'activate', on: 'attackDeclared', cond: byOpp, resolve: (g, x) => { g.negateAttack(); g.lock(x.opp, 'noBattle'); }}]);
ambush('Drowse Dart', 'normal', 'When your opponent summons a creature: that creature cannot attack as long as it stays on the field.', [
  {kind: 'activate', on: 'summoned', cond: (g, x) => byOpp(g, x) && g.card(x.ev.uid).zone === 'mon', resolve: (g, x) => g.grant(x.ev.uid, 'cantAttack', 'forever')}]);
ambush('Dream Eater Maw', 'counter', `When your opponent activates a rite or ambush: negate that activation, then ${millText(3)}.`, [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => byOpp(g, x) && x.ev.type !== 'creature', resolve: (g, x) => { g.negateLink(x.ev.link); g.mill(x.opp, 3); }}]);
ambush('Mist Veil', 'lingering', 'When your opponent declares an attack: negate that attack. While this card is face-up, you take no effect damage.', [
  {kind: 'activate', on: 'attackDeclared', cond: byOpp, resolve: g => g.negateAttack()},
  {kind: 'static', lock: 'noEffectDamage', who: 'me'},
]);
ambush('Deep Sleep', 'counter', `When your opponent activates a creature effect: negate that activation, then ${millText(4)}.`, [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => byOpp(g, x) && x.ev.type === 'creature', resolve: (g, x) => { g.negateLink(x.ev.link); g.mill(x.opp, 4); }}]);

export const deck = {
  id: ARCH, name: 'Dreamers', plan: 'stall',
  blurb: 'Send the top of your opponent\'s deck to the crypt every turn, lock their draws and attacks, and win when they have nothing left to draw.',
  main: {
    'dozing-sprite': 1, 'moonlit-sleeper': 2, 'midnight-walker': 1, 'drowsy-wisp': 3, 'lullaby-singer': 3, 'hourglass-specter': 3, 'dream-weaver': 2, 'sandman': 2,
    'dream-shield-warden': 2, 'insomnia-colossus': 1, 'nightmare-reaper': 2,
    'drift-off': 3, 'heavy-eyelids': 2, 'dream-tide': 2, 'insomnia-spell': 2, 'pillow-of-mercy': 1, 'dreamweave': 2,
    'cold-quilt': 2, 'drowse-dart': 1, 'dream-eater-maw': 1, 'mist-veil': 1, 'deep-sleep': 1,
  },
  vault: {'sovereign-of-the-long-night': 2, 'pale-moon-oracle': 2},
  howToPlay: 'Put mill engines on the board first: Drowsy Wisp, Lullaby Singer, Hourglass Specter and Dream Tide each send 3 cards from your opponent\'s deck to the crypt every turn, and Drift Off sends 5. Defend with Cold Quilt, Sandman and Heavy Eyelids instead of big bodies. Merge Sovereign of the Long Night to mill 8 at once. When the deck is empty the draw step finishes them.',
};
