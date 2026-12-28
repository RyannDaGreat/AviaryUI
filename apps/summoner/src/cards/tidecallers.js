/**
 * Tidecallers (frost; aqua and spirit). Plan: control.
 * Ambushes feed tide counters; counters pay for bounce and draw; a few big finishers return the opponent's board to hand.
 */
import {defineCard} from '../engine/registry.js';

const ARCH = 'tidecallers';
const isTide = info => info.arch === ARCH;
const isTideCreature = info => info.type === 'creature' && isTide(info);
const self = (g, x) => x.ev.uid === x.uid;
const theirs = (g, x) => x.ev.p !== x.me;
const ambushByMe = (g, x) => x.ev.p === x.me && x.ev.type === 'ambush';

/** Query. Face-up cards of player p that can hold tide counters: creatures, support cards and the terrain. */
const tideHolders = (g, p) => [...g.mons(p), ...g.sups(p), ...g.list(p, 'terrain')].filter(uid => g.card(uid).face);
/** Query. Total tide counters on a player's cards. */
const tideTotal = (g, p) => tideHolders(g, p).reduce((total, uid) => total + g.counters(uid, 'tide'), 0);
/** Command. Removes n tide counters from a player's cards (any holder). */
function spendTide(g, p, n) {
  let left = n;
  for (const uid of tideHolders(g, p)) left -= g.removeCounter(uid, 'tide', left);
}
/** Command. Returns field creatures to their owners' hands; Vault creatures go back to the Vault instead (a Vault creature in the hand could never be summoned). */
function returnToHand(g, uids) {
  for (const uid of uids) {
    if (!g.onField(uid)) continue;
    if (g.def(uid).vault) g.moveCard(uid, 'vault', {reason: 'return'});
    else g.toHand([uid]);
  }
}

const creature = (name, level, atk, def, kind, extra) => defineCard({name, type: 'creature', sub: extra.effects ? 'effect' : 'normal', arch: ARCH, element: 'frost', kind, level, atk, def, ...extra});
const rite = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'rite', sub, arch: ARCH, text, effects, ...extra});
const ambush = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'ambush', sub, arch: ARCH, text, effects, ...extra});

// ---------------- creatures ----------------
creature('Rimewater Fry', 1, 600, 500, 'aqua', {text: 'No effect.', flavor: 'It hatches in ice water and never learns to be afraid.'});
creature('Brinewake Crab', 3, 1200, 1500, 'aqua', {text: 'No effect.', flavor: 'It walks sideways through the surf and never loses its footing.'});
creature('Tidal Tortoise', 4, 1400, 1900, 'aqua', {text: 'No effect.', flavor: 'The tide comes and goes. The tortoise stays.'});

creature('Tidecaller Acolyte', 2, 800, 1000, 'spirit', {
  text: 'When this card is Normal Summoned: add 1 Tidecallers ambush from your deck to your hand.',
  flavor: 'She counts the waves and whispers which one comes next.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal',
    resolve: (g, x) => g.search(x.me, i => isTide(i) && i.type === 'ambush', {src: x.uid, title: 'Choose a Tidecallers ambush'})}],
});

creature('Moonpool Sage', 3, 1000, 1400, 'spirit', {
  text: 'Whenever you activate an ambush, put 1 tide counter on this card. Once per turn: remove 2 tide counters from this card, then return 1 creature your opponent controls to the hand (a Vault creature goes back to the Vault).',
  flavor: 'The pool shows what the moon is about to take.',
  effects: [
    {kind: 'trigger', id: 'gather', on: 'activated', mandatory: true, cond: ambushByMe, resolve: (g, x) => g.addCounter(x.uid, 'tide', 1)},
    {kind: 'ignite', id: 'pull', once: 'turn', cond: (g, x) => g.counters(x.uid, 'tide') >= 2, target: {who: 'opp', zones: ['mon'], title: 'Return a creature to the hand'},
      resolve: (g, x) => { g.removeCounter(x.uid, 'tide', 2); returnToHand(g, x.targets); }},
  ],
});

creature('Undertow Drifter', 4, 1700, 1100, 'aqua', {
  text: 'When this card is Normal Summoned, you can discard 1 card: return 1 creature your opponent controls to the hand (a Vault creature goes back to the Vault).',
  flavor: 'It drags the shore away one stone at a time.',
  effects: [{kind: 'trigger', on: 'summoned', cond: (g, x) => self(g, x) && x.ev.kind === 'normal', cost: {discard: 1},
    target: {who: 'opp', zones: ['mon'], title: 'Return a creature to the hand'}, resolve: (g, x) => returnToHand(g, x.targets)}],
});

creature('Frostveil Spirit', 3, 1000, 1200, 'spirit', {
  text: 'Attack-position creatures your opponent controls lose 300 ATK.',
  flavor: 'Breath turns to frost on whoever steps toward it.',
  effects: [{kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl !== x.me && c.pos === 'atk', atk: -300}],
});

creature('Mist Veil Wisp', 2, 700, 700, 'spirit', {
  text: 'When your opponent declares an attack: you can send this card from your hand to the crypt. Negate the attack.',
  flavor: 'A wall of fog is the quietest guard.',
  effects: [{kind: 'quick', from: 'hand', on: 'attackDeclared', cond: theirs, cost: {self: 'crypt'}, resolve: g => g.negateAttack()}],
});

creature('Tidecaller Warden', 5, 2200, 1800, 'aqua', {
  text: 'While you control 2 or more face-down ambushes, this card gets +500 ATK.',
  flavor: 'He keeps his traps under the sand and his temper under the ice.',
  effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, atk: (g, x) => (g.count(x.me, 'sup', i => i.type === 'ambush' && !i.face) >= 2 ? 500 : 0)}],
});

creature('Moonrise Leviathan', 6, 2500, 2100, 'aqua', {
  text: 'Creatures your opponent controls with 1800 or less ATK cannot attack.',
  flavor: 'When it surfaces, small boats stay in harbor.',
  effects: [{kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl !== x.me && c.atk <= 1800, grant: 'cantAttack'}],
});

creature('Deepwater Colossus', 7, 3000, 2400, 'aqua', {
  text: 'You can Call this card from your hand by removing 4 tide counters from your cards (once per turn). When this card is summoned: return up to 2 creatures your opponent controls to the hand (a Vault creature goes back to the Vault).',
  flavor: 'The whole sea leans forward when it wakes.',
  effects: [
    {kind: 'ignite', id: 'rise', from: 'hand', once: 'turn', cond: (g, x) => tideTotal(g, x.me) >= 4 && g.freeSlot(x.me, 'mon') !== null,
      resolve: (g, x) => { spendTide(g, x.me, 4); g.call(x.uid, {p: x.me}); }},
    {kind: 'trigger', id: 'flood', on: 'summoned', mandatory: true, cond: self, target: {who: 'opp', zones: ['mon'], min: 1, max: 2, title: 'Return up to 2 creatures'},
      resolve: (g, x) => returnToHand(g, x.targets)},
  ],
});

creature('Rimecrown Kraken', 7, 3100, 2500, 'aqua', {
  sub: 'merge', materials: [{name: 'Undertow Drifter'}, {kind: 'aqua'}],
  text: 'Merge materials: Undertow Drifter + 1 aqua creature. Once per turn, when your opponent declares an attack: negate the attack, then return the attacking creature to the hand (a Vault creature goes back to the Vault).',
  flavor: 'Its crown is a glacier. Its shadow is a storm.',
  effects: [{kind: 'quick', on: 'attackDeclared', once: 'turn', cond: theirs, resolve: (g, x) => { g.negateAttack(); returnToHand(g, [x.ev.uid]); }}],
});

creature('Tidestorm Empress', 8, 3300, 2600, 'spirit', {
  sub: 'merge', materials: {count: [2, 3], filter: isTideCreature},
  text: 'Merge materials: 2 or 3 Tidecallers creatures. When this card is Merge Summoned: return all creatures your opponent controls to the hand (a Vault creature goes back to the Vault).',
  flavor: 'She raises one hand and the harbor empties.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'merge', resolve: (g, x) => returnToHand(g, g.mons(x.opp))}],
});

// ---------------- rites ----------------
const isTideMerge = i => isTide(i) && i.d.sub === 'merge';
rite('Tidal Confluence', 'normal', 'Merge Summon 1 Tidecallers merge creature from your Vault. Send its materials from your field or hand to the crypt.', [
  {kind: 'activate', cond: (g, x) => g.canMerge(x.me, {filter: isTideMerge}), resolve: (g, x) => { g.mergeSummon(x.me, {src: x.uid, filter: isTideMerge}); }},
], {flavor: 'Two currents meet and become one.'});

rite('Rising Tide', 'normal', 'Put 2 tide counters on 1 face-up Tidecallers creature you control.', [
  {kind: 'activate', target: {who: 'me', zones: ['mon'], face: 'up', filter: isTide, title: 'Choose a Tidecallers creature'}, resolve: (g, x) => g.addCounter(x.targets[0], 'tide', 2)},
], {flavor: 'The water rises a finger at a time.'});

rite('Ebb and Flow', 'normal', 'Remove 2 tide counters from your cards, then draw 2 cards.', [
  {kind: 'activate', cond: (g, x) => tideTotal(g, x.me) >= 2, resolve: (g, x) => { spendTide(g, x.me, 2); g.draw(x.me, 2); }},
], {flavor: 'What goes out comes back with more.'});

rite('Undertow Pull', 'quick', 'Return 1 creature your opponent controls to the hand (a Vault creature goes back to the Vault).', [
  {kind: 'activate', target: {who: 'opp', zones: ['mon'], title: 'Return a creature to the hand'}, resolve: (g, x) => returnToHand(g, x.targets)},
], {flavor: 'Gone before it can say it was there.'});

rite('Flash Freeze', 'quick', 'Target 1 face-up creature your opponent controls: turn it to guard position, negate its effects, and it cannot attack until the end of this turn.', [
  {kind: 'activate', target: {who: 'opp', zones: ['mon'], face: 'up', title: 'Choose a creature to freeze'},
    resolve: (g, x) => { const [t] = x.targets; g.setPos(t, 'def'); g.negateEffects(t); g.grant(t, 'cantAttack'); }},
], {flavor: 'The shore went white in one breath.'});

rite('Moonlit Shallows', 'terrain', 'Tidecallers creatures you control gain 300 DEF. Whenever you activate an ambush, put 1 tide counter on this card.', [
  {kind: 'activate'},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl === x.me && isTide(c), def: 300},
  {kind: 'trigger', on: 'activated', mandatory: true, cond: ambushByMe, resolve: (g, x) => g.addCounter(x.uid, 'tide', 1)},
], {flavor: 'Silver water, ankle deep, and no way back.'});

// ---------------- ambushes ----------------
ambush('Backwash', 'normal', 'When an opponent\'s creature declares an attack: negate the attack and return that creature to the hand (a Vault creature goes back to the Vault).', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: (g, x) => { g.negateAttack(); returnToHand(g, [x.ev.uid]); }},
], {flavor: 'The wave that hits you also pulls you out.'});

ambush('Drowned Welcome', 'normal', 'When your opponent summons a creature, if you control a face-up Tidecallers creature: negate the summon and destroy that creature.', [
  {kind: 'activate', on: 'summoned', cond: (g, x) => theirs(g, x) && g.count(x.me, 'mon', i => i.face && isTide(i)) > 0, resolve: (g, x) => g.negateSummon(x.ev, {by: x.uid})},
], {flavor: 'Every guest is greeted at the door.'});

ambush('Glacial Undercurrent', 'lingering', 'When an opponent\'s creature declares an attack: negate the attack. While this card is face-up, creatures your opponent controls lose 300 ATK.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: g => g.negateAttack()},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl !== x.me, atk: -300},
], {flavor: 'You cannot see it. You can only feel it pulling.'});

ambush('Mistfall', 'counter', 'When your opponent activates a rite or ambush, if you have a tide counter on your cards: remove 1 tide counter, then negate that activation and destroy the card.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => theirs(g, x) && x.ev.type !== 'creature' && tideTotal(g, x.me) >= 1,
    resolve: (g, x) => { spendTide(g, x.me, 1); g.negateLink(x.ev.link, {destroy: true}); }},
], {flavor: 'A gray hand closes over the spell.'});

ambush('Cold Snap', 'normal', 'When your opponent goes to the Battle phase: they cannot attack this turn.', [
  {kind: 'activate', on: 'phaseEnd', cond: (g, x) => x.ev.p !== x.me && g.s.nextPhase === 'battle', resolve: (g, x) => g.lock(x.opp, 'noBattle')},
], {flavor: 'Frost on the bowstrings.'});

// ---------------- prebuilt deck ----------------
export const deck = {
  id: ARCH, name: 'Tidecallers', plan: 'control',
  blurb: 'Set ambushes, bounce what the opponent plays, and finish with a few huge sea creatures.',
  main: {
    'rimewater-fry': 2, 'brinewake-crab': 2, 'tidal-tortoise': 2, 'tidecaller-acolyte': 3, 'moonpool-sage': 3, 'undertow-drifter': 2, 'frostveil-spirit': 2,
    'mist-veil-wisp': 2, 'tidecaller-warden': 1, 'moonrise-leviathan': 1, 'deepwater-colossus': 1,
    'tidal-confluence': 2, 'rising-tide': 2, 'ebb-and-flow': 1, 'undertow-pull': 2, 'flash-freeze': 1, 'moonlit-shallows': 2,
    'backwash': 2, 'drowned-welcome': 2, 'glacial-undercurrent': 1, 'mistfall': 2, 'cold-snap': 2,
  },
  vault: {'rimecrown-kraken': 1, 'tidestorm-empress': 1},
  howToPlay: 'Turn 1: summon Tidecaller Acolyte to find an ambush, then set it. Keep two or three ambushes face-down and let Moonpool Sage collect tide counters each time one fires. Bounce their best creature, then end the duel with Tidestorm Empress (return their whole board, swing for 3300) or Deepwater Colossus.',
};
